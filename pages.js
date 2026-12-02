/* ==============================
   PAGES — hash router + working sections
   #movies #music #books #sports #coding #acads  → collections
   #countdown → live countdowns   #flashcards → study cards
   #profile → your name + stats   others → "coming soon"
   Everything saves to localStorage under "downut:*".
================================ */
(() => {
    const $ = (s, r = document) => r.querySelector(s);
    const load = (k, d) => { try { return JSON.parse(localStorage.getItem("downut:" + k)) ?? d; } catch { return d; } };
    const save = (k, v) => { localStorage.setItem("downut:" + k, JSON.stringify(v)); cloud.queue(k); };

    /* ★ ACCOUNT SERVER (Supabase). The publishable key is safe to keep in public code:
       the database rules only let each signed-in person reach their own rows. */
    const SUPABASE_URL = "https://yiwlixjfjadanzyoztvu.supabase.co";
    const SUPABASE_KEY = "sb_publishable_Tk6OBrUoWSSvdBuXOoVMLQ_n7o3cRei";
    const SITE_URL = location.origin + location.pathname.replace(/index\.html$/, "").replace(/\/$/, "");
    const uid = () => Math.random().toString(36).slice(2, 9);

    /* ★ MOVIE SEARCH KEY — paste your free TMDB key between the quotes.
       Get it at themoviedb.org → Settings → API → "Request an API key".
       Either the "API Key" (32 characters) or the "API Read Access Token" (starts with eyJ) works. */
    const TMDB_KEY = "1869c990de69cee67fa9e37fec3bbb25";

    // Tiny DOM helper: el("div", {class:"x", onclick:fn}, child, child...)
    function el(tag, attrs = {}, ...kids) {
        const n = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) {
            if (k === "class") n.className = v;
            else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
            else if (v != null && v !== false) n.setAttribute(k, v);
        }
        kids.flat().filter(c => c != null && c !== false).forEach(c => n.append(c));
        return n;
    }

    const home = $("#home");
    const view = $("#pageView");
    let timer = null;

    /* ---------- shared page shell ---------- */
    function shell(icon, title, sub, ...body) {
        return el("section", { class: "pg" },
            el("div", { class: "pg-top" },
                el("a", { class: "pg-back", href: "#home" }, "← Home"),
                el("a", { class: "pg-brand", href: "#home" }, "downut", el("span", {}, "."))),
            el("p", { class: "eyebrow" }, sub.toUpperCase()),
            el("h1", { class: "pg-title" }, `${icon} ${title}`),
            ...body);
    }

    /* ---------- collections (Movies, Music, Books, Sports, Coding, Acads) ---------- */
    const COLLECTIONS = {
        movies: { icon: "🎬", title: "Movies", sub: "Your cinematic universe", ph: ["Search for a movie…", "Director · genre · year"], status: ["Want to watch", "Watching", "Watched"], rating: true, empty: "No movies yet — add the first one you love ✧" },
        music:  { icon: "♫", title: "Music", sub: "Your soundtrack of life", ph: ["Song or album", "Artist"], status: ["Want to hear", "On repeat", "Loved"], rating: true, empty: "Your playlist of favourites starts here ♫" },
        books:  { icon: "📖", title: "Books", sub: "Worlds between pages", ph: ["Book title", "Author"], status: ["Want to read", "Reading", "Finished"], rating: true, empty: "Add a book to begin your shelf ✧" },
        sports: { icon: "⚽", title: "Sports", sub: "Play, follow and remember", ph: ["Sport, team or goal", "Details"], status: ["Want to try", "Playing", "Mastered"], rating: false, empty: "Add a sport, a team or a goal ⚽" },
        coding: { icon: "⌘", title: "Coding", sub: "Ideas into reality", ph: ["Project or idea", "Stack or link"], status: ["Idea", "Building", "Shipped"], rating: false, empty: "Every project starts as an idea ⌘" },
        acads:  { icon: "✎", title: "Acads", sub: "Your learning space", ph: ["Subject or task", "Due date or notes"], status: ["To do", "In progress", "Done"], rating: false, empty: "Nothing due — add a task when you're ready ✎" }
    };

    /* Live movie search:
       1) TMDB (best coverage + posters) — needs the free key set at the top of this file
       2) Apple iTunes Search via JSONP — works with no key, smaller catalogue
       If the first finds nothing or fails, the second is tried. */
    function jsonp(url) {
        return new Promise((resolve, reject) => {
            const cb = "dn_" + Math.random().toString(36).slice(2);
            const s = document.createElement("script");
            const done = () => { delete window[cb]; s.remove(); };
            window[cb] = data => { done(); resolve(data); };
            s.onerror = () => { done(); reject(new Error("jsonp failed")); };
            setTimeout(() => { if (window[cb]) { done(); reject(new Error("jsonp timeout")); } }, 7000);
            s.src = `${url}&callback=${cb}`;
            document.head.appendChild(s);
        });
    }

    const GENRES = { 28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama",
        10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance",
        878: "Sci-Fi", 10770: "TV Movie", 53: "Thriller", 10752: "War", 37: "Western" };

    async function tmdb(path, signal) {
        const bearer = TMDB_KEY.startsWith("eyJ");
        const url = `https://api.themoviedb.org/3${path}` + (bearer ? "" : `${path.includes("?") ? "&" : "?"}api_key=${TMDB_KEY}`);
        const res = await fetch(url, { signal, headers: bearer ? { Authorization: `Bearer ${TMDB_KEY}` } : {} });
        if (!res.ok) throw new Error(`TMDB ${res.status} (check your key)`);
        return res.json();
    }

    async function tmdbMovies(term, signal) {
        const data = await tmdb(`/search/movie?include_adult=false&query=${encodeURIComponent(term)}`, signal);
        return (data.results || []).map(m => {
            const year = (m.release_date || "").slice(0, 4);
            const genres = (m.genre_ids || []).map(id => GENRES[id]).filter(Boolean).slice(0, 2).join(", ");
            return {
                id: m.id,
                title: m.title,
                year,
                extra: [year, genres].filter(Boolean).join(" · "),
                poster: m.poster_path ? `https://image.tmdb.org/t/p/w342${m.poster_path}` : ""
            };
        });
    }

    // Look up the director once a movie is chosen, so the card can show it.
    async function tmdbDirector(id) {
        const data = await tmdb(`/movie/${id}/credits`);
        const d = (data.crew || []).find(c => c.job === "Director");
        return d ? d.name : "";
    }

    async function itunesMovies(term) {
        const data = await jsonp(`https://itunes.apple.com/search?media=movie&entity=movie&limit=10&term=${encodeURIComponent(term)}`);
        return (data.results || []).map(m => {
            const year = (m.releaseDate || "").slice(0, 4);
            return {
                title: m.trackName,
                year,
                extra: [m.artistName, m.primaryGenreName, year].filter(Boolean).join(" · "),
                poster: (m.artworkUrl100 || "").replace(/\d+x\d+bb/, "400x600bb")
            };
        }).filter(r => r.title);
    }

    const SEARCH = {
        movies: async (term, signal) => {
            let failures = 0, out = [];
            const providers = TMDB_KEY ? [tmdbMovies, itunesMovies] : [itunesMovies];
            for (const provider of providers) {
                try { out = await provider(term, signal); }
                catch (e) {
                    if (e.name === "AbortError") throw e;
                    failures++;
                    console.warn("[downut] movie search provider failed:", e.message);
                }
                if (out.length) break;
            }
            if (!out.length && failures === providers.length) throw new Error("search unavailable");

            const seen = new Set();
            return out.filter(r => !seen.has(r.title + r.year) && seen.add(r.title + r.year)).slice(0, 6);
        }
    };

    function collectionPage(key) {
        const c = COLLECTIONS[key];
        const search = SEARCH[key];
        let items = load(key, []);
        let filter = -1;
        const chips = el("div", { class: "pg-chips" });
        const grid = el("div", { class: "pg-grid" + (search ? " wide" : "") });
        const total = el("p", { class: "pg-sub" });

        const commit = () => { save(key, items); draw(); };

        function stars(it) {
            return el("div", { class: "stars" }, [1, 2, 3, 4, 5].map(n =>
                el("button", { class: n <= it.r ? "on" : "", "aria-label": `${n} stars`,
                    onclick: () => { it.r = it.r === n ? 0 : n; commit(); } }, "★")));
        }

        function card(it) {
            const poster = it.poster ? el("img", { class: "pg-poster", src: it.poster, alt: `${it.title} poster`, loading: "lazy", referrerpolicy: "no-referrer",
                onerror: e => { e.target.closest(".pg-card")?.classList.remove("has-poster"); e.target.remove(); } }) : null;
            return el("article", { class: `pg-card s${it.s}` + (poster ? " has-poster" : "") },
                el("button", { class: "pg-x", "aria-label": "Delete", onclick: () => { items = items.filter(x => x !== it); commit(); } }, "×"),
                poster,
                el("div", { class: "pg-body" },
                    el("h3", {}, it.title),
                    it.extra ? el("p", {}, it.extra) : null,
                    el("button", { class: "pg-status", title: "Click to change status",
                        onclick: () => { it.s = (it.s + 1) % c.status.length; commit(); } }, c.status[it.s]),
                    c.rating ? stars(it) : null));
        }

        function draw() {
            chips.replaceChildren(...["All", ...c.status].map((label, i) =>
                el("button", { class: "chip" + (filter === i - 1 ? " on" : ""), onclick: () => { filter = i - 1; draw(); } }, label)));
            const shown = items.filter(it => filter < 0 || it.s === filter);
            grid.replaceChildren(...(shown.length ? shown.map(card) : [el("p", { class: "pg-empty" }, c.empty)]));
            const done = items.filter(i => i.s === c.status.length - 1).length;
            total.textContent = `${items.length} saved · ${done} ${c.status[c.status.length - 1].toLowerCase()}`;
        }

        /* ----- add form, with live suggestions where a provider exists ----- */
        const title = el("input", { type: "text", placeholder: c.ph[0], required: true, maxlength: 80, autocomplete: "off" });
        const extra = el("input", { type: "text", placeholder: c.ph[1], maxlength: 80 });
        const box = el("div", { class: "sg-box" });
        const thumb = el("img", { class: "sg-thumb", alt: "", referrerpolicy: "no-referrer" });
        box.hidden = thumb.hidden = true;

        let failed = false, picked = null, results = [], active = -1, timer2 = null, ctl = null, seq = 0;

        function pick(r) {
            picked = r;
            title.value = r.title;
            extra.value = r.extra;
            thumb.src = r.poster;
            thumb.hidden = !r.poster;
            box.hidden = true;
            if (r.id && TMDB_KEY && !r.directorDone) {
                r.directorDone = true;
                tmdbDirector(r.id).then(name => {
                    if (!name) return;
                    r.extra = `${name} · ${r.extra}`;
                    if (picked === r) extra.value = r.extra;
                }).catch(() => {});
            }
        }

        function showResults(term) {
            active = -1;
            if (!results.length) {
                box.replaceChildren(el("p", { class: "sg-none" }, failed
                    ? (TMDB_KEY ? "Couldn't reach the movie search right now — you can still add it by name"
                        : "Movie search needs a free TMDB key — paste it at the top of pages.js. You can still add it by name")
                    : `No matches for “${term}” — you can still add it by name`));
            } else {
                box.replaceChildren(...results.map((r, i) =>
                    el("button", { type: "button", class: "sg-item", onmousedown: e => e.preventDefault(), onclick: () => pick(r) },
                        r.poster ? el("img", { src: r.poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : el("span", { class: "sg-blank" }),
                        el("span", {}, el("b", {}, r.title), el("small", {}, r.extra)))));
            }
            box.hidden = false;
        }

        async function lookup(term) {
            if (ctl) ctl.abort();
            ctl = new AbortController();
            const mine = ++seq;
            failed = false;
            try { results = await search(term, ctl.signal); }
            catch (e) { if (e.name === "AbortError") return; results = []; failed = true; }
            if (mine === seq && document.activeElement === title) showResults(term);
        }

        if (search) {
            title.addEventListener("input", () => {
                picked = null;
                thumb.hidden = true;
                clearTimeout(timer2);
                const term = title.value.trim();
                if (term.length < 2) { box.hidden = true; return; }
                timer2 = setTimeout(() => lookup(term), 280);
            });
            title.addEventListener("blur", () => { box.hidden = true; });
            title.addEventListener("keydown", e => {
                const rows = box.querySelectorAll(".sg-item");
                if (box.hidden || !rows.length) return;
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    active = (active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
                    rows.forEach((r, i) => r.classList.toggle("on", i === active));
                } else if (e.key === "Enter" && active >= 0) {
                    e.preventDefault();
                    pick(results[active]);
                } else if (e.key === "Escape") box.hidden = true;
            });
        }

        const form = el("form", { class: "pg-form", onsubmit: async e => {
            e.preventDefault();
            const t = title.value.trim();
            if (!t) return;
            let p = picked;
            // Typed a name without choosing a suggestion? Try to match it exactly.
            if (search && !p) {
                try { p = (await search(t)).find(r => r.title.toLowerCase() === t.toLowerCase()) || null; } catch { /* add by name */ }
            }
            items.unshift({ id: uid(), title: p ? p.title : t, extra: p ? p.extra : extra.value.trim(), poster: p ? p.poster : "", s: 0, r: 0 });
            title.value = extra.value = "";
            picked = null; thumb.hidden = true; box.hidden = true;
            commit();
        } }, el("div", { class: "sg-wrap" }, title, box), extra, thumb, el("button", { class: "primary-button", type: "submit" }, "+ Add"));

        draw();
        return shell(c.icon, c.title, c.sub, total, form, chips, grid);
    }

    /* ---------- acads: level → class/semester → subjects, marks & graphs ---------- */
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : 0; };
    const fmt = n => String(Math.round(n * 10) / 10);

    const SUBJECT_HINTS = {
        school: ["Mathematics", "English", "Science", "Social Science", "Hindi", "Computer Science", "Physics", "Chemistry", "Biology"],
        college: ["Data Structures", "Engineering Mathematics", "Physics", "Economics", "Accounting", "Database Systems", "Operating Systems", "Communication Skills"]
    };

    function acadsCount() {
        const a = load("acads", null);
        return a && !Array.isArray(a) ? Object.values(a.data || {}).reduce((n, l) => n + l.length, 0) : 0;
    }

    function acadsPage() {
        const saved = load("acads", null);
        const st = saved && !Array.isArray(saved) ? saved : { level: "", term: "", data: {} };
        st.data = st.data || {};
        const persist = () => save("acads", st);
        const key = () => `${st.level}-${st.term}`;
        const list = () => (st.data[key()] = st.data[key()] || []);
        const termWord = () => (st.level === "school" ? "Class" : "Semester");

        const setup = el("div", { class: "pg-form ac-setup" });
        const work = el("div", { class: "ac-work" });
        const summary = el("div", { class: "ac-summary" });
        const chartBox = el("div", { class: "ac-chart" });
        const pctBox = el("div", { class: "ac-pcts" });
        const grid = el("div", { class: "pg-grid wide" });
        let cardRefs = [];

        /* ----- step 1 + 2: School/College, then class or semester ----- */
        function drawSetup() {
            const levels = [["school", "🏫 School"], ["college", "🎓 College"]].map(([v, label]) =>
                el("button", { type: "button", class: "chip lvl" + (st.level === v ? " on" : ""), onclick: () => {
                    if (st.level === v) return;
                    st.level = v; st.term = ""; persist(); drawAll();
                } }, label));

            let select = null;
            if (st.level) {
                const count = st.level === "school" ? 12 : 10;
                select = el("select", { class: "pg-select", "aria-label": termWord(), onchange: e => { st.term = e.target.value; persist(); drawAll(); } },
                    el("option", { value: "" }, `Choose ${termWord().toLowerCase()}`),
                    Array.from({ length: count }, (_, i) => el("option", { value: String(i + 1) }, `${termWord()} ${i + 1}`)));
                select.value = st.term;
            }
            setup.replaceChildren(
                el("div", { class: "ac-group" }, el("small", {}, "I STUDY IN"), el("div", { class: "ac-opts" }, levels)),
                select ? el("div", { class: "ac-group" }, el("small", {}, st.level === "school" ? "MY CLASS" : "MY SEMESTER"), select) : null);
        }

        /* ----- step 3: subjects ----- */
        function drawWork() {
            if (!st.level || !st.term) {
                work.replaceChildren(el("p", { class: "pg-empty" }, !st.level ? "Choose School or College to begin ✎" : `Pick your ${termWord().toLowerCase()} to see its subjects ✎`));
                return;
            }
            const name = el("input", { type: "text", placeholder: "Add a subject (e.g. Mathematics)", required: true, maxlength: 60, list: "acSubjects", autocomplete: "off" });
            const form = el("form", { class: "pg-form", onsubmit: e => {
                e.preventDefault();
                const n = name.value.trim();
                if (!n) return;
                list().push({ id: uid(), name: n, r: 0, total: "", got: "", note: "" });
                persist(); drawCards(); refresh(true);
                name.value = "";
            } },
                el("datalist", { id: "acSubjects" }, SUBJECT_HINTS[st.level].map(s => el("option", { value: s }))),
                name, el("button", { class: "primary-button", type: "submit" }, "+ Add subject"));

            work.replaceChildren(
                el("p", { class: "pg-sub" }, `${st.level === "school" ? "School" : "College"} · ${termWord()} ${st.term}`),
                form, summary,
                grid,
                el("div", { class: "pg-card ac-panel" },
                    el("div", { class: "ac-panel-head" }, el("h3", {}, "Total vs obtained marks"),
                        el("div", { class: "ac-legend" }, el("span", { class: "lg-t" }, "Total"), el("span", { class: "lg-o" }, "Obtained"))),
                    chartBox),
                el("div", { class: "pg-card ac-panel" }, el("h3", {}, "Percentage by subject"), pctBox));
            drawCards();
            refresh(true);
        }

        function drawCards() {
            const subjects = list();
            cardRefs = [];
            grid.replaceChildren(...(subjects.length ? subjects.map(card) : [el("p", { class: "pg-empty" }, "No subjects yet — add your first one above ✧")]));
        }

        function card(it) {
            const pct = el("span", { class: "ac-pct" });
            const fill = el("span", { class: "ac-fill" });
            const got = el("input", { type: "number", min: "0", step: "any", placeholder: "0", value: it.got, "aria-label": `Obtained marks in ${it.name}` });
            const total = el("input", { type: "number", min: "0", step: "any", placeholder: "100", value: it.total, "aria-label": `Total marks in ${it.name}` });
            [got, total].forEach(i => i.addEventListener("input", () => { it.got = got.value; it.total = total.value; persist(); refresh(false); }));

            const note = el("textarea", { rows: "3", maxlength: "400", placeholder: "Special note — key formulas, teacher tips, what to improve…", "aria-label": `Note for ${it.name}` });
            note.value = it.note || "";
            note.addEventListener("input", () => { it.note = note.value; persist(); });

            const starBtns = [1, 2, 3, 4, 5].map(n => el("button", { type: "button", "aria-label": `${n} stars`, onclick: () => {
                it.r = it.r === n ? 0 : n;
                starBtns.forEach((b, i) => b.classList.toggle("on", i < it.r));
                persist(); refresh(false);
            } }, "★"));
            starBtns.forEach((b, i) => b.classList.toggle("on", i < it.r));

            const article = el("article", { class: "pg-card ac-card" },
                el("button", { class: "pg-x", "aria-label": "Delete subject", onclick: () => {
                    st.data[key()] = list().filter(x => x !== it); persist(); drawCards(); refresh(true);
                } }, "×"),
                el("h3", {}, it.name),
                el("div", { class: "stars" }, starBtns),
                el("div", { class: "ac-marks" }, got, el("span", {}, "/"), total, pct),
                el("span", { class: "ac-track" }, fill),
                note);
            cardRefs.push({ it, article, pct, fill });
            return article;
        }

        /* ----- live numbers, graphs and card colours ----- */
        function refresh(animate) {
            const subjects = list();
            const valid = subjects.filter(s => num(s.total) > 0);
            const T = valid.reduce((n, s) => n + num(s.total), 0);
            const O = valid.reduce((n, s) => n + num(s.got), 0);
            const rated = subjects.filter(s => s.r);
            const tile = (label, value) => el("div", { class: "pg-card stat ac-tile" }, el("span", { class: "stat-n" }, value), el("h3", {}, label));
            summary.replaceChildren(
                tile("Subjects", String(subjects.length)),
                tile("Total marks", T ? fmt(T) : "—"),
                tile("Obtained", T ? fmt(O) : "—"),
                tile("Overall", T ? `${fmt(O / T * 100)}%` : "—"),
                tile("Avg rating", rated.length ? `${fmt(rated.reduce((n, s) => n + s.r, 0) / rated.length)} ★` : "—"));

            cardRefs.forEach(({ it, article, pct, fill }) => {
                const t = num(it.total), g = num(it.got);
                const over = t > 0 && g > t;
                const p = t > 0 ? g / t * 100 : null;
                pct.textContent = p === null ? "" : over ? "Check marks" : `${fmt(p)}%`;
                pct.classList.toggle("warn", over);
                fill.style.width = p === null ? "0%" : `${Math.min(100, p)}%`;
                article.classList.toggle("s2", p !== null && !over && p >= 75);
                article.classList.toggle("s1", p !== null && !over && p >= 50 && p < 75);
                article.classList.toggle("s0", p !== null && !over && p < 50);
            });

            chartBox.classList.toggle("grow", !!animate);
            if (!valid.length) {
                chartBox.innerHTML = `<p class="pg-empty">Enter total and obtained marks on a subject card to see your graph ✧</p>`;
                pctBox.replaceChildren(el("p", { class: "pg-empty" }, "Your percentages will appear here ✧"));
                return;
            }
            chartBox.innerHTML = chartSVG(valid);
            pctBox.replaceChildren(...valid.map(s => {
                const p = num(s.got) / num(s.total) * 100;
                return el("div", { class: "pct-row" }, el("span", { class: "pct-name", title: s.name }, s.name),
                    el("span", { class: "ac-track" }, el("span", { class: "ac-fill", style: `width:${Math.min(100, p)}%` })),
                    el("b", {}, `${fmt(p)}%`));
            }));
        }

        function chartSVG(valid) {
            const n = valid.length, gw = 88, padL = 46, padR = 14, padT = 26, padB = 50, H = 310, bw = 26;
            const W = Math.max(560, padL + padR + n * gw);
            const max = Math.max(...valid.map(s => Math.max(num(s.total), num(s.got))));
            const raw = max / 5, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
            const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
            const top = Math.ceil(max / step) * step;
            const plotH = H - padT - padB;
            const y = v => padT + plotH - (v / top) * plotH;
            let out = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:${W}px;height:auto" role="img" aria-label="Total versus obtained marks by subject">
                <defs>
                    <linearGradient id="gTotal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c999ff" stop-opacity=".75"/><stop offset="1" stop-color="#c999ff" stop-opacity=".2"/></linearGradient>
                    <linearGradient id="gGot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0a8dc"/><stop offset="1" stop-color="#8fd3f0"/></linearGradient>
                </defs>`;
            for (let v = 0; v <= top + 1e-9; v += step) {
                out += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity=".13"/><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
            }
            valid.forEach((s, i) => {
                const t = num(s.total), g = num(s.got);
                const x0 = padL + i * gw + (gw - 2 * bw - 6) / 2;
                const label = s.name.length > 11 ? s.name.slice(0, 10) + "…" : s.name;
                out += `<g><title>${esc(s.name)}: ${fmt(g)} of ${fmt(t)}</title>
                    <rect class="bar" x="${x0}" y="${y(t)}" width="${bw}" height="${padT + plotH - y(t)}" rx="6" fill="url(#gTotal)"/>
                    <rect class="bar" x="${x0 + bw + 6}" y="${y(g)}" width="${bw}" height="${padT + plotH - y(g)}" rx="6" fill="url(#gGot)"/>
                    <text x="${x0 + bw / 2}" y="${y(t) - 6}" text-anchor="middle">${fmt(t)}</text>
                    <text x="${x0 + bw + 6 + bw / 2}" y="${y(g) - 6}" text-anchor="middle">${fmt(g)}</text>
                    <text x="${padL + i * gw + gw / 2}" y="${H - padB + 22}" text-anchor="middle" class="sub">${esc(label)}</text></g>`;
            });
            return out + "</svg>";
        }

        function drawAll() { drawSetup(); drawWork(); }
        drawAll();
        return shell("✎", "Acads", "Your learning space", setup, work);
    }

    /* ---------- music: library, favourites, reels, playlists, suggestions ---------- */
    let audioEl = null, audioBtn = null;
    function stopPreview() {
        if (audioEl) { audioEl.pause(); audioEl = null; }
        if (audioBtn) { audioBtn.textContent = "▶"; audioBtn = null; }
    }
    function togglePreview(url, btn) {
        if (audioEl && audioEl._url === url) { stopPreview(); return; }
        stopPreview();
        audioEl = new Audio(url);
        audioEl._url = url;
        audioBtn = btn;
        btn.textContent = "❚❚";
        audioEl.addEventListener("ended", stopPreview);
        audioEl.play().catch(stopPreview);
    }

    // Song search: Apple iTunes first, Deezer as backup. Both are free, need no key,
    // and are loaded with JSONP so the browser's cross-origin rules can't block them.
    async function itunesSongs(term, limit) {
        const d = await jsonp(`https://itunes.apple.com/search?media=music&entity=song&limit=${limit}&term=${encodeURIComponent(term)}`);
        return (d.results || []).map(r => ({
            title: r.trackName, artist: r.artistName || "", album: r.collectionName || "",
            year: (r.releaseDate || "").slice(0, 4),
            art: (r.artworkUrl100 || "").replace(/\d+x\d+bb/, "300x300bb"), preview: r.previewUrl || ""
        }));
    }
    async function deezerSongs(term, limit) {
        const d = await jsonp(`https://api.deezer.com/search?limit=${limit}&output=jsonp&q=${encodeURIComponent(term)}`);
        return (d.data || []).map(r => ({
            title: r.title, artist: r.artist ? r.artist.name : "", album: r.album ? r.album.title : "",
            year: "", art: r.album ? r.album.cover_medium : "", preview: r.preview || ""
        }));
    }
    const songKey = (t, a) => `${t}|${a || ""}`.toLowerCase();
    async function searchSongs(term, limit = 8) {
        let out = [], fails = 0;
        for (const fn of [itunesSongs, deezerSongs]) {
            try { out = await fn(term, limit); }
            catch (e) { fails++; console.warn("[downut] song search failed:", e.message); }
            if (out.length) break;
        }
        if (!out.length && fails === 2) throw new Error("search unavailable");
        const seen = new Set();
        return out.filter(r => r.title && !seen.has(songKey(r.title, r.artist)) && seen.add(songKey(r.title, r.artist))).slice(0, limit);
    }

    // Dropdown of live suggestions under a text input.
    function suggest(input, onPick, opts = {}) {
        const box = el("div", { class: "sg-box" + (opts.square === false ? "" : " sq") });
        box.hidden = true;
        let results = [], active = -1, timer3 = null, seq = 0, failed = false;

        function show(term) {
            active = -1;
            box.replaceChildren(...(results.length ? results.map(r =>
                el("button", { type: "button", class: "sg-item", onmousedown: e => e.preventDefault(), onclick: () => { box.hidden = true; onPick(r); } },
                    r.art ? el("img", { src: r.art, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : el("span", { class: "sg-blank" }),
                    el("span", {}, el("b", {}, r.title), el("small", {}, [r.artist, r.album, r.year].filter(Boolean).join(" · ")))))
                : [el("p", { class: "sg-none" }, failed ? `Couldn't reach the ${opts.what || "music"} search right now — you can still add it by name`
                    : `No matches for “${term}” — you can still add it by name`)]));
            box.hidden = false;
        }
        input.addEventListener("input", () => {
            clearTimeout(timer3);
            const term = input.value.trim();
            if (term.length < 2) { box.hidden = true; return; }
            timer3 = setTimeout(async () => {
                const mine = ++seq;
                failed = false;
                try { results = await (opts.search || searchSongs)(term, 6); } catch { results = []; failed = true; }
                if (mine === seq && document.activeElement === input) show(term);
            }, 300);
        });
        input.addEventListener("blur", () => { box.hidden = true; });
        input.addEventListener("keydown", e => {
            const rows = box.querySelectorAll(".sg-item");
            if (box.hidden || !rows.length) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                active = (active + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
                rows.forEach((r, i) => r.classList.toggle("on", i === active));
            } else if (e.key === "Enter" && active >= 0) {
                e.preventDefault(); box.hidden = true; onPick(results[active]);
            } else if (e.key === "Escape") box.hidden = true;
        });
        return box;
    }

    function musicPage() {
        let songs = load("music", []);
        let lists = load("musicPlaylists", []);
        let tab = "library", filter = "all";
        const statuses = COLLECTIONS.music.status;
        const saveAll = () => { save("music", songs); save("musicPlaylists", lists); };
        const subtitle = it => it.artist ? [it.artist, it.album].filter(Boolean).join(" · ") : (it.extra || "");
        const total = el("p", { class: "pg-sub" });
        const tabs = el("div", { class: "pg-chips" });
        const view = el("div");

        function updateTotal() {
            total.textContent = `${songs.length} songs · ${songs.filter(s => s.fav).length} favourites · ${lists.length} playlists`;
        }
        function addSong(o) {
            songs.unshift({ id: uid(), s: 0, r: 0, fav: false, reel: false, ...o });
            saveAll(); updateTotal();
        }
        const art = (src, cls = "pg-poster sq") => src
            ? el("img", { class: cls, src, alt: "", loading: "lazy", referrerpolicy: "no-referrer",
                onerror: e => e.target.replaceWith(el("span", { class: cls + " art-blank" }, "♫")) })
            : el("span", { class: cls + " art-blank" }, "♫");
        const playBtn = url => url ? el("button", { class: "mini", type: "button", "aria-label": "Play 30-second preview",
            onclick: e => togglePreview(url, e.currentTarget) }, "▶") : null;

        /* ===== Library ===== */
        function libraryView() {
            const grid = el("div", { class: "pg-grid wide" });
            const chips = el("div", { class: "pg-chips" });

            const title = el("input", { type: "text", placeholder: "Search a song…", required: true, maxlength: 80, autocomplete: "off" });
            const artist = el("input", { type: "text", placeholder: "Artist", maxlength: 60 });
            const thumb = el("img", { class: "sg-thumb sq", alt: "", referrerpolicy: "no-referrer" });
            thumb.hidden = true;
            let picked = null, reel = false;
            const reelBtn = el("button", { type: "button", class: "chip reel-toggle", title: "Mark as a song you found on a reel",
                onclick: () => { reel = !reel; reelBtn.classList.toggle("on", reel); } }, "🎞 From a reel");
            const box = suggest(title, r => { picked = r; title.value = r.title; artist.value = r.artist; thumb.src = r.art; thumb.hidden = !r.art; });
            title.addEventListener("input", () => { picked = null; thumb.hidden = true; });

            const form = el("form", { class: "pg-form", onsubmit: async e => {
                e.preventDefault();
                const t = title.value.trim();
                if (!t) return;
                const a = artist.value.trim();
                let p = picked;
                if (!p) {   // typed without choosing: try an exact match so we still get the cover
                    try {
                        p = (await searchSongs(`${t} ${a}`.trim(), 6)).find(r => r.title.toLowerCase() === t.toLowerCase()
                            && (!a || r.artist.toLowerCase().includes(a.toLowerCase()))) || null;
                    } catch { /* add by name */ }
                }
                addSong({ title: p ? p.title : t, artist: p ? p.artist : a, album: p ? p.album : "", year: p ? p.year : "",
                    art: p ? p.art : "", preview: p ? p.preview : "", reel });
                title.value = artist.value = "";
                picked = null; reel = false; thumb.hidden = true; box.hidden = true; reelBtn.classList.remove("on");
                drawGrid();
            } }, el("div", { class: "sg-wrap" }, title, box), artist, reelBtn, thumb, el("button", { class: "primary-button", type: "submit" }, "+ Add"));

            function songCard(it) {
                const article = el("article", { class: `pg-card has-poster s${it.s}` });
                const status = el("button", { class: "pg-status", title: "Click to change status", onclick: () => {
                    it.s = (it.s + 1) % statuses.length;
                    status.textContent = statuses[it.s];
                    article.classList.remove("s0", "s1", "s2"); article.classList.add(`s${it.s}`);
                    saveAll();
                    if (typeof filter === "number") drawGrid();
                } }, statuses[it.s]);
                const heart = el("button", { class: "mini heart" + (it.fav ? " on" : ""), type: "button", "aria-label": "Favourite", onclick: () => {
                    it.fav = !it.fav;
                    heart.classList.toggle("on", it.fav); heart.textContent = it.fav ? "♥" : "♡";
                    saveAll(); updateTotal();
                    if (filter === "fav") drawGrid();
                } }, it.fav ? "♥" : "♡");
                const starBtns = [1, 2, 3, 4, 5].map(n => el("button", { type: "button", "aria-label": `${n} stars`, onclick: () => {
                    it.r = it.r === n ? 0 : n;
                    starBtns.forEach((b, i) => b.classList.toggle("on", i < it.r));
                    saveAll();
                } }, "★"));
                starBtns.forEach((b, i) => b.classList.toggle("on", i < it.r));

                const own = lists.filter(l => !l.spotify);
                const sel = el("select", { class: "pl-select", "aria-label": "Add to playlist", disabled: own.length ? null : "", title: own.length ? "" : "Create a playlist first",
                    onchange: () => {
                        const pl = own.find(l => l.id === sel.value);
                        if (pl && !pl.tracks.includes(it.id)) { pl.tracks.push(it.id); saveAll(); }
                        sel.options[0].textContent = pl ? "✓ Added" : "＋ Playlist";
                        sel.value = "";
                        setTimeout(() => { sel.options[0].textContent = "＋ Playlist"; }, 1200);
                    } }, el("option", { value: "" }, "＋ Playlist"), own.map(l => el("option", { value: l.id }, l.name)));

                article.append(
                    el("button", { class: "pg-x", "aria-label": "Delete song", onclick: () => {
                        songs = songs.filter(x => x !== it);
                        lists.forEach(l => { l.tracks = l.tracks.filter(id => id !== it.id); });
                        saveAll(); updateTotal(); drawGrid();
                    } }, "×"),
                    art(it.art),
                    el("div", { class: "pg-body" },
                        el("h3", {}, it.title),
                        subtitle(it) ? el("p", {}, subtitle(it)) : null,
                        it.reel ? el("span", { class: "reel-badge" }, "🎞 Reel song") : null,
                        el("div", { class: "song-actions" }, status, heart, playBtn(it.preview)),
                        el("div", { class: "stars" }, starBtns),
                        sel));
                return article;
            }

            function drawGrid() {
                const filters = [["all", "All"], ...statuses.map((s, i) => [i, s]), ["fav", "♥ Favourites"], ["reel", "🎞 Reels"]];
                chips.replaceChildren(...filters.map(([v, label]) =>
                    el("button", { class: "chip" + (filter === v ? " on" : ""), onclick: () => { filter = v; drawGrid(); } }, label)));
                const shown = songs.filter(s => filter === "all" || (typeof filter === "number" ? s.s === filter : filter === "fav" ? s.fav : s.reel));
                stopPreview();
                grid.replaceChildren(...(shown.length ? shown.map(songCard)
                    : [el("p", { class: "pg-empty" }, songs.length ? "Nothing here yet ♫" : "Your soundtrack starts here — search a song above ♫")]));
            }
            drawGrid();
            return el("div", {}, form, chips, grid);
        }

        /* ===== Playlists ===== */
        function playlistsView() {
            const name = el("input", { type: "text", placeholder: "New playlist name", required: true, maxlength: 50 });
            const link = el("input", { type: "url", placeholder: "Spotify playlist link (optional)" });
            const msg = el("p", { class: "pg-sub" }, "Paste a public Spotify playlist link to listen to it right here.");
            const grid = el("div", { class: "pg-grid wide" });

            const form = el("form", { class: "pg-form", onsubmit: e => {
                e.preventDefault();
                let spotify = "";
                if (link.value.trim()) {
                    const m = /spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/([A-Za-z0-9]+)/.exec(link.value);
                    if (!m) { msg.textContent = "That doesn't look like a Spotify playlist link (open.spotify.com/playlist/…)."; return; }
                    spotify = m[1];
                }
                lists.unshift({ id: uid(), name: name.value.trim(), spotify, tracks: [] });
                saveAll(); updateTotal();
                name.value = link.value = "";
                msg.textContent = "Playlist created ♡";
                drawLists();
            } }, name, link, el("button", { class: "primary-button", type: "submit" }, "+ Create"));

            function drawLists() {
                grid.replaceChildren(...(lists.length ? lists.map(l => {
                    const tracks = l.tracks.map(id => songs.find(s => s.id === id)).filter(Boolean);
                    const body = l.spotify
                        ? [el("iframe", { class: "sp-embed", src: `https://open.spotify.com/embed/playlist/${l.spotify}?utm_source=generator&theme=0`, height: "352", loading: "lazy",
                            allow: "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture", title: l.name }),
                           el("a", { class: "sp-link", href: `https://open.spotify.com/playlist/${l.spotify}`, target: "_blank", rel: "noopener" }, "Open in Spotify ↗")]
                        : tracks.length ? tracks.map(t => el("div", { class: "pl-row" }, art(t.art, "pl-art"),
                            el("span", {}, el("b", {}, t.title), el("small", {}, t.artist || t.extra || "")),
                            playBtn(t.preview) || el("span"),
                            el("button", { class: "pg-x static", "aria-label": "Remove from playlist", onclick: () => { l.tracks = l.tracks.filter(id => id !== t.id); saveAll(); drawLists(); } }, "×")))
                        : [el("p", { class: "pg-empty small" }, "Empty — use “＋ Playlist” on a song in your Library ♫")];
                    return el("article", { class: "pg-card pl-card" },
                        el("button", { class: "pg-x", "aria-label": "Delete playlist", onclick: () => { lists = lists.filter(x => x !== l); saveAll(); updateTotal(); drawLists(); } }, "×"),
                        el("h3", {}, l.name),
                        el("p", {}, l.spotify ? "Spotify playlist" : `${tracks.length} song${tracks.length === 1 ? "" : "s"}`),
                        body);
                }) : [el("p", { class: "pg-empty" }, "Create your first playlist above ♫")]));
                stopPreview();
            }
            drawLists();
            return el("div", {}, form, msg, grid);
        }

        /* ===== Suggestions (based on the artists you already saved) ===== */
        function suggestionsView() {
            const note = el("p", { class: "pg-sub" });
            const grid = el("div", { class: "pg-grid wide" });
            let found = [];

            function render() {
                grid.replaceChildren(...found.map(r => {
                    const card = el("article", { class: "pg-card has-poster s0" },
                        art(r.art),
                        el("div", { class: "pg-body" }, el("h3", {}, r.title),
                            el("p", {}, [r.artist, r.album].filter(Boolean).join(" · ")),
                            el("div", { class: "song-actions" }, playBtn(r.preview),
                                el("button", { class: "pg-status", onclick: () => { addSong(r); found = found.filter(x => x !== r); render(); } }, "+ Add to library"))));
                    return card;
                }));
            }

            async function load2() {
                const artists = [...new Set(songs.map(s => s.artist).filter(Boolean))];
                if (!artists.length) {
                    note.textContent = "Add a few songs from the search (so we know the artists) and suggestions will appear here ✧";
                    return;
                }
                const picks = artists.sort(() => Math.random() - 0.5)
                    .sort((a, b) => songs.filter(s => s.artist === b && s.fav).length - songs.filter(s => s.artist === a && s.fav).length).slice(0, 3);
                note.textContent = "Finding songs you might love…";
                grid.replaceChildren();
                const batches = await Promise.all(picks.map(a => searchSongs(a, 8).catch(() => [])));
                const have = new Set(songs.map(s => songKey(s.title, s.artist)));
                const seen = new Set();
                found = batches.flat().filter(r => !have.has(songKey(r.title, r.artist)) && !seen.has(songKey(r.title, r.artist)) && seen.add(songKey(r.title, r.artist))).slice(0, 9);
                note.textContent = found.length ? `Because you like ${picks.join(", ")} ✧` : "Couldn't find new songs right now — try again in a moment.";
                render();
            }
            load2();
            return el("div", {}, el("div", { class: "pg-chips" }, el("button", { class: "chip", onclick: () => { stopPreview(); load2(); } }, "↻ New suggestions")), note, grid);
        }

        function draw() {
            tabs.replaceChildren(...[["library", "♫ Library"], ["playlists", "📃 Playlists"], ["suggestions", "✧ Suggestions"]].map(([v, label]) =>
                el("button", { class: "chip lvl" + (tab === v ? " on" : ""), onclick: () => { tab = v; stopPreview(); draw(); } }, label)));
            view.replaceChildren(tab === "library" ? libraryView() : tab === "playlists" ? playlistsView() : suggestionsView());
        }

        updateTotal();
        draw();
        return shell("♫", "Music", "Your soundtrack of life", total, tabs, view);
    }

    /* ---------- books: cover cards, goal bar, thoughts & gift ideas ---------- */
    const withTimeout = (promise, ms = 7000) => Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
    async function getJSON(url) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
    }

    // Book search: Open Library first, Google Books as backup. Both free, no key.
    async function openLibraryBooks(term, limit) {
        const d = await getJSON(`https://openlibrary.org/search.json?q=${encodeURIComponent(term)}&limit=${limit}&fields=title,author_name,first_publish_year,cover_i`);
        return (d.docs || []).map(b => ({
            title: b.title, artist: (b.author_name || [])[0] || "", album: "",
            year: b.first_publish_year ? String(b.first_publish_year) : "",
            art: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg` : ""
        }));
    }
    async function googleBooks(term, limit) {
        const d = await getJSON(`https://www.googleapis.com/books/v1/volumes?printType=books&maxResults=${Math.min(limit, 20)}&q=${encodeURIComponent(term)}`);
        return (d.items || []).map(({ volumeInfo: v = {} }) => ({
            title: v.title, artist: (v.authors || [])[0] || "", album: "", year: (v.publishedDate || "").slice(0, 4),
            art: ((v.imageLinks || {}).thumbnail || "").replace("http://", "https://").replace("&edge=curl", "")
        }));
    }
    async function searchBooks(term, limit = 8) {
        let out = [], fails = 0;
        for (const fn of [openLibraryBooks, googleBooks]) {
            try { out = await withTimeout(fn(term, limit * 2)); }
            catch (e) { fails++; console.warn("[downut] book search failed:", e.message); }
            if (out.length) break;
        }
        if (!out.length && fails === 2) throw new Error("search unavailable");
        const seen = new Set();
        return out.sort((a, b) => (b.art ? 1 : 0) - (a.art ? 1 : 0))   // covers first
            .filter(r => r.title && !seen.has(songKey(r.title, r.artist)) && seen.add(songKey(r.title, r.artist))).slice(0, limit);
    }

    function booksPage() {
        const statuses = COLLECTIONS.books.status;   // Want to read / Reading / Finished
        const year = new Date().getFullYear();
        let books = load("books", []);
        books.forEach(b => {
            if (b.s === 2 && !b.finishedAt) b.finishedAt = Date.now();
            if (!b.author && b.extra) b.author = b.extra;      // older entries
        });
        let goal = load("booksGoal", 12);
        let filter = "all";
        const persist = () => save("books", books);

        /* ----- yearly goal bar ----- */
        const bigNum = el("div", { class: "goal-num" });
        const goalNote = el("p", { class: "goal-note" });
        const fill = el("span", { class: "ac-fill" });
        const stats = el("div", { class: "goal-stats" });
        const goalInput = el("input", { type: "number", min: "1", max: "999", value: String(goal), "aria-label": "Books goal for this year" });
        const setGoal = n => { goal = Math.max(1, Math.min(999, n)); goalInput.value = goal; save("booksGoal", goal); updateGoal(); };
        goalInput.addEventListener("input", () => { const n = parseInt(goalInput.value, 10); if (n > 0) { goal = Math.min(n, 999); save("booksGoal", goal); updateGoal(); } });

        const goalPanel = el("div", { class: "pg-card goal-card" },
            el("div", {}, el("p", { class: "eyebrow" }, `${year} READING GOAL`), bigNum, goalNote),
            el("div", { class: "goal-side" }, el("small", {}, "MY GOAL"),
                el("div", { class: "goal-step" },
                    el("button", { type: "button", "aria-label": "Decrease goal", onclick: () => setGoal(goal - 1) }, "−"), goalInput,
                    el("button", { type: "button", "aria-label": "Increase goal", onclick: () => setGoal(goal + 1) }, "+"))),
            el("span", { class: "ac-track goal-track" }, fill), stats);

        function updateGoal() {
            const read = books.filter(b => b.s === 2 && new Date(b.finishedAt).getFullYear() === year).length;
            bigNum.replaceChildren(el("b", {}, String(read)), ` / ${goal} books`);
            fill.style.width = `${Math.min(100, read / goal * 100)}%`;
            const day = Math.floor((Date.now() - new Date(year, 0, 1)) / 864e5) + 1;
            const expected = goal * day / 365;
            goalNote.textContent = read >= goal ? "Goal reached — what a reader! 🎉"
                : `${goal - read} to go · ` + (read - expected >= 0.5 ? "ahead of schedule ✦" : read - expected > -0.5 ? "right on track ♡"
                    : `${Math.ceil(expected - read)} behind schedule — you've got this`);
            const stat = (label, n) => el("span", { class: "goal-stat" }, el("b", {}, String(n)), ` ${label}`);
            stats.replaceChildren(stat("reading now", books.filter(b => b.s === 1).length),
                stat("want to read", books.filter(b => b.s === 0).length),
                stat("gifts planned", books.filter(b => b.gift).length));
        }

        /* ----- add form with live search + covers ----- */
        const grid = el("div", { class: "book-grid" });
        const chips = el("div", { class: "pg-chips" });
        const title = el("input", { type: "text", placeholder: "Search a book…", required: true, maxlength: 90, autocomplete: "off" });
        const author = el("input", { type: "text", placeholder: "Author", maxlength: 60 });
        const thumb = el("img", { class: "sg-thumb", alt: "", referrerpolicy: "no-referrer" });
        thumb.hidden = true;
        let picked = null;
        const box = suggest(title, r => { picked = r; title.value = r.title; author.value = r.artist; thumb.src = r.art; thumb.hidden = !r.art; },
            { search: searchBooks, what: "book", square: false });
        title.addEventListener("input", () => { picked = null; thumb.hidden = true; });

        const form = el("form", { class: "pg-form", onsubmit: async e => {
            e.preventDefault();
            const t = title.value.trim();
            if (!t) return;
            const a = author.value.trim();
            let p = picked;
            if (!p) {
                try { p = (await searchBooks(`${t} ${a}`.trim(), 6)).find(r => r.title.toLowerCase() === t.toLowerCase()) || null; } catch { /* add by name */ }
            }
            books.unshift({ id: uid(), title: p ? p.title : t, author: p ? p.artist : a, year: p ? p.year : "", cover: p ? p.art : "",
                s: 0, r: 0, note: "", gift: "", finishedAt: null });
            persist();
            title.value = author.value = "";
            picked = null; thumb.hidden = true; box.hidden = true;
            updateGoal(); drawGrid();
        } }, el("div", { class: "sg-wrap" }, title, box), author, thumb, el("button", { class: "primary-button", type: "submit" }, "+ Add"));

        /* ----- the book cards ----- */
        const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

        function coverEl(b) {
            const gen = el("div", { class: `gen-cover g${hash(b.title) % 5}` }, el("span", {}, (b.title[0] || "?").toUpperCase()));
            return b.cover
                ? el("img", { class: "cover-img", src: b.cover, alt: `${b.title} cover`, loading: "lazy", referrerpolicy: "no-referrer", onerror: e => e.target.replaceWith(gen) })
                : gen;
        }

        function bookCard(b) {
            const book = el("article", { class: `book s${b.s}` });
            const gift = el("span", { class: "gift-badge" });
            const showGift = () => { gift.textContent = b.gift ? `🎁 For ${b.gift}` : ""; gift.hidden = !b.gift; };
            showGift();

            const status = el("button", { class: "pg-status bk-status", type: "button", title: "Click to change status", onclick: () => {
                b.s = (b.s + 1) % statuses.length;
                b.finishedAt = b.s === 2 ? Date.now() : null;
                status.textContent = statuses[b.s];
                book.classList.remove("s0", "s1", "s2"); book.classList.add(`s${b.s}`);
                persist(); updateGoal();
                if (typeof filter === "number") drawGrid();
            } }, statuses[b.s]);

            const starBtns = [1, 2, 3, 4, 5].map(n => el("button", { type: "button", "aria-label": `${n} stars`, onclick: () => {
                b.r = b.r === n ? 0 : n;
                starBtns.forEach((s, i) => s.classList.toggle("on", i < b.r));
                persist();
            } }, "★"));
            starBtns.forEach((s, i) => s.classList.toggle("on", i < b.r));

            const front = el("div", { class: "book-face book-front" }, el("span", { class: "spine" }), coverEl(b), el("span", { class: "book-shade" }),
                el("div", { class: "bk-top" }, status, el("span", { class: "bk-actions" },
                    el("button", { class: "bk-btn", type: "button", "aria-label": "My thoughts and gift idea", title: "My thoughts & gift idea", onclick: () => setOpen(true) }, "✎"),
                    el("button", { class: "bk-btn", type: "button", "aria-label": "Delete book", onclick: () => { books = books.filter(x => x !== b); persist(); updateGoal(); drawGrid(); } }, "×"))),
                el("div", { class: "bk-info" }, el("h3", {}, b.title), b.author ? el("p", {}, b.author) : null, el("div", { class: "stars" }, starBtns), gift));

            const note = el("textarea", { maxlength: "500", placeholder: "What do you want to say about this book?", "aria-label": "My thoughts" });
            note.value = b.note || "";
            note.addEventListener("input", () => { b.note = note.value; persist(); });
            const giftIn = el("input", { type: "text", maxlength: "40", placeholder: "Who would you gift it to?", "aria-label": "Gift it to" });
            giftIn.value = b.gift || "";
            giftIn.addEventListener("input", () => { b.gift = giftIn.value.trim(); showGift(); persist(); updateGoal(); });

            const back = el("div", { class: "book-face book-back" }, el("span", { class: "spine" }),
                el("small", {}, "MY THOUGHTS"), note, el("small", {}, "🎁 GIFT IT TO"), giftIn,
                el("button", { class: "chip", type: "button", onclick: () => setOpen(false) }, "← Back to cover"));

            function setOpen(v) { book.classList.toggle("open", v); front.inert = v; back.inert = !v; }
            back.inert = true;

            book.append(el("div", { class: "book-inner" }, front, back));
            return el("div", { class: "book-wrap" }, book, el("span", { class: "pages" }));
        }

        function drawGrid() {
            const filters = [["all", "All"], ...statuses.map((s, i) => [i, s]), ["gift", "🎁 Gifts"]];
            chips.replaceChildren(...filters.map(([v, label]) =>
                el("button", { class: "chip" + (filter === v ? " on" : ""), onclick: () => { filter = v; drawGrid(); } }, label)));
            const shown = books.filter(b => filter === "all" || (filter === "gift" ? b.gift : b.s === filter));
            grid.replaceChildren(...(shown.length ? shown.map(bookCard)
                : [el("p", { class: "pg-empty" }, books.length ? "Nothing on this shelf yet 📖" : "Your shelf is empty — search a book above 📖")]));
        }

        updateGoal();
        drawGrid();
        return shell("📖", "Books", "Worlds between pages", goalPanel, form, chips, grid);
    }

    /* ---------- coding: languages, projects (glass notepad), DSA, ranks, contests, questions ---------- */
    let closeNotepadFn = null;
    const closeNotepad = () => { if (closeNotepadFn) closeNotepadFn(); };

    const LANGS = ["C", "C++", "Java", "Python", "JavaScript", "TypeScript", "Go", "Rust", "SQL", "HTML/CSS"];
    const GLYPH = { "C": "C", "C++": "C++", "Java": "Jv", "Python": "Py", "JavaScript": "JS", "TypeScript": "TS", "Go": "Go", "Rust": "Rs", "SQL": "SQL", "HTML/CSS": "</>" };
    const LEVELS = ["Not started", "Learning", "Comfortable", "Strong"];
    const DSA_TOPICS = ["Arrays", "Strings", "Hashing", "Two Pointers", "Sliding Window", "Prefix Sums", "Sorting", "Binary Search", "Recursion",
        "Backtracking", "Linked List", "Stack", "Queue", "Monotonic Stack", "Heap / Priority Queue", "Trees", "Binary Search Tree", "Tries",
        "Graphs (BFS / DFS)", "Shortest Paths", "Union Find", "Dynamic Programming", "Greedy", "Bit Manipulation", "Math / Number Theory", "Segment Tree"];
    const PLATFORMS = ["Codeforces", "CodeChef", "LeetCode", "GeeksforGeeks", "AtCoder", "Other"];

    const select = (opts, value, onchange, cls = "pg-select") => {
        const s = el("select", { class: cls }, opts.map(([v, l]) => el("option", { value: v }, l)));
        s.value = value;
        if (onchange) s.addEventListener("change", () => onchange(s.value));
        return s;
    };
    const ago = ts => {
        const m = Math.floor((Date.now() - ts) / 60000);
        return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago`
            : m < 10080 ? `${Math.floor(m / 1440)}d ago` : new Date(ts).toLocaleDateString();
    };

    // Rank titles / colours for each platform
    const cfTitle = r => [[3000, "Legendary Grandmaster"], [2600, "International Grandmaster"], [2400, "Grandmaster"], [2300, "International Master"],
        [2100, "Master"], [1900, "Candidate Master"], [1600, "Expert"], [1400, "Specialist"], [1200, "Pupil"], [0, "Newbie"]].find(([m]) => r >= m)[1];
    const ccStars = r => r >= 2500 ? 7 : r >= 2200 ? 6 : r >= 2000 ? 5 : r >= 1800 ? 4 : r >= 1600 ? 3 : r >= 1400 ? 2 : 1;
    const RANKS = {
        cf: { label: "Codeforces", url: h => `https://codeforces.com/profile/${h}`,
            title: r => cfTitle(r), color: r => r >= 2400 ? "#ff8a8a" : r >= 2100 ? "#ffb170" : r >= 1900 ? "#c999ff" : r >= 1600 ? "#8fb4ff" : r >= 1400 ? "#7fe3d6" : r >= 1200 ? "#8fe28f" : "#d6d0e4" },
        cc: { label: "CodeChef", url: h => `https://www.codechef.com/users/${h}`,
            title: r => `${"★".repeat(ccStars(r))} ${ccStars(r)} star`, color: r => ["#d6d0e4", "#8fe28f", "#8fb4ff", "#c999ff", "#ffe08a", "#ffb170", "#ff8a8a"][ccStars(r) - 1] },
        lc: { label: "LeetCode", url: h => `https://leetcode.com/u/${h}/`,
            title: r => r >= 2150 ? "Guardian" : r >= 1850 ? "Knight" : "Contestant", color: r => r >= 2150 ? "#8fb4ff" : r >= 1850 ? "#8fe28f" : "#d6d0e4" }
    };
    const problemUrl = (platform, no) => {
        const n = no.trim();
        if (platform === "Codeforces") { const m = /^(\d+)\s*([A-Za-z]\d?)$/.exec(n); if (m) return `https://codeforces.com/problemset/problem/${m[1]}/${m[2].toUpperCase()}`; }
        if (platform === "LeetCode") return `https://leetcode.com/problemset/?search=${encodeURIComponent(n)}`;
        if (platform === "CodeChef" && /^[A-Za-z0-9_]+$/.test(n)) return `https://www.codechef.com/problems/${n.toUpperCase()}`;
        return "";
    };

    /* Glass notepad: opens over the page, autosaves into the project, can download as .txt */
    function openNotepad(proj, langs, persistFn, onClose) {
        closeNotepad();
        const name = el("input", { class: "np-name", value: proj.name, maxlength: 60, "aria-label": "File name" });
        const langSel = select([["", "No language"], ...langs.map(l => [l, l])], proj.lang || "", null, "pg-select np-lang");
        const area = el("textarea", { class: "np-area", spellcheck: "false", placeholder: "Start writing — notes, pseudocode, ideas, code…" });
        area.value = proj.text || "";
        const status = el("span", { class: "np-status" });
        const stats = () => `${area.value ? area.value.split("\n").length : 0} lines · ${(area.value.trim().match(/\S+/g) || []).length} words`;
        let t = null;

        const commit = () => {
            proj.name = name.value.trim() || "Untitled";
            proj.lang = langSel.value;
            proj.text = area.value;
            proj.updated = Date.now();
            persistFn();
            status.textContent = `Saved ✓ · ${stats()}`;
        };
        const queue = () => { status.textContent = "Saving…"; clearTimeout(t); t = setTimeout(commit, 350); };
        name.addEventListener("input", queue);
        area.addEventListener("input", queue);
        langSel.addEventListener("change", commit);
        area.addEventListener("keydown", e => {
            if (e.key === "Tab") { e.preventDefault(); area.setRangeText("    ", area.selectionStart, area.selectionEnd, "end"); queue(); }
        });

        const onKey = e => { if (e.key === "Escape") close(); };
        function close() {
            clearTimeout(t);
            commit();
            overlay.remove();
            document.removeEventListener("keydown", onKey);
            closeNotepadFn = null;
            if (onClose) onClose();
        }
        const download = () => {
            const url = URL.createObjectURL(new Blob([area.value], { type: "text/plain" }));
            const a = el("a", { href: url, download: `${(name.value.trim() || "untitled").replace(/[^\w\- ]+/g, "")}.txt` });
            document.body.append(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        };

        const overlay = el("div", { class: "np-overlay", onmousedown: e => { if (e.target === overlay) close(); } },
            el("div", { class: "np-panel", role: "dialog", "aria-label": "Notepad" },
                el("div", { class: "np-head" }, el("span", { class: "np-ico" }, "📄"), name, el("span", { class: "np-ext" }, ".txt"), langSel,
                    el("button", { class: "bk-btn", type: "button", "aria-label": "Close notepad", onclick: close }, "×")),
                area,
                el("div", { class: "np-foot" }, status, el("button", { class: "chip", type: "button", onclick: download }, "⬇ Download .txt"))));
        document.body.append(overlay);
        document.addEventListener("keydown", onKey);
        closeNotepadFn = close;
        status.textContent = `Saved ✓ · ${stats()}`;
        area.focus();
    }

    function codingCount() {
        const c = load("coding", null);
        return Array.isArray(c) ? c.length : c && c.projects ? c.projects.length : 0;
    }

    function codingPage() {
        const raw = load("coding", null);
        const st = raw && !Array.isArray(raw) ? raw : {};
        if (Array.isArray(raw)) st.projects = raw.map(x => ({ id: x.id || uid(), name: x.title || "Untitled", lang: x.extra || "", text: "", updated: Date.now() }));
        st.langs ||= {}; st.customLangs ||= []; st.projects ||= []; st.contests ||= []; st.questions ||= [];
        st.ranks = st.ranks && !Array.isArray(st.ranks) ? st.ranks : {};
        st.dsa ||= {}; st.dsa.done ||= {}; st.dsa.tough ||= {}; st.dsa.custom ||= [];
        const persist = () => save("coding", st);
        const langNames = () => [...LANGS, ...st.customLangs];
        let tab = "languages", projFilter = "all";
        const tabs = el("div", { class: "pg-chips" });
        const view = el("div");

        /* ===== Languages ===== */
        function languagesView() {
            const grid = el("div", { class: "pg-grid lang-grid" });
            const input = el("input", { type: "text", placeholder: "Add another language (e.g. Kotlin)", maxlength: 24 });
            const form = el("form", { class: "pg-form", onsubmit: e => {
                e.preventDefault();
                const n = input.value.trim();
                if (n && !langNames().some(l => l.toLowerCase() === n.toLowerCase())) { st.customLangs.push(n); persist(); }
                input.value = ""; draw();
            } }, input, el("button", { class: "primary-button", type: "submit" }, "+ Add language"));

            function draw() {
                grid.replaceChildren(...langNames().map(name => {
                    const lvl = st.langs[name] || 0;
                    const count = st.projects.filter(p => p.lang === name).length;
                    return el("article", { class: `pg-card lang-card lv${lvl}` },
                        st.customLangs.includes(name) ? el("button", { class: "pg-x", "aria-label": `Remove ${name}`, onclick: () => {
                            st.customLangs = st.customLangs.filter(l => l !== name);
                            st.projects.forEach(p => { if (p.lang === name) p.lang = ""; });
                            persist(); draw();
                        } }, "×") : null,
                        el("span", { class: "lang-glyph" }, GLYPH[name] || name.slice(0, 2)),
                        el("h3", {}, name),
                        el("button", { class: "pg-status", title: "Click to change your level", onclick: () => { st.langs[name] = (lvl + 1) % LEVELS.length; persist(); draw(); } }, LEVELS[lvl]),
                        el("button", { class: "lang-link", onclick: () => { projFilter = name; tab = "projects"; drawTab(); } }, `${count} project${count === 1 ? "" : "s"} →`));
                }));
            }
            draw();
            return el("div", {}, el("p", { class: "pg-sub" }, "Tap a level to update how well you know a language. Tap the project count to see its files."), grid, form);
        }

        /* ===== Projects ===== */
        function projectsView() {
            const grid = el("div", { class: "pg-grid wide" });
            const chips = el("div", { class: "pg-chips" });
            const name = el("input", { type: "text", placeholder: "New project / file name", required: true, maxlength: 60 });
            const lang = select([["", "Language"], ...langNames().map(l => [l, l])], projFilter === "all" ? "" : projFilter);
            const open = pr => openNotepad(pr, langNames(), persist, draw);
            const form = el("form", { class: "pg-form", onsubmit: e => {
                e.preventDefault();
                if (!name.value.trim()) return;
                const pr = { id: uid(), name: name.value.trim(), lang: lang.value, text: "", updated: Date.now() };
                st.projects.unshift(pr); persist(); name.value = "";
                draw(); open(pr);
            } }, name, lang, el("button", { class: "primary-button", type: "submit" }, "+ New file"));

            function card(pr) {
                const act = () => open(pr);
                return el("article", { class: "pg-card proj-card", tabindex: "0", role: "button", "aria-label": `Open ${pr.name}`, onclick: act,
                    onkeydown: e => { if (e.key === "Enter" && e.target === e.currentTarget) act(); } },
                    el("button", { class: "pg-x", "aria-label": "Delete project", onclick: e => { e.stopPropagation(); st.projects = st.projects.filter(x => x !== pr); persist(); draw(); } }, "×"),
                    el("span", { class: "proj-file" }, `📄 ${pr.name}.txt`),
                    pr.lang ? el("span", { class: "proj-lang" }, pr.lang) : null,
                    el("p", { class: "proj-pv" }, pr.text ? pr.text.slice(0, 140) : "Empty — click to start writing"),
                    el("small", { class: "proj-meta" }, `Edited ${ago(pr.updated)} · ${(pr.text.trim().match(/\S+/g) || []).length} words`));
            }
            function draw() {
                const used = langNames().filter(l => st.projects.some(p => p.lang === l));
                if (projFilter !== "all" && !used.includes(projFilter) && !st.projects.some(p => p.lang === projFilter)) projFilter = "all";
                chips.replaceChildren(...["all", ...used].map(v => el("button", { class: "chip" + (projFilter === v ? " on" : ""), onclick: () => { projFilter = v; draw(); } }, v === "all" ? "All files" : v)));
                const shown = st.projects.filter(p => projFilter === "all" || p.lang === projFilter);
                grid.replaceChildren(...(shown.length ? shown.map(card) : [el("p", { class: "pg-empty" }, "No files yet — create one and a glass notepad opens ⌘")]));
            }
            draw();
            return el("div", {}, form, chips, grid);
        }

        /* ===== DSA ===== */
        function dsaView() {
            let filter = "all";
            const topics = () => [...DSA_TOPICS, ...st.dsa.custom];
            const fill = el("span", { class: "ac-fill" });
            const prog = el("p", { class: "goal-note" });
            const num = el("div", { class: "goal-num" });
            const grid = el("div", { class: "pg-grid dsa-grid" });
            const chips = el("div", { class: "pg-chips" });
            const input = el("input", { type: "text", placeholder: "Add your own topic", maxlength: 40 });
            const form = el("form", { class: "pg-form", onsubmit: e => {
                e.preventDefault();
                const n = input.value.trim();
                if (n && !topics().some(t => t.toLowerCase() === n.toLowerCase())) { st.dsa.custom.push(n); persist(); }
                input.value = ""; drawGrid();
            } }, input, el("button", { class: "primary-button", type: "submit" }, "+ Add topic"));

            function updateProgress() {
                const all = topics(), done = all.filter(t => st.dsa.done[t]).length, tough = all.filter(t => st.dsa.tough[t]).length;
                num.replaceChildren(el("b", {}, String(done)), ` / ${all.length} topics covered`);
                fill.style.width = `${all.length ? done / all.length * 100 : 0}%`;
                prog.textContent = tough ? `🔥 ${tough} topic${tough === 1 ? "" : "s"} you find tough — revisit them soon` : "Mark topics you find tough with 🔥 and they'll show up here.";
            }

            function row(t) {
                const r = el("div", { class: "dsa-row" + (st.dsa.done[t] ? " done" : "") });
                const main = el("button", { class: "dsa-main", type: "button", role: "checkbox", "aria-checked": String(!!st.dsa.done[t]), onclick: () => {
                    st.dsa.done[t] = !st.dsa.done[t];
                    r.classList.toggle("done", st.dsa.done[t]); main.setAttribute("aria-checked", String(st.dsa.done[t]));
                    persist(); updateProgress();
                    if (filter === "pending" || filter === "done") drawGrid();
                } }, el("span", { class: "tick" }, "✓"), el("span", { class: "dsa-name" }, t));
                const hot = el("button", { class: "hot" + (st.dsa.tough[t] ? " on" : ""), type: "button", title: "I find this tough", "aria-label": "Mark as tough", onclick: () => {
                    st.dsa.tough[t] = !st.dsa.tough[t];
                    hot.classList.toggle("on", st.dsa.tough[t]); persist(); updateProgress();
                    if (filter === "tough") drawGrid();
                } }, "🔥");
                r.append(main, hot, st.dsa.custom.includes(t) ? el("button", { class: "chip-x", "aria-label": "Remove topic", onclick: () => {
                    st.dsa.custom = st.dsa.custom.filter(x => x !== t); delete st.dsa.done[t]; delete st.dsa.tough[t]; persist(); drawGrid();
                } }, "×") : null);
                return r;
            }
            function drawGrid() {
                chips.replaceChildren(...[["all", "All"], ["pending", "To do"], ["done", "✓ Covered"], ["tough", "🔥 Tough"]].map(([v, l]) =>
                    el("button", { class: "chip" + (filter === v ? " on" : ""), onclick: () => { filter = v; drawGrid(); } }, l)));
                const shown = topics().filter(t => filter === "all" || (filter === "pending" ? !st.dsa.done[t] : filter === "done" ? st.dsa.done[t] : st.dsa.tough[t]));
                grid.replaceChildren(...(shown.length ? shown.map(row) : [el("p", { class: "pg-empty" }, "Nothing here yet 🧩")]));
                updateProgress();
            }
            drawGrid();
            return el("div", {}, el("div", { class: "pg-card goal-card dsa-prog" }, el("div", {}, el("p", { class: "eyebrow" }, "DSA ROADMAP"), num, prog),
                el("span", { class: "ac-track goal-track" }, fill)), chips, grid, form);
        }

        /* ===== Contests: ranks + contest log ===== */
        function contestsView() {
            const rankGrid = el("div", { class: "pg-grid rank-grid" }, Object.entries(RANKS).map(([key, cfg]) => {
                const d = st.ranks[key] ||= { handle: "", rating: "", max: "", rank: "" };
                const title = el("div", { class: "rank-title" });
                const link = el("a", { class: "sp-link", target: "_blank", rel: "noopener" }, "Open profile ↗");
                const paint = () => {
                    const r = parseInt(d.rating, 10);
                    const ok = Number.isFinite(r) && r > 0;
                    title.textContent = ok ? cfg.title(r) : "Unrated";
                    title.style.setProperty("--rc", ok ? cfg.color(r) : "#d6d0e4");
                    link.hidden = !d.handle.trim();
                    if (d.handle.trim()) link.href = cfg.url(encodeURIComponent(d.handle.trim()));
                };
                const field = (label, prop, ph, type = "text") => {
                    const i = el("input", { type, placeholder: ph, value: d[prop], "aria-label": `${cfg.label} ${label}`, maxlength: 40 });
                    i.addEventListener("input", () => { d[prop] = i.value; persist(); paint(); });
                    return el("label", { class: "rank-f" }, el("small", {}, label), i);
                };
                const card = el("article", { class: "pg-card rank-card" }, el("p", { class: "eyebrow" }, cfg.label.toUpperCase()), title,
                    el("div", { class: "rank-fields" }, field("HANDLE", "handle", "username"), field("RATING", "rating", "1500", "number"),
                        field("MAX RATING", "max", "1650", "number"), field("GLOBAL RANK", "rank", "e.g. 12,345")), link);
                paint();
                return card;
            }));

            const list = el("div", { class: "ct-list" });
            const summary = el("p", { class: "pg-sub" });
            const name = el("input", { type: "text", placeholder: "Contest name (e.g. Round 920)", required: true, maxlength: 60 });
            const platform = select(PLATFORMS.map(x => [x, x]), "Codeforces");
            const date = el("input", { type: "date", required: true });
            const rank = el("input", { type: "text", placeholder: "Rank", maxlength: 12 });
            const solved = el("input", { type: "text", placeholder: "Solved (3/6)", maxlength: 12 });
            const form = el("form", { class: "pg-form", onsubmit: e => {
                e.preventDefault();
                if (!name.value.trim() || !date.value) return;
                st.contests.push({ id: uid(), name: name.value.trim(), platform: platform.value, date: date.value, rank: rank.value.trim(), solved: solved.value.trim() });
                persist(); name.value = rank.value = solved.value = ""; draw();
            } }, name, platform, date, rank, solved, el("button", { class: "primary-button", type: "submit" }, "+ Add contest"));

            function draw() {
                const sorted = [...st.contests].sort((a, b) => b.date.localeCompare(a.date));
                const ranks = st.contests.map(c => parseInt(String(c.rank).replace(/,/g, ""), 10)).filter(n => n > 0);
                summary.textContent = `${st.contests.length} contest${st.contests.length === 1 ? "" : "s"}` + (ranks.length ? ` · best rank ${Math.min(...ranks).toLocaleString()}` : "");
                list.replaceChildren(...(sorted.length ? sorted.map(c => el("article", { class: "pg-card ct-row" },
                    el("span", { class: "pf" }, c.platform),
                    el("div", {}, el("h3", {}, c.name), el("small", {}, new Date(c.date + "T00:00").toLocaleDateString([], { dateStyle: "medium" }))),
                    el("span", { class: "ct-stat" }, el("small", {}, "RANK"), c.rank || "—"),
                    el("span", { class: "ct-stat" }, el("small", {}, "SOLVED"), c.solved || "—"),
                    el("button", { class: "pg-x static", "aria-label": "Delete contest", onclick: () => { st.contests = st.contests.filter(x => x !== c); persist(); draw(); } }, "×")))
                    : [el("p", { class: "pg-empty" }, "Log your first contest above 🏆")]));
            }
            draw();
            return el("div", {}, el("p", { class: "pg-sub" }, "Your ratings"), rankGrid, el("h3", { class: "sec-h" }, "Contest log"), form, summary, list);
        }

        /* ===== Questions ===== */
        function questionsView() {
            let filter = "all";
            const grid = el("div", { class: "pg-grid wide" });
            const chips = el("div", { class: "pg-chips" });
            const platform = select(PLATFORMS.map(x => [x, x]), "Codeforces");
            const no = el("input", { type: "text", placeholder: "Question no. (e.g. 1700A or 53)", required: true, maxlength: 20 });
            const title = el("input", { type: "text", placeholder: "Title (optional)", maxlength: 70 });
            const tag = select([["liked", "👍 Liked"], ["redo", "🔁 Do again"]], "liked");
            const form = el("form", { class: "pg-form", onsubmit: e => {
                e.preventDefault();
                if (!no.value.trim()) return;
                st.questions.unshift({ id: uid(), platform: platform.value, no: no.value.trim(), title: title.value.trim(), tag: tag.value, note: "" });
                persist(); no.value = title.value = ""; draw();
            } }, platform, no, title, tag, el("button", { class: "primary-button", type: "submit" }, "+ Save"));

            function card(q) {
                const url = problemUrl(q.platform, q.no);
                const tagBtn = el("button", { class: "pg-status", type: "button", title: "Click to switch", onclick: () => {
                    q.tag = q.tag === "liked" ? "redo" : "liked"; persist(); draw();
                } }, q.tag === "liked" ? "👍 Liked" : "🔁 Do again");
                const note = el("textarea", { rows: "2", maxlength: "300", placeholder: "Why this one? Trick, idea, mistake to avoid…", "aria-label": "Note" });
                note.value = q.note || "";
                note.addEventListener("input", () => { q.note = note.value; persist(); });
                return el("article", { class: `pg-card q-card ${q.tag === "redo" ? "s0" : "s2"}` },
                    el("button", { class: "pg-x", "aria-label": "Delete question", onclick: () => { st.questions = st.questions.filter(x => x !== q); persist(); draw(); } }, "×"),
                    el("span", { class: "pf" }, q.platform),
                    el("div", { class: "q-no" }, `#${q.no}`),
                    q.title ? el("p", {}, q.title) : null,
                    el("div", { class: "song-actions" }, tagBtn, url ? el("a", { class: "sp-link q-open", href: url, target: "_blank", rel: "noopener" }, "Open ↗") : null),
                    note);
            }
            function draw() {
                chips.replaceChildren(...[["all", "All"], ["liked", "👍 Liked"], ["redo", "🔁 Do again"]].map(([v, l]) =>
                    el("button", { class: "chip" + (filter === v ? " on" : ""), onclick: () => { filter = v; draw(); } }, l)));
                const shown = st.questions.filter(q => filter === "all" || q.tag === filter);
                grid.replaceChildren(...(shown.length ? shown.map(card) : [el("p", { class: "pg-empty" }, "Save questions you loved or want to try again ⭐")]));
            }
            draw();
            return el("div", {}, form, chips, grid);
        }

        const TABS = [["languages", "💻 Languages", languagesView], ["projects", "📁 Projects", projectsView], ["dsa", "🧩 DSA", dsaView],
            ["contests", "🏆 Contests", contestsView], ["questions", "⭐ Questions", questionsView]];
        function drawTab() {
            tabs.replaceChildren(...TABS.map(([v, l]) => el("button", { class: "chip lvl" + (tab === v ? " on" : ""), onclick: () => { tab = v; drawTab(); } }, l)));
            view.replaceChildren(TABS.find(t => t[0] === tab)[2]());
        }
        drawTab();
        return shell("⌘", "Coding", "Ideas into reality", tabs, view);
    }

    /* ---------- sports: floating story window + "sports I play" cards ---------- */
    const STORY_CATS = { moment: "🏟 Moment", legend: "⭐ Legend", dyk: "💡 Did you know" };
    const STORIES = [
        ["moment", "🏏", "The match nobody saw", "In 1983 India were 17 for 5 against Zimbabwe when Kapil Dev smashed 175 not out. The BBC was on strike that day, so no camera recorded it — one of the greatest innings ever exists only in memory."],
        ["moment", "🏆", "India, the 1983 underdogs", "India defended just 183 in the World Cup final at Lord's against a West Indies side that had won both previous tournaments. They bowled them out for 140 and Kapil Dev lifted the trophy."],
        ["moment", "🏏", "Six sixes, one over", "At the 2007 T20 World Cup in Durban, Yuvraj Singh hit Stuart Broad for six sixes in an over on his way to a 12-ball fifty — one of the most famous overs in cricket history."],
        ["moment", "🏏", "All ten in one innings", "In 1999 Anil Kumble took all 10 wickets against Pakistan in Delhi (10 for 74). Only one bowler had done it in a Test before him: England's Jim Laker, in 1956."],
        ["moment", "🏏", "A record in front of his hero", "At the 2023 World Cup Virat Kohli equalled Tendulkar's 49 ODI hundreds on his own birthday at Eden Gardens, then broke the record in the semi-final at Wankhede with Tendulkar watching."],
        ["moment", "🏏", "The Test that wouldn't end", "The 1939 'Timeless Test' in Durban was meant to last until there was a winner. After nine days of play it was drawn because England had to leave to catch their ship home."],
        ["moment", "⚽", "Barcelona 1999: two minutes of madness", "Manchester United were losing 1-0 to Bayern Munich in the Champions League final as the clock hit 90. Two injury-time goals, from Sheringham and Solskjær, won them the trophy."],
        ["moment", "⚽", "The Miracle of Istanbul", "Liverpool trailed AC Milan 3-0 at half-time of the 2005 Champions League final. Three goals in six minutes levelled it, and they won on penalties."],
        ["moment", "⚽", "Four minutes, two legends", "In the 1986 World Cup quarter-final against England, Maradona scored the 'Hand of God' goal and, four minutes later, a solo run many call the Goal of the Century."],
        ["moment", "⚽", "7–1 in Belo Horizonte", "In the 2014 World Cup semi-final Germany scored four goals in six minutes against Brazil. Miroslav Klose's goal that day made him the tournament's all-time top scorer with 16."],
        ["moment", "🎾", "The match that lasted 11 hours", "At Wimbledon 2010, John Isner beat Nicolas Mahut 70–68 in the fifth set. The match took 11 hours 5 minutes, played across three days."],
        ["moment", "🏃", "Breaking the four-minute barrier", "On 6 May 1954 Roger Bannister ran a mile in 3:59.4 in Oxford. Many thought it impossible — and John Landy broke his record just 46 days later."],
        ["moment", "🏃", "9.58", "Usain Bolt ran the 100 m in 9.58 seconds at the 2009 World Championships in Berlin. The world record still stands, and his top speed was over 44 km/h."],
        ["moment", "🤸", "The scoreboard that couldn't show a 10", "At the 1976 Olympics, 14-year-old Nadia Comăneci scored the first perfect 10 in Olympic gymnastics. The scoreboard wasn't built for it and flashed 1.00."],
        ["moment", "🏒", "Miracle on Ice", "At the 1980 Winter Olympics a team of young American amateurs beat the mighty Soviet Union 4–3 in ice hockey, then won gold two days later against Finland."],
        ["moment", "🏅", "Four golds in Berlin", "Jesse Owens won the 100 m, 200 m, long jump and 4×100 m relay at the 1936 Berlin Olympics, in a stadium built to showcase Nazi ideology."],
        ["moment", "🏅", "India's golden firsts", "Abhinav Bindra won the 10 m air rifle at Beijing 2008 — India's first individual Olympic gold. Neeraj Chopra later became India's first Olympic champion in track and field with javelin gold at Tokyo 2020."],
        ["moment", "🥊", "Rumble in the Jungle", "In 1974 in Zaire, 32-year-old Muhammad Ali knocked out the unbeaten George Foreman in the eighth round, using his 'rope-a-dope' tactic to let Foreman tire himself out."],
        ["moment", "🏀", "100 points", "On 2 March 1962, Wilt Chamberlain scored 100 points in a single NBA game. The next-highest total in league history is 81, by Kobe Bryant."],
        ["legend", "⭐", "Dhoni's three trophies", "MS Dhoni worked as a ticket collector at Kharagpur railway station before cricket took off. He became the only captain to win all three ICC white-ball trophies: the 2007 T20 World Cup, 2011 World Cup and 2013 Champions Trophy."],
        ["legend", "⭐", "Messi and the napkin", "As a boy Lionel Messi was diagnosed with a growth-hormone problem. Barcelona offered to pay for his treatment, and his first contract was famously scribbled on a paper napkin. He has since won eight Ballon d'Or awards and the 2022 World Cup."],
        ["legend", "⭐", "The youngest champion", "Pelé was just 17 when he scored twice in the 1958 World Cup final. He went on to win three World Cups, a record no other player has matched."],
        ["legend", "⭐", "Ronaldo from Madeira", "Cristiano Ronaldo left his home island of Madeira at 12 to join Sporting Lisbon's academy. He is now the men's all-time leading goalscorer in international football."],
        ["legend", "⭐", "Mary Kom", "Mary Kom from Manipur is a six-time world amateur boxing champion and won an Olympic bronze medal at London 2012."],
        ["legend", "⭐", "Serena's secret", "Serena Williams won the 2017 Australian Open while about eight weeks pregnant, taking her 23rd Grand Slam singles title."],
        ["legend", "⭐", "23 golds", "Michael Phelps has 23 Olympic gold medals and 28 medals in total — more than any other athlete in history."],
        ["legend", "⭐", "PV Sindhu", "In 2019 PV Sindhu became the first Indian to win the badminton World Championships, beating Nozomi Okuhara in the final in Basel. She also has Olympic medals from Rio 2016 and Tokyo 2020."],
        ["legend", "⭐", "Major Dhyan Chand", "Hockey wizard Major Dhyan Chand played in India's Olympic gold-medal teams of 1928, 1932 and 1936. India celebrates National Sports Day on 29 August, his birthday."],
        ["dyk", "💡", "Badminton's Indian roots", "The modern game grew out of 'Poona', played by British officers in India in the 1800s, before it reached England and took its name from Badminton House."],
        ["dyk", "💡", "A golf shot on the Moon", "Astronaut Alan Shepard hit golf balls on the Moon during the Apollo 14 mission in 1971, using a makeshift club head fixed to a sample tool."],
        ["dyk", "💡", "The World Cup trophy and a dog", "In 1966 the World Cup trophy was stolen in London before the tournament. A dog named Pickles found it wrapped in newspaper under a hedge."],
        ["dyk", "💡", "Why a marathon is 42.195 km", "The odd distance comes from the 1908 London Olympics, when the course ran from Windsor Castle to the royal box in the stadium. It became the official length in 1921."],
        ["dyk", "💡", "Basketball began with peach baskets", "In 1891 James Naismith invented basketball using two peach baskets nailed to a gym balcony — and a soccer ball."],
        ["dyk", "💡", "Cricket's Olympic comeback", "Cricket was played at the Olympics only once, in 1900, and it returns at the Los Angeles 2028 Games."],
        ["dyk", "💡", "India's hockey gold rush", "India won eight Olympic gold medals in field hockey between 1928 and 1980, and won bronze again at both Tokyo 2020 and Paris 2024."],
        ["dyk", "💡", "Sachin's debut at 16", "Sachin Tendulkar made his Test debut at 16 years and 205 days old in Karachi in 1989, facing Pakistan's fast bowlers."]
    ].map(([cat, icon, title, text]) => ({ cat, icon, title, text }));

    const SPORTS = [["Cricket", "🏏"], ["Football", "⚽"], ["Badminton", "🏸"], ["Basketball", "🏀"], ["Tennis", "🎾"], ["Table Tennis", "🏓"],
        ["Hockey", "🏑"], ["Volleyball", "🏐"], ["Kabaddi", "🤼"], ["Swimming", "🏊"], ["Running", "🏃"], ["Cycling", "🚴"],
        ["Boxing", "🥊"], ["Gym", "🏋️"], ["Chess", "♟️"], ["Yoga", "🧘"]];
    const SPORT_LEVELS = ["For fun", "Regular", "Competitive", "Pro"];

    let sportsCleanup = null;

    /* Floating, draggable, minimisable window that rotates through short sports stories */
    function storyWindow() {
        const saved = load("storyWin", {});
        const order = STORIES.map((_, i) => i).sort(() => Math.random() - 0.5);
        let i = 0, timer4 = null;

        const icon = el("div", { class: "sw-icon" });
        const badge = el("span", { class: "sw-badge" });
        const title = el("h4");
        const text = el("p");
        const count = el("span", { class: "sw-count" });
        const bar = el("span", { class: "sw-bar" });
        const body = el("div", { class: "sw-body" }, el("div", { class: "sw-meta" }, icon, badge), title, text);

        function restart() {
            clearInterval(timer4);
            bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = "";
            timer4 = setInterval(() => show(i + 1), 16000);
        }
        function show(n) {
            i = (n + order.length) % order.length;
            const s = STORIES[order[i]];
            body.classList.remove("in"); void body.offsetWidth; body.classList.add("in");
            icon.textContent = s.icon; badge.textContent = STORY_CATS[s.cat];
            title.textContent = s.title; text.textContent = s.text;
            count.textContent = `${i + 1} / ${order.length}`;
            restart();
        }

        const minBtn = el("button", { class: "bk-btn", type: "button", "aria-label": "Minimise stories", onclick: () => {
            win.classList.toggle("min");
            minBtn.textContent = win.classList.contains("min") ? "+" : "–";
            save("storyWin", { ...load("storyWin", {}), min: win.classList.contains("min") });
        } }, saved.min ? "+" : "–");
        const head = el("div", { class: "sw-head" }, el("span", { class: "sw-title" }, "✨ Sports stories"), minBtn);
        const win = el("aside", { class: "story-win" + (saved.min ? " min" : ""), "aria-label": "Sports stories" }, head, body,
            el("div", { class: "sw-foot" },
                el("button", { class: "mini", type: "button", "aria-label": "Previous story", onclick: () => show(i - 1) }, "‹"), count,
                el("button", { class: "mini", type: "button", "aria-label": "Next story", onclick: () => show(i + 1) }, "›")),
            el("div", { class: "sw-track" }, bar));

        if (saved.x != null) { win.style.left = `${saved.x}px`; win.style.top = `${saved.y}px`; win.style.bottom = "auto"; }

        // Drag by the title bar
        head.addEventListener("pointerdown", e => {
            if (e.target.closest("button")) return;
            const r = win.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
            head.setPointerCapture(e.pointerId);
            win.classList.add("drag");
            const move = ev => {
                const x = Math.max(8, Math.min(window.innerWidth - r.width - 8, ev.clientX - dx));
                const y = Math.max(8, Math.min(window.innerHeight - win.offsetHeight - 8, ev.clientY - dy));
                win.style.left = `${x}px`; win.style.top = `${y}px`; win.style.bottom = "auto";
            };
            const up = () => {
                head.removeEventListener("pointermove", move); head.removeEventListener("pointerup", up);
                win.classList.remove("drag");
                const b = win.getBoundingClientRect();
                save("storyWin", { ...load("storyWin", {}), x: Math.round(b.left), y: Math.round(b.top) });
            };
            head.addEventListener("pointermove", move); head.addEventListener("pointerup", up);
        });

        document.body.append(win);
        show(0);
        return () => { clearInterval(timer4); win.remove(); };
    }

    function sportsPage() {
        let cards = load("sports", []);
        const icons = Object.fromEntries(SPORTS);
        cards.forEach(c => {
            if (!c.name) c.name = c.title || "Sport";
            c.emoji ||= icons[c.name] || "🏅";
            c.lvl ??= 0; c.week ??= 2;
            c.role ??= c.extra || ""; c.team ??= ""; c.hero ??= ""; c.note ??= "";
        });
        const persist = () => save("sports", cards);
        const chips = el("div", { class: "pg-chips" });
        const grid = el("div", { class: "pg-grid wide pc-grid" });
        const summary = el("div", { class: "goal-stats pc-summary" });

        function updateSummary() {
            const stat = (label, n) => el("span", { class: "goal-stat" }, el("b", {}, String(n)), ` ${label}`);
            summary.replaceChildren(stat(cards.length === 1 ? "sport you play" : "sports you play", cards.length),
                stat("sessions a week", cards.reduce((n, c) => n + c.week, 0)),
                stat("competitive or pro", cards.filter(c => c.lvl >= 2).length));
        }
        function add(name, emoji) {
            if (!name || cards.some(c => c.name.toLowerCase() === name.toLowerCase())) return;
            cards.unshift({ id: uid(), name, emoji: emoji || icons[name] || "🏅", lvl: 0, week: 2, role: "", team: "", hero: "", note: "" });
            persist(); draw();
        }

        function card(c) {
            const art = el("div", { class: `pc-art l${c.lvl}` }, el("span", { class: "pc-emoji" }, c.emoji));
            const lvl = el("button", { class: "pg-status", type: "button", title: "Click to change your level", onclick: () => {
                c.lvl = (c.lvl + 1) % SPORT_LEVELS.length;
                lvl.textContent = SPORT_LEVELS[c.lvl]; art.className = `pc-art l${c.lvl}`;
                persist(); updateSummary();
            } }, SPORT_LEVELS[c.lvl]);
            const week = el("b", {}, String(c.week));
            const step = d => () => { c.week = Math.max(0, Math.min(14, c.week + d)); week.textContent = c.week; persist(); updateSummary(); };
            const field = (label, prop, ph) => {
                const input = el("input", { type: "text", placeholder: ph, maxlength: 40, "aria-label": `${c.name} ${label}` });
                input.value = c[prop];
                input.addEventListener("input", () => { c[prop] = input.value; persist(); });
                return el("label", { class: "pc-f" }, el("small", {}, label), input);
            };
            const note = el("textarea", { rows: "2", maxlength: "300", placeholder: "Your best moment or goal…", "aria-label": `${c.name} best moment` });
            note.value = c.note;
            note.addEventListener("input", () => { c.note = note.value; persist(); });

            return el("article", { class: "pg-card pcard" },
                el("button", { class: "pg-x", "aria-label": `Remove ${c.name}`, onclick: () => { cards = cards.filter(x => x !== c); persist(); draw(); } }, "×"),
                art, el("div", { class: "pc-title" }, el("h3", {}, c.name), lvl),
                el("div", { class: "pc-week" }, el("small", {}, "SESSIONS / WEEK"),
                    el("div", { class: "pc-step" }, el("button", { type: "button", "aria-label": "Fewer sessions", onclick: step(-1) }, "−"), week,
                        el("button", { type: "button", "aria-label": "More sessions", onclick: step(1) }, "+"))),
                el("div", { class: "pc-fields" }, field("POSITION / ROLE", "role", "e.g. Opening batter"), field("TEAM / CLUB", "team", "Where you play"),
                    field("FAVOURITE PLAYER", "hero", "Your hero")),
                note);
        }

        function draw() {
            chips.replaceChildren(...SPORTS.map(([n, e]) => {
                const has = cards.some(c => c.name === n);
                return el("button", { class: "chip" + (has ? " on" : ""), disabled: has ? "" : null, onclick: () => add(n, e) }, `${e} ${n}${has ? " ✓" : ""}`);
            }));
            grid.replaceChildren(...(cards.length ? cards.map(card) : [el("p", { class: "pg-empty" }, "Tap the sports you play above — each becomes your player card ⚽")]));
            updateSummary();
        }

        const custom = el("input", { type: "text", placeholder: "Another sport? (e.g. Skating)", maxlength: 30 });
        const form = el("form", { class: "pg-form", onsubmit: e => { e.preventDefault(); add(custom.value.trim()); custom.value = ""; } },
            custom, el("button", { class: "primary-button", type: "submit" }, "+ Add sport"));

        draw();
        if (sportsCleanup) sportsCleanup();
        sportsCleanup = storyWindow();
        return shell("⚽", "Sports", "Play, follow and remember", el("p", { class: "pg-sub" }, "What sports do you play? Tap to add your player card."), chips, form, summary, grid);
    }

    /* ---------- themes, account, settings ---------- */
    const THEME_COLORS = { light: "#f6f1ff", purple: "#100d1b", dark: "#07070b" };
    function setTheme(t, persistIt = true) {
        if (!THEME_COLORS[t]) t = "purple";
        document.documentElement.dataset.theme = t;
        const meta = $('meta[name="theme-color"]');
        if (meta) meta.content = THEME_COLORS[t];
        if (persistIt) save("theme", t);
    }
    setTheme(load("theme", "purple"), false);

    const SUPPORT_EMAIL = "anugrahsharma72@gmail.com";

    /* ===== Cloud: Supabase client + syncing your saved data to your account ===== */
    const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
    let session = null, pulledFor = null, authRefresh = null;
    const currentUser = () => (session && session.user) || null;
    const isSignedIn = () => !!currentUser();
    const displayName = () => (currentUser() && currentUser().user_metadata && currentUser().user_metadata.name) || load("name", "") || "";

    const LOCAL_ONLY = new Set(["theme", "cursor", "storyWin", "account", "signedIn", "__ts"]);   // stay on this device
    const RAW_KEYS = { downutQuotes: "json", downutDailyEntry: "text" };                         // home-page items saved by script.js
    const tsMap = () => { try { return JSON.parse(localStorage.getItem("downut:__ts")) || {}; } catch { return {}; } };
    const setTs = (key, ms) => { const m = tsMap(); m[key] = ms; localStorage.setItem("downut:__ts", JSON.stringify(m)); };
    const syncable = n => !LOCAL_ONLY.has(n) && !n.startsWith("backup:") && !n.startsWith("sb-");

    function readLocal(key) {
        if (key.startsWith("raw:")) {
            const raw = localStorage.getItem(key.slice(4));
            if (raw === null) return null;
            if (RAW_KEYS[key.slice(4)] === "text") return raw;
            try { return JSON.parse(raw); } catch { return null; }
        }
        return load(key, null);
    }
    function writeLocal(key, value) {
        if (key.startsWith("raw:")) {
            const k = key.slice(4);
            if (value === null) localStorage.removeItem(k);
            else localStorage.setItem(k, RAW_KEYS[k] === "text" ? value : JSON.stringify(value));
        } else localStorage.setItem("downut:" + key, JSON.stringify(value));
    }
    function localKeys() {
        const out = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k.startsWith("downut:")) { if (syncable(k.slice(7))) out.push(k.slice(7)); }
            else if (RAW_KEYS[k]) out.push("raw:" + k);
        }
        return out;
    }

    const cloud = {
        pending: new Set(), timer: null, status: "",
        setStatus(s) {
            this.status = s;
            document.querySelectorAll(".sync-status").forEach(n => { n.textContent = s; });
        },
        queue(key) {
            if (LOCAL_ONLY.has(key) || key.startsWith("backup:")) return;
            setTs(key, Date.now());
            if (!isSignedIn()) return;
            this.pending.add(key);
            this.setStatus("☁ Saving…");
            clearTimeout(this.timer);
            this.timer = setTimeout(() => this.flush(), 900);
        },
        async flush() {
            clearTimeout(this.timer);
            const user = currentUser();
            if (!sb || !user || !this.pending.size) return;
            const keys = [...this.pending];
            this.pending.clear();
            const ts = tsMap(), rows = [], gone = [];
            keys.forEach(k => {
                const v = readLocal(k);
                if (v === null || v === undefined) gone.push(k);
                else rows.push({ user_id: user.id, key: k, value: v, updated_at: new Date(ts[k] || Date.now()).toISOString() });
            });
            try {
                if (rows.length) { const { error } = await sb.from("user_data").upsert(rows, { onConflict: "user_id,key" }); if (error) throw error; }
                if (gone.length) { const { error } = await sb.from("user_data").delete().in("key", gone); if (error) throw error; }
                this.setStatus("☁ All changes saved");
            } catch (e) {
                keys.forEach(k => this.pending.add(k));
                this.setStatus("⚠ Couldn't sync — will retry on your next change");
                console.warn("[downut] sync failed:", (e && e.message) || e);
            }
        },
        // Merge this account's saved data with what's on this device (newest change wins).
        async pull() {
            const user = currentUser();
            if (!sb || !user) return;
            this.setStatus("☁ Syncing…");
            const { data, error } = await sb.from("user_data").select("key,value,updated_at");
            if (error) { this.setStatus("⚠ Couldn't reach your account data"); console.warn("[downut] pull failed:", error.message); return; }
            const ts = tsMap(), inCloud = new Set(), push = [];
            let changed = false, rawChanged = false;
            for (const row of data) {
                inCloud.add(row.key);
                const cloudTs = Date.parse(row.updated_at) || 0, localTs = ts[row.key] || 0;
                if (cloudTs > localTs) {
                    const prev = readLocal(row.key);
                    if (prev !== null && JSON.stringify(prev) !== JSON.stringify(row.value) && !row.key.startsWith("raw:"))
                        localStorage.setItem("downut:backup:" + row.key, JSON.stringify(prev));   // keep a safety copy of anything replaced
                    writeLocal(row.key, row.value);
                    ts[row.key] = cloudTs;
                    changed = true; rawChanged = rawChanged || row.key.startsWith("raw:");
                } else if (localTs > cloudTs) push.push(row.key);
            }
            localKeys().forEach(k => { if (!inCloud.has(k)) push.push(k); });   // first sign-in: upload what's already here
            localStorage.setItem("downut:__ts", JSON.stringify(ts));
            push.forEach(k => this.pending.add(k));
            await this.flush();
            if (!push.length) this.setStatus("☁ All changes saved");
            if (changed) {
                applyName();
                if (rawChanged && !sessionStorage.getItem("downut:reloaded")) { sessionStorage.setItem("downut:reloaded", "1"); location.reload(); return; }
                route();
            }
        }
    };
    window.downutSyncRaw = k => cloud.queue("raw:" + k);   // script.js tells us when home-page items change
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") cloud.flush(); });

    if (sb) {
        localStorage.removeItem("downut:account"); localStorage.removeItem("downut:signedIn");   // old on-device demo login
        sb.auth.onAuthStateChange((event, s) => {
            session = s;
            if (event === "PASSWORD_RECOVERY") { setTimeout(() => { location.hash = "#reset"; }, 0); return; }
            // Never call the server straight from this callback; hand off to the next tick.
            setTimeout(async () => {
                const user = currentUser();
                if (user && pulledFor !== user.id) {
                    pulledFor = user.id;
                    if (user.user_metadata && user.user_metadata.name && !load("name", "")) { save("name", user.user_metadata.name); applyName(); }
                    await cloud.pull();
                } else if (!user) pulledFor = null;
                if (authRefresh) authRefresh();
            }, 0);
        });
    }

    const friendly = e => {
        const m = (e && e.message) || "";
        if (/invalid login/i.test(m)) return "That email or password isn't right.";
        if (/not confirmed/i.test(m)) return "Please confirm your email first — check your inbox (and spam folder).";
        if (/rate limit|too many|security purposes/i.test(m)) return "Too many tries — please wait a minute and try again.";
        if (/fetch|network/i.test(m)) return "Couldn't reach the server — check your connection and try again.";
        return m || "Something went wrong. Please try again.";
    };
    const unavailable = () => el("div", { class: "pg-card st-card" }, el("h3", {}, "Accounts are unavailable right now"),
        el("p", {}, "The account service couldn't load. Check your connection and refresh the page — everything else still works."));

    async function logOut() {
        if (!confirm("Log out? Your data is saved to your account, and this device's copy will be cleared.")) return;
        await cloud.flush();
        await sb.auth.signOut();
        localKeys().forEach(k => { if (k.startsWith("raw:")) localStorage.removeItem(k.slice(4)); else localStorage.removeItem("downut:" + k); });
        localStorage.removeItem("downut:__ts");
        sessionStorage.removeItem("downut:reloaded");
        location.hash = "#home";
        location.reload();
    }

    function loginPage() {
        if (!sb) return shell("☺", "Log in", "Your personal space", unavailable());
        let mode = "login";
        let pending = null;   // email + password from a sign-up that is waiting for the email link to be pressed
        const box = el("div", { class: "pg-card st-card" });
        authRefresh = () => { if (isSignedIn()) draw(); };

        // The confirmation link may be opened on another device (e.g. your phone). This logs in here once it has been.
        function drawPending() {
            const status = el("p", { class: "form-msg" });
            async function tryLogin(silent) {
                if (!pending) return;
                const { error } = await sb.auth.signInWithPassword({ email: pending.email, password: pending.password });
                if (error) {
                    if (!silent) status.textContent = /not confirmed/i.test(error.message) ? "Not confirmed yet — press the link in your email first, then try again." : friendly(error);
                    return;
                }
                pending = null;
                status.className = "form-msg ok"; status.textContent = "Welcome to downut ♡";
                setTimeout(() => { location.hash = "#home"; }, 600);
            }
            const onFocus = () => {
                if (!document.body.contains(box)) { window.removeEventListener("focus", onFocus); return; }
                if (pending) tryLogin(true);   // coming back to this tab after confirming elsewhere
            };
            window.addEventListener("focus", onFocus);
            box.replaceChildren(
                el("h3", {}, "Check your email ✉️"),
                el("p", {}, `We've sent a confirmation link to ${pending.email}. You can open it on any device, your phone is fine.`),
                el("p", {}, "Once you've pressed the link, come back to this page and press the button below."),
                el("div", { class: "st-actions" }, el("button", { class: "primary-button", type: "button", onclick: () => tryLogin(false) }, "I've confirmed — log me in")),
                status,
                el("button", { class: "link-btn", type: "button", onclick: () => { pending = null; mode = "signup"; draw(); } }, "Use a different email"));
        }

        function draw() {
            if (isSignedIn()) {
                box.replaceChildren(el("h3", {}, `You're signed in as ${displayName() || currentUser().email} ♡`),
                    el("div", { class: "st-actions" }, el("a", { class: "primary-button", href: "#home" }, "Go to your universe"), el("a", { class: "secondary-button", href: "#settings" }, "Settings")));
                return;
            }
            const msg = el("p", { class: "form-msg" });
            const field = (label, type, ph, ac) => { const input = el("input", { type, placeholder: ph, required: true, autocomplete: ac, maxlength: 100 }); return { input, node: el("label", {}, el("small", {}, label), input) }; };
            const name = field("YOUR NAME", "text", "What should we call you?", "name");
            const email = field("EMAIL", "email", "you@example.com", "email");
            const pw = field("PASSWORD", "password", mode === "signup" ? "At least 8 characters" : "Your password", mode === "signup" ? "new-password" : "current-password");
            const pw2 = field("CONFIRM PASSWORD", "password", "Type it again", "new-password");
            const submit = el("button", { class: "primary-button", type: "submit" }, mode === "signup" ? "Create account" : "Log in");

            const form = el("form", { class: "st-form", onsubmit: async e => {
                e.preventDefault();
                msg.className = "form-msg"; msg.textContent = "";
                const addr = email.input.value.trim().toLowerCase();
                submit.disabled = true;
                try {
                    if (mode === "signup") {
                        if (pw.input.value.length < 8) { msg.textContent = "Please use at least 8 characters for your password."; return; }
                        if (pw.input.value !== pw2.input.value) { msg.textContent = "The two passwords don't match."; return; }
                        const { data, error } = await sb.auth.signUp({ email: addr, password: pw.input.value, options: { data: { name: name.input.value.trim() }, emailRedirectTo: SITE_URL } });
                        if (error) throw error;
                        if (data.session) { msg.classList.add("ok"); msg.textContent = "Welcome to downut ♡"; setTimeout(() => { location.hash = "#home"; }, 600); }
                        else { pending = { email: addr, password: pw.input.value }; drawPending(); }
                    } else {
                        const { error } = await sb.auth.signInWithPassword({ email: addr, password: pw.input.value });
                        if (error) throw error;
                        msg.classList.add("ok"); msg.textContent = "Welcome back ♡";
                        setTimeout(() => { location.hash = "#home"; }, 600);
                    }
                } catch (err) { msg.textContent = friendly(err); }
                finally { submit.disabled = false; }
            } }, mode === "signup" ? name.node : null, email.node, pw.node, mode === "signup" ? pw2.node : null, submit, msg);

            const forgot = mode === "login" ? el("button", { class: "link-btn", type: "button", onclick: async () => {
                msg.className = "form-msg";
                const addr = email.input.value.trim().toLowerCase();
                if (!addr) { msg.textContent = "Type your email above first, then press this again."; return; }
                const { error } = await sb.auth.resetPasswordForEmail(addr, { redirectTo: `${SITE_URL}` });
                if (error) { msg.textContent = friendly(error); return; }
                msg.classList.add("ok"); msg.textContent = `If ${addr} has an account, a reset link is on its way.`;
            } }, "Forgot your password?") : null;

            box.replaceChildren(
                el("div", { class: "pg-chips" }, [["login", "Log in"], ["signup", "Sign up"]].map(([v, l]) =>
                    el("button", { class: "chip lvl" + (mode === v ? " on" : ""), type: "button", onclick: () => { mode = v; draw(); } }, l))),
                form, forgot,
                el("p", { class: "st-note" }, "Your account keeps your movies, notes, goals and everything else safe, and brings them to any device you log in on."));
        }
        draw();
        return shell("☺", "Log in", "Your personal space", box);
    }

    // The page the "reset your password" email opens
    function resetPage() {
        if (!sb) return shell("🔑", "New password", "Almost done", unavailable());
        const msg = el("p", { class: "form-msg" });
        const f = label => { const input = el("input", { type: "password", required: true, autocomplete: "new-password", maxlength: 100 }); return { input, node: el("label", {}, el("small", {}, label), input) }; };
        const a = f("NEW PASSWORD"), b = f("CONFIRM NEW PASSWORD");
        const form = el("form", { class: "st-form", onsubmit: async e => {
            e.preventDefault();
            msg.className = "form-msg";
            if (!isSignedIn()) { msg.textContent = "This reset link has expired. Request a new one from the Log in page."; return; }
            if (a.input.value.length < 8) { msg.textContent = "Please use at least 8 characters."; return; }
            if (a.input.value !== b.input.value) { msg.textContent = "The two passwords don't match."; return; }
            const { error } = await sb.auth.updateUser({ password: a.input.value });
            if (error) { msg.textContent = friendly(error); return; }
            msg.classList.add("ok"); msg.textContent = "Password updated ✓";
            setTimeout(() => { location.hash = "#home"; }, 800);
        } }, a.node, b.node, el("button", { class: "primary-button", type: "submit" }, "Save new password"), msg);
        return shell("🔑", "New password", "Almost done", el("div", { class: "pg-card st-card" }, form));
    }

    function settingsPage() {
        const root = el("div", { class: "st-wrap" });
        const url = location.href.split("#")[0];
        const inviteText = "Come explore downut — your little universe ✧";

        const section = (title, sub, ...kids) => el("section", { class: "pg-card st-card" }, el("p", { class: "eyebrow" }, sub), el("h3", {}, title), ...kids);

        function appearance() {
            const cur = document.documentElement.dataset.theme || "purple";
            return section("Theme", "APPEARANCE", el("p", {}, "Pick the look that feels most like you. It changes the whole site instantly."),
                el("div", { class: "theme-grid" }, [["light", "Light", "Soft and airy"], ["purple", "Purple", "The classic downut look"], ["dark", "Dark", "Easy on the eyes"]].map(([id, name, desc]) =>
                    el("button", { class: "theme-opt" + (cur === id ? " on" : ""), type: "button", "aria-pressed": String(cur === id), onclick: () => { setTheme(id); draw(); } },
                        el("span", { class: `th-prev th-${id}` }, el("i"), el("i"), el("i")), el("b", {}, name), el("small", {}, desc)))),
                cursorSwitch());
        }

        function cursorSwitch() {
            if (!window.downutCursor) return null;     // touch screens / reduced motion: nothing to switch
            const sw = el("button", { class: "switch", type: "button", role: "switch", "aria-label": "Liquid cursor", "aria-checked": String(window.downutCursor.on), onclick: () => {
                const on = !window.downutCursor.on;
                if (on) window.downutCursor.enable(); else window.downutCursor.disable();
                sw.setAttribute("aria-checked", String(on));
                save("cursor", on ? "on" : "off");
            } });
            return el("div", { class: "st-toggle" }, el("div", {}, el("b", {}, "Liquid cursor"), el("small", {}, "A gooey follower around your pointer. Turn it off for the normal arrow.")), sw);
        }

        function account() {
            if (!sb) return section("Account", "ACCOUNT", el("p", {}, "The account service couldn't load. Refresh the page to try again."));
            if (isSignedIn()) {
                const u = currentUser(), nm = displayName() || u.email;
                return section("Account", "ACCOUNT",
                    el("div", { class: "acct-row" }, el("span", { class: "acct-avatar" }, (nm[0] || "?").toUpperCase()),
                        el("div", { class: "acct-info" }, el("b", {}, nm), el("small", {}, u.email))),
                    el("p", { class: "sync-status" }, cloud.status || "☁ Your data is saved to your account"),
                    el("div", { class: "st-actions" },
                        el("a", { class: "secondary-button", href: "#profile" }, "Edit profile"),
                        el("button", { class: "secondary-button", type: "button", onclick: logOut }, "Log out")));
            }
            return section("Account", "ACCOUNT", el("p", {}, "Log in to keep your data safe and use it on any device."),
                el("div", { class: "st-actions" }, el("a", { class: "primary-button", href: "#login" }, "Log in / Sign up")));
        }

        function password() {
            if (!sb || !isSignedIn()) return section("Change password", "SECURITY", el("p", {}, "Log in first, then you can change your password here."),
                el("div", { class: "st-actions" }, el("a", { class: "secondary-button", href: "#login" }, "Log in")));
            const msg = el("p", { class: "form-msg" });
            const f = (label, ac) => { const input = el("input", { type: "password", required: true, autocomplete: ac, maxlength: 100 }); return { input, node: el("label", {}, el("small", {}, label), input) }; };
            const cur = f("CURRENT PASSWORD", "current-password"), nw = f("NEW PASSWORD", "new-password"), again = f("CONFIRM NEW PASSWORD", "new-password");
            const btn = el("button", { class: "primary-button", type: "submit" }, "Change password");
            const form = el("form", { class: "st-form", onsubmit: async e => {
                e.preventDefault();
                msg.className = "form-msg"; msg.textContent = "";
                btn.disabled = true;
                try {
                    if (nw.input.value.length < 8) { msg.textContent = "Use at least 8 characters for the new password."; return; }
                    if (nw.input.value !== again.input.value) { msg.textContent = "The new passwords don't match."; return; }
                    const check = await sb.auth.signInWithPassword({ email: currentUser().email, password: cur.input.value });   // confirm it's really you
                    if (check.error) { msg.textContent = "Your current password isn't right."; return; }
                    const { error } = await sb.auth.updateUser({ password: nw.input.value });
                    if (error) throw error;
                    msg.classList.add("ok"); msg.textContent = "Password changed ✓";
                    cur.input.value = nw.input.value = again.input.value = "";
                } catch (err) { msg.textContent = friendly(err); }
                finally { btn.disabled = false; }
            } }, cur.node, nw.node, again.node, btn, msg);
            return section("Change password", "SECURITY", form);
        }

        function invite() {
            const copyBtn = el("button", { class: "secondary-button", type: "button", onclick: async () => {
                try { await navigator.clipboard.writeText(url); }
                catch { const t = el("textarea", { style: "position:fixed;opacity:0" }); t.value = url; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
                copyBtn.textContent = "Copied ✓"; setTimeout(() => { copyBtn.textContent = "⧉ Copy link"; }, 1600);
            } }, "⧉ Copy link");
            const local = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname) || location.protocol === "file:";
            return section("Invite your friends", "SHARE THE LOVE", el("p", {}, "Know someone who'd love their own little universe? Invite your friends to downut ♡"),
                el("div", { class: "invite-link" }, el("code", {}, url), copyBtn),
                el("div", { class: "st-actions" },
                    navigator.share ? el("button", { class: "primary-button", type: "button", onclick: () => navigator.share({ title: "downut", text: inviteText, url }).catch(() => {}) }, "Share…") : null,
                    el("a", { class: "secondary-button", target: "_blank", rel: "noopener", href: `https://wa.me/?text=${encodeURIComponent(`${inviteText} ${url}`)}` }, "WhatsApp"),
                    el("a", { class: "secondary-button", href: `mailto:?subject=${encodeURIComponent("Come join me on downut")}&body=${encodeURIComponent(`${inviteText}\n\n${url}`)}` }, "Email")),
                local ? el("p", { class: "st-note" }, "This address only works on your own computer. Once downut is published online, this invite will carry the real link.") : null);
        }

        function support() {
            const type = el("select", {}, ["Question", "Suggestion", "Idea", "Something's not working"].map(t => el("option", { value: t }, t)));
            const text = el("textarea", { placeholder: "Tell us what's on your mind…", maxlength: 2000 });
            const msg = el("p", { class: "form-msg" });
            const form = el("form", { class: "st-form", onsubmit: e => {
                e.preventDefault();
                msg.className = "form-msg";
                if (!text.value.trim()) { msg.textContent = "Write a few words first ♡"; return; }
                const who = load("name", "");
                const body = `${text.value.trim()}\n\n—\n${who ? `From: ${who}\n` : ""}Sent from downut`;
                location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`[downut] ${type.value}`)}&body=${encodeURIComponent(body)}`;
                msg.classList.add("ok"); msg.textContent = "Opening your email app…";
            } }, el("label", {}, el("small", {}, "WHAT'S IT ABOUT?"), type), el("label", {}, el("small", {}, "YOUR MESSAGE"), text),
                el("button", { class: "primary-button", type: "submit" }, "Send email"), msg);
            return section("Customer support", "WE'RE LISTENING",
                el("p", {}, "Questions, problems or ideas? Write to us at ", el("a", { class: "mail-addr", href: `mailto:${SUPPORT_EMAIL}` }, SUPPORT_EMAIL), "."),
                form, el("p", { class: "st-note" }, "We would love your suggestions and ideas ♡ — downut grows with what you tell us, and every message is read."));
        }

        function draw() { root.replaceChildren(appearance(), account(), password(), invite(), support()); }
        authRefresh = draw;
        draw();
        return shell("⚙", "Settings", "Make it yours", root);
    }

    /* ---------- countdown ---------- */
    function countdownPage() {
        let events = load("countdown", []);
        let refs = [];
        const grid = el("div", { class: "pg-grid cd-grid" });

        function update() {
            refs.forEach(({ e, nums, note }) => {
                const ms = new Date(e.at) - Date.now();
                const a = Math.abs(ms);
                [Math.floor(a / 864e5), Math.floor(a % 864e5 / 36e5), Math.floor(a % 36e5 / 6e4), Math.floor(a % 6e4 / 1e3)]
                    .forEach((v, i) => nums[i].textContent = String(v).padStart(2, "0"));
                note.textContent = ms >= 0 ? "until it happens ✧" : "since it happened";
            });
        }

        function draw() {
            events.sort((a, b) => new Date(a.at) - new Date(b.at));
            refs = events.map(e => {
                const nums = ["days", "hrs", "min", "sec"].map(() => el("b", {}, "00"));
                const note = el("p", { class: "cd-note" });
                grid.append(el("article", { class: "pg-card cd-card" },
                    el("button", { class: "pg-x", "aria-label": "Delete", onclick: () => { events = events.filter(x => x !== e); save("countdown", events); redraw(); } }, "×"),
                    el("h3", {}, e.name),
                    el("p", {}, new Date(e.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })),
                    el("div", { class: "cd-units" }, ["days", "hrs", "min", "sec"].map((u, i) => el("div", { class: "cd-unit" }, nums[i], el("small", {}, u)))),
                    note));
                return { e, nums, note };
            });
            if (!events.length) grid.append(el("p", { class: "pg-empty" }, "Something exciting is coming — add a date to count down to ⌛"));
            update();
        }
        const redraw = () => { grid.replaceChildren(); draw(); };

        const name = el("input", { type: "text", placeholder: "What are you waiting for?", required: true, maxlength: 60 });
        const when = el("input", { type: "datetime-local", required: true });
        const form = el("form", { class: "pg-form", onsubmit: ev => {
            ev.preventDefault();
            if (!name.value.trim() || !when.value) return;
            events.push({ id: uid(), name: name.value.trim(), at: new Date(when.value).toISOString() });
            save("countdown", events);
            name.value = when.value = "";
            redraw();
        } }, name, when, el("button", { class: "primary-button", type: "submit" }, "+ Add"));

        draw();
        timer = setInterval(update, 1000);
        return shell("⌛", "Countdown", "Make every day count", form, grid);
    }

    /* ---------- flashcards ---------- */
    function flashcardsPage() {
        let cards = load("flashcards", []);
        let i = 0;
        const stage = el("div", { class: "fc-stage" });
        const list = el("div", { class: "pg-chips fc-list" });

        function study() {
            if (!cards.length) { stage.replaceChildren(el("p", { class: "pg-empty" }, "Add your first flashcard below ▧")); return; }
            i = Math.max(0, Math.min(i, cards.length - 1));
            const c = cards[i];
            const face = el("button", { class: "fc", "aria-label": "Flip card", onclick: () => face.classList.toggle("flip") },
                el("span", { class: "fc-inner" },
                    el("span", { class: "fc-side front" }, el("small", {}, "QUESTION"), c.q),
                    el("span", { class: "fc-side back" }, el("small", {}, "ANSWER"), c.a)));
            const go = d => () => { i = (i + d + cards.length) % cards.length; study(); };
            stage.replaceChildren(face,
                el("div", { class: "fc-controls" },
                    el("button", { class: "secondary-button", onclick: go(-1) }, "← Prev"),
                    el("span", { class: "fc-count" }, `${i + 1} / ${cards.length}`),
                    el("button", { class: "secondary-button", onclick: () => { cards.sort(() => Math.random() - 0.5); i = 0; study(); } }, "⤮ Shuffle"),
                    el("button", { class: "secondary-button", onclick: go(1) }, "Next →")));
        }

        function drawList() {
            list.replaceChildren(...cards.map(c => el("span", { class: "chip" }, c.q.slice(0, 28),
                el("button", { class: "chip-x", "aria-label": "Delete card", onclick: () => { cards = cards.filter(x => x !== c); save("flashcards", cards); study(); drawList(); } }, "×"))));
        }

        const q = el("input", { type: "text", placeholder: "Question or term", required: true, maxlength: 140 });
        const a = el("input", { type: "text", placeholder: "Answer", required: true, maxlength: 240 });
        const form = el("form", { class: "pg-form", onsubmit: e => {
            e.preventDefault();
            if (!q.value.trim() || !a.value.trim()) return;
            cards.push({ id: uid(), q: q.value.trim(), a: a.value.trim() });
            save("flashcards", cards);
            q.value = a.value = "";
            i = cards.length - 1;
            study(); drawList();
        } }, q, a, el("button", { class: "primary-button", type: "submit" }, "+ Add card"));

        study(); drawList();
        return shell("▧", "Flashcards", "Learn a little every day", stage, form, list);
    }

    /* ---------- profile ---------- */
    function applyName() {
        const name = load("name", "");
        if (!name) return;
        const hi = $("#userName");
        const dot = $(".profile-circle");
        if (hi) hi.textContent = name;
        if (dot) dot.textContent = name[0].toUpperCase();
    }

    function profilePage() {
        /* ---------- your card: interactive 3D personal card + PNG export ---------- */
    const CARD_THEMES = [
        ["nebula", "Nebula", "#c999ff", "#f0a8dc", "linear-gradient(135deg, rgba(130, 80, 215, 0.42), rgba(35, 22, 62, 0.88))"],
        ["orchid", "Orchid", "#f0a8dc", "#f6c7b6", "linear-gradient(135deg, rgba(195, 85, 155, 0.42), rgba(46, 18, 48, 0.88))"],
        ["comet",  "Comet",  "#8fd3f0", "#c999ff", "linear-gradient(135deg, rgba(70, 145, 200, 0.42), rgba(18, 30, 58, 0.88))"],
        ["sunset", "Starlight", "#f6c7b6", "#f0a8dc", "linear-gradient(135deg, rgba(210, 125, 110, 0.42), rgba(48, 24, 38, 0.88))"],
        ["void",   "Midnight", "#b69cf5", "#8fd3f0", "linear-gradient(135deg, rgba(45, 40, 75, 0.55), rgba(10, 10, 18, 0.94))"]
    ];
    const CARD_AVATARS = ["✧", "☾", "♡", "✦", "🪐", "🦋", "🎧", "🌷", "⚡", "🐱", "☕", "🎨"];

    function yourCardPage() {
        const st = load("yourCard", null) || {};
        st.name = load("name", "") || st.name || "";
        st.pronouns ??= "";
        st.tagline ??= "";
        st.bio ??= "";
        st.avatar ??= "✧";
        st.theme ??= "nebula";
        st.bday ??= "";
        st.sign ??= "";
        st.place ??= "";
        st.mood ??= "";
        st.era ??= "";
        st.quote ??= "";
        st.favMovie ??= "";
        st.favSong ??= "";
        st.favBook ??= "";
        st.favSport ??= "";
        st.loves = Array.isArray(st.loves) ? st.loves : ["late-night music", "rainy evenings", "stargazing"];

        let flipped = false;

        const persist = () => {
            save("yourCard", st);
            if (st.name.trim() !== load("name", "")) {
                save("name", st.name.trim());
                applyName();
            }
        };

        // Pick top items from the user's saved collections
        function pullFromUniverse() {
            const pickTop = arr => [...arr].sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (b.r || 0) - (a.r || 0))[0];
            const mv = pickTop(load("movies", []));
            const ms = pickTop(load("music", []));
            const bk = pickTop(load("books", []));
            const sp = [...load("sports", [])].sort((a, b) => (b.lvl || 0) - (a.lvl || 0))[0];
            if (mv) st.favMovie = mv.title;
            if (ms) st.favSong = ms.artist ? `${ms.title} — ${ms.artist}` : ms.title;
            if (bk) st.favBook = bk.title;
            if (sp) st.favSport = `${sp.emoji || ""} ${sp.name}`.trim();
            persist();
            syncInputs();
            renderCard();
        }

        const cardWrap = el("div", { class: "yc-stage" });
        const cardNode = el("div", { class: "yc-card", onclick: e => {
            if (e.target.closest("button, a, input")) return;
            flipped = !flipped;
            cardNode.classList.toggle("flip", flipped);
        } });

        function renderCard() {
            const th = CARD_THEMES.find(t => t[0] === st.theme) || CARD_THEMES[0];
            cardNode.style.setProperty("--yc-a", th[2]);
            cardNode.style.setProperty("--yc-b", th[3]);
            cardNode.style.setProperty("--yc-bg", th[4]);
            cardNode.classList.toggle("flip", flipped);

            const displayNm = st.name.trim() || "Your Name";
            const vitals = [
                st.bday && ["🎂", st.bday],
                st.sign && ["✦", st.sign],
                st.place && ["📍", st.place],
                st.mood && ["💭", st.mood]
            ].filter(Boolean);

            const favs = [
                ["🎬", "MOVIE", st.favMovie || "Add a movie"],
                ["♫", "ON REPEAT", st.favSong || "Add a song"],
                ["📖", "BOOK", st.favBook || "Add a book"],
                ["⚽", "SPORT / HOBBY", st.favSport || "Add a hobby"]
            ];

            const front = el("div", { class: "yc-face yc-front" },
                el("div", { class: "yc-shine" }),
                el("div", { class: "yc-top" },
                    el("span", { class: "yc-pass" }, "DOWNUT UNIVERSE PASS ✧"),
                    el("span", { class: "yc-flip-hint" }, "Tap to flip ↻")),
                el("div", { class: "yc-hero" },
                    el("div", { class: "yc-avatar" }, st.avatar || (displayNm[0] || "✧").toUpperCase()),
                    el("div", { class: "yc-id" },
                        el("div", { class: "yc-name-row" },
                            el("h2", {}, displayNm),
                            st.pronouns ? el("span", { class: "yc-pronouns" }, st.pronouns) : null),
                        el("p", { class: "yc-tagline" }, st.tagline || "Exploring my little corner of the universe"))),
                st.bio ? el("p", { class: "yc-bio" }, st.bio) : null,
                vitals.length ? el("div", { class: "yc-vitals" }, vitals.map(([ico, txt]) =>
                    el("span", { class: "yc-pill" }, `${ico} ${txt}`))) : null,
                el("div", { class: "yc-favs" }, favs.map(([ico, lbl, val]) =>
                    el("div", { class: "yc-fav" },
                        el("small", {}, `${ico} ${lbl}`),
                        el("b", {}, val)))));

            const totalSaved = ["movies", "music", "books", "sports", "flashcards", "countdown"]
                .reduce((n, k) => n + load(k, []).length, 0) + acadsCount() + codingCount();

            const back = el("div", { class: "yc-face yc-back" },
                el("div", { class: "yc-shine" }),
                el("div", { class: "yc-top" },
                    el("span", { class: "yc-pass" }, `♡ ${displayNm.toUpperCase()}'S ORBIT`),
                    el("span", { class: "yc-flip-hint" }, "Tap to flip ↻")),
                st.era ? el("div", { class: "yc-block" },
                    el("small", {}, "✦ CURRENT ERA"),
                    el("p", { class: "yc-era" }, st.era)) : null,
                el("div", { class: "yc-block" },
                    el("small", {}, "♡ LITTLE THINGS I LOVE"),
                    el("div", { class: "yc-loves" }, st.loves.length
                        ? st.loves.map(l => el("span", { class: "yc-love" }, `✧ ${l}`))
                        : el("span", { class: "yc-muted" }, "Add things you love below"))),
                st.quote ? el("blockquote", { class: "yc-quote" }, `“${st.quote}”`) : null,
                el("div", { class: "yc-foot" },
                    el("span", {}, `${totalSaved} memories & items in downut`),
                    el("span", {}, "downut.")));

            cardNode.replaceChildren(el("div", { class: "yc-inner" }, front, back));
        }

        // Export card as a clean PNG image via Canvas
        function downloadCardPNG() {
            const th = CARD_THEMES.find(t => t[0] === st.theme) || CARD_THEMES[0];
            const c = document.createElement("canvas");
            c.width = 1080; c.height = 680;
            const g = c.getContext("2d");

            // Rounded card background
            g.beginPath();
            g.roundRect(0, 0, c.width, c.height, 44);
            g.clip();

            const bg = g.createLinearGradient(0, 0, c.width, c.height);
            bg.addColorStop(0, "#1c1335");
            bg.addColorStop(0.55, "#120d24");
            bg.addColorStop(1, "#241538");
            g.fillStyle = bg;
            g.fillRect(0, 0, c.width, c.height);

            // Soft glowing orbs
            const glow = (x, y, r, col) => {
                const rad = g.createRadialGradient(x, y, 0, x, y, r);
                rad.addColorStop(0, col + "55");
                rad.addColorStop(1, col + "00");
                g.fillStyle = rad;
                g.fillRect(0, 0, c.width, c.height);
            };
            glow(180, 120, 340, th[2]);
            glow(920, 540, 380, th[3]);

            // Border
            g.strokeStyle = "rgba(255,255,255,0.22)";
            g.lineWidth = 4;
            g.strokeRect(2, 2, c.width - 4, c.height - 4);

            // Header
            g.fillStyle = th[2];
            g.font = "700 18px 'DM Sans', sans-serif";
            g.fillText("DOWNUT UNIVERSE PASS  ✧", 64, 68);

            // Avatar circle
            g.fillStyle = "rgba(255,255,255,0.1)";
            g.beginPath();
            g.arc(114, 158, 50, 0, Math.PI * 2);
            g.fill();
            g.font = "44px sans-serif";
            g.textAlign = "center";
            g.fillStyle = "#ffffff";
            g.fillText(st.avatar || "✧", 114, 174);
            g.textAlign = "left";

            // Name & Tagline
            const nm = st.name.trim() || "Your Name";
            g.fillStyle = "#ffffff";
            g.font = "700 46px 'Playfair Display', Georgia, serif";
            g.fillText(nm + (st.pronouns ? ` (${st.pronouns})` : ""), 190, 152);

            g.fillStyle = "#d6a7ff";
            g.font = "italic 23px 'Playfair Display', Georgia, serif";
            g.fillText(st.tagline || "Exploring my little corner of the universe", 190, 188);

            // Bio
            if (st.bio) {
                g.fillStyle = "rgba(244,239,255,0.86)";
                g.font = "22px 'DM Sans', sans-serif";
                g.fillText(st.bio.slice(0, 88), 64, 255);
            }

            // Vitals line
            const vitals = [st.bday && `🎂 ${st.bday}`, st.sign && `✦ ${st.sign}`, st.place && `📍 ${st.place}`, st.mood && `💭 ${st.mood}`].filter(Boolean).join("    ·    ");
            if (vitals) {
                g.fillStyle = th[3];
                g.font = "600 20px 'DM Sans', sans-serif";
                g.fillText(vitals, 64, 305);
            }

            // Favorites boxes
            const favs = [
                ["🎬 MOVIE", st.favMovie || "—"],
                ["♫ ON REPEAT", st.favSong || "—"],
                ["📖 BOOK", st.favBook || "—"],
                ["⚽ SPORT / HOBBY", st.favSport || "—"]
            ];
            favs.forEach(([lbl, val], idx) => {
                const col = idx % 2, row = Math.floor(idx / 2);
                const x = 64 + col * 484, y = 345 + row * 112;
                g.fillStyle = "rgba(255,255,255,0.06)";
                g.beginPath();
                g.roundRect(x, y, 464, 94, 20);
                g.fill();
                g.fillStyle = th[2];
                g.font = "700 15px 'DM Sans', sans-serif";
                g.fillText(lbl, x + 22, y + 34);
                g.fillStyle = "#ffffff";
                g.font = "600 23px 'Playfair Display', Georgia, serif";
                g.fillText(val.slice(0, 34), x + 22, y + 68);
            });

            // Loves footer
            if (st.loves.length) {
                g.fillStyle = "rgba(244,239,255,0.75)";
                g.font = "19px 'DM Sans', sans-serif";
                g.fillText("♡ Loves: " + st.loves.slice(0, 6).join("  ·  "), 64, 625);
            }
            g.fillStyle = th[2];
            g.font = "700 26px 'Playfair Display', Georgia, serif";
            g.textAlign = "right";
            g.fillText("downut.", c.width - 64, 625);

            const link = el("a", { href: c.toDataURL("image/png"), download: `${(st.name.trim() || "downut").toLowerCase().replace(/\s+/g, "-")}-card.png` });
            document.body.append(link); link.click(); link.remove();
        }

        // Action bar under the card
        const copyBtn = el("button", { class: "secondary-button", type: "button", onclick: async () => {
            const summary = [
                `✧ ${st.name || "My"} downut card ${st.pronouns ? `(${st.pronouns})` : ""}`,
                st.tagline,
                st.bio,
                [st.bday && `🎂 ${st.bday}`, st.sign && `✦ ${st.sign}`, st.place && `📍 ${st.place}`, st.mood && `💭 ${st.mood}`].filter(Boolean).join(" · "),
                st.favMovie && `🎬 ${st.favMovie}`,
                st.favSong && `♫ ${st.favSong}`,
                st.favBook && `📖 ${st.favBook}`,
                st.favSport && `⚽ ${st.favSport}`,
                st.loves.length && `♡ Loves: ${st.loves.join(", ")}`
            ].filter(Boolean).join("\n");
            try { await navigator.clipboard.writeText(summary); } catch {}
            copyBtn.textContent = "Copied ✓";
            setTimeout(() => { copyBtn.textContent = "⧉ Copy card text"; }, 1500);
        } }, "⧉ Copy card text");

        const toolbar = el("div", { class: "yc-toolbar" },
            el("button", { class: "primary-button", type: "button", onclick: () => { flipped = !flipped; renderCard(); } }, "↻ Flip card"),
            el("button", { class: "secondary-button", type: "button", onclick: pullFromUniverse }, "✧ Pull from my universe"),
            el("button", { class: "secondary-button", type: "button", onclick: downloadCardPNG }, "⬇ Download PNG"),
            copyBtn);

        cardWrap.append(cardNode, toolbar);

        /* ----- Editor panels ----- */
        const inputs = {};
        function field(label, key, ph, max = 60, multi = false) {
            const node = multi
                ? el("textarea", { rows: "2", maxlength: String(max), placeholder: ph })
                : el("input", { type: "text", maxlength: String(max), placeholder: ph });
            node.value = st[key] || "";
            node.addEventListener("input", () => { st[key] = node.value; persist(); renderCard(); });
            inputs[key] = node;
            return el("label", { class: "yc-field" + (multi ? " full" : "") }, el("small", {}, label), node);
        }
        function syncInputs() {
            Object.entries(inputs).forEach(([k, node]) => { node.value = st[k] || ""; });
        }

        // Theme & Avatar pickers
        const themeChips = el("div", { class: "pg-chips" });
        const avatarChips = el("div", { class: "pg-chips yc-avatars" });
        function drawPickers() {
            themeChips.replaceChildren(...CARD_THEMES.map(([id, label, col]) =>
                el("button", { type: "button", class: "chip" + (st.theme === id ? " on" : ""), onclick: () => {
                    st.theme = id; persist(); drawPickers(); renderCard();
                } }, el("span", { class: "yc-dot", style: `background:${col}` }), label)));

            avatarChips.replaceChildren(...CARD_AVATARS.map(em =>
                el("button", { type: "button", class: "chip yc-av-btn" + (st.avatar === em ? " on" : ""), onclick: () => {
                    st.avatar = em; persist(); drawPickers(); renderCard();
                } }, em)));
        }

        // "Little things I love" tag manager
        const lovesList = el("div", { class: "pg-chips" });
        const loveInput = el("input", { type: "text", placeholder: "Add something you love (e.g. iced coffee, sunsets)…", maxlength: 36 });
        function drawLoves() {
            lovesList.replaceChildren(...st.loves.map(item =>
                el("span", { class: "chip" }, `✧ ${item}`,
                    el("button", { type: "button", class: "chip-x", "aria-label": `Remove ${item}`, onclick: () => {
                        st.loves = st.loves.filter(x => x !== item);
                        persist(); drawLoves(); renderCard();
                    } }, "×"))));
        }
        const loveForm = el("form", { class: "pg-form yc-love-form", onsubmit: e => {
            e.preventDefault();
            const v = loveInput.value.trim();
            if (!v || st.loves.includes(v)) return;
            st.loves.push(v);
            loveInput.value = "";
            persist(); drawLoves(); renderCard();
        } }, loveInput, el("button", { class: "primary-button", type: "submit" }, "+ Add"));

        const editor = el("div", { class: "yc-editor" },
            el("section", { class: "pg-card yc-panel" },
                el("p", { class: "eyebrow" }, "CARD STYLE"),
                el("h3", {}, "Aura & Symbol"),
                el("small", { class: "yc-sub-label" }, "AURA COLOUR"),
                themeChips,
                el("small", { class: "yc-sub-label" }, "YOUR SYMBOL"),
                avatarChips),

            el("section", { class: "pg-card yc-panel" },
                el("p", { class: "eyebrow" }, "FRONT OF CARD"),
                el("h3", {}, "Who you are"),
                el("div", { class: "yc-form-grid" },
                    field("YOUR NAME", "name", "What should we call you?", 28),
                    field("PRONOUNS", "pronouns", "e.g. she/her · he/him · they/them", 20),
                    field("ONE-LINE VIBE / TAGLINE", "tagline", "e.g. Collecting moments & late-night playlists", 70, true),
                    field("A LITTLE ABOUT YOU", "bio", "Write a short bio for your card…", 160, true),
                    field("BIRTHDAY", "bday", "e.g. 14 Oct", 24),
                    field("ZODIAC / MBTI", "sign", "e.g. Libra · INFJ", 28),
                    field("ORBIT / LOCATION", "place", "e.g. Earth · Night owl", 28),
                    field("CURRENT MOOD", "mood", "e.g. Daydreaming ✧", 28))),

            el("section", { class: "pg-card yc-panel" },
                el("p", { class: "eyebrow" }, "FAVOURITES"),
                el("h3", {}, "Your universe highlights"),
                el("div", { class: "yc-form-grid" },
                    field("FAVOURITE MOVIE", "favMovie", "Or press 'Pull from my universe' above", 50),
                    field("SONG ON REPEAT", "favSong", "Song — Artist", 50),
                    field("FAVOURITE BOOK", "favBook", "Book title", 50),
                    field("SPORT / HOBBY", "favSport", "What you love doing", 50))),

            el("section", { class: "pg-card yc-panel" },
                el("p", { class: "eyebrow" }, "BACK OF CARD"),
                el("h3", {}, "Little things & current era"),
                el("div", { class: "yc-form-grid" },
                    field("CURRENT ERA / OBSESSION", "era", "e.g. In my quiet focus & romanticising life era", 90, true),
                    field("COMFORT QUOTE", "quote", "A line you want on the back of your card…", 120, true)),
                el("small", { class: "yc-sub-label" }, "THINGS YOU LOVE"),
                loveForm,
                lovesList));

        drawPickers();
        drawLoves();
        renderCard();
        return shell("♡", "Your Card", "A little about you", cardWrap, editor);
    }
        const input = el("input", { type: "text", placeholder: "What should downut call you?", maxlength: 24, value: load("name", "") });
        const msg = el("p", { class: "pg-sub" });
        const form = el("form", { class: "pg-form", onsubmit: e => {
            e.preventDefault();
            save("name", input.value.trim());
            applyName();
            msg.textContent = input.value.trim() ? `Nice to meet you, ${input.value.trim()} ♡` : "Name cleared.";
        } }, input, el("button", { class: "primary-button", type: "submit" }, "Save name"));

        const stats = el("div", { class: "pg-grid" }, [...Object.entries(COLLECTIONS)].map(([k, c]) =>
            el("a", { class: "pg-card stat", href: "#" + k }, el("span", { class: "stat-n" }, String(k === "acads" ? acadsCount() : k === "coding" ? codingCount() : load(k, []).length)), el("h3", {}, c.title))),
            el("a", { class: "pg-card stat", href: "#flashcards" }, el("span", { class: "stat-n" }, String(load("flashcards", []).length)), el("h3", {}, "Flashcards")),
            el("a", { class: "pg-card stat", href: "#countdown" }, el("span", { class: "stat-n" }, String(load("countdown", []).length)), el("h3", {}, "Countdowns")));

        return shell("☺", "Your profile", "A little about you", form, msg, stats);
    }

    /* ---------- not built yet ---------- */
    const soon = (icon, title, sub) => () => shell(icon, title, sub,
        el("div", { class: "pg-card pg-soon" }, el("h3", {}, "Coming next ✧"), el("p", {}, "This corner of your universe is still being built.")));

    const PAGES = {
        ...Object.fromEntries(Object.keys(COLLECTIONS).map(k => [k, () => collectionPage(k)])),
        acads: acadsPage,
        music: musicPage,
        books: booksPage,
        coding: codingPage,
        sports: sportsPage,
        countdown: countdownPage,
        flashcards: flashcardsPage,
        profile: profilePage,
        "your-card": soon("♡", "Your Card", "A little about you"),
        "locked-folder": soon("🔒", "Locked Folder", "Your private corner"),
        settings: settingsPage,
        login: loginPage,
        reset: resetPage
    };
    const TITLES = { profile: "Profile", "your-card": "Your Card", "locked-folder": "Locked Folder", settings: "Settings", login: "Log in", reset: "New password", countdown: "Countdown", flashcards: "Flashcards" };

    /* ---------- router ---------- */
    function route() {
        const id = decodeURIComponent((location.hash || "#home").slice(1));
        clearInterval(timer);
        authRefresh = null;
        stopPreview();
        closeNotepad();
        if (sportsCleanup) { sportsCleanup(); sportsCleanup = null; }

        if (Object.hasOwn(PAGES, id)) {
            view.replaceChildren(PAGES[id]());
            home.style.display = "none";
            view.hidden = false;
            document.body.classList.add("on-page");
            document.title = `${COLLECTIONS[id]?.title || TITLES[id]} — downut`;
            window.scrollTo({ top: 0, behavior: "instant" });
        } else {
            view.hidden = true;
            view.replaceChildren();
            home.style.display = "";
            document.body.classList.remove("on-page");
            document.title = "downut — Your little universe";
            requestAnimationFrame(() => {
                const target = id !== "home" && document.getElementById(id);
                if (target) target.scrollIntoView(); else window.scrollTo({ top: 0, behavior: "instant" });
            });
        }
    }

    window.addEventListener("hashchange", route);
    applyName();
    route();
})();
