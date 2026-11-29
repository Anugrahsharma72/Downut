
/* ==============================
   DOWNUT - JAVASCRIPT
================================ */


/* 1. WHEEL NAVIGATION
   A glass dial in the bottom-right corner. The hub opens three rings of
   pages: essentials (inner), your space + tools (middle), interests (outer). */

const wheel = document.getElementById("wheel");
const wheelHub = document.getElementById("wheelHub");
const wheelBackdrop = document.getElementById("wheelBackdrop");
const wheelItems = Array.from(document.querySelectorAll(".wheel-item"));
const roGroup = document.getElementById("roGroup");
const roName = document.getElementById("roName");

const WHEEL_RINGS = {
    core:  { radius: 112, size: 46 },
    mid:   { radius: 190, size: 50 },
    outer: { radius: 270, size: 54 }
};
const ARC_START = 264;  // first item sits near the top...
const ARC_END = 186;    // ...and the last near the left edge

function layoutWheel() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Scale the dial down on small or short screens so it always fits.
    let scale = 1;
    if (vw < 560) scale = 0.8;
    if (vw < 380) scale = 0.72;
    scale = Math.max(0.5, Math.min(scale, (vh - 125) / 330));
    wheel.style.setProperty("--s", scale);

    Object.keys(WHEEL_RINGS).forEach(ring => {
        const { radius, size } = WHEEL_RINGS[ring];
        const members = wheelItems.filter(item => item.dataset.ring === ring);

        members.forEach((item, index) => {
            const t = members.length === 1 ? 0.5 : index / (members.length - 1);
            const angle = (ARC_START + (ARC_END - ARC_START) * t) * Math.PI / 180;
            item.style.setProperty("--x", (Math.cos(angle) * radius * scale).toFixed(1));
            item.style.setProperty("--y", (Math.sin(angle) * radius * scale).toFixed(1));
            item.style.setProperty("--sz", size + "px");
        });
    });
}

function setWheel(open) {
    wheel.classList.toggle("open", open);
    wheelHub.setAttribute("aria-expanded", String(open));
    wheelHub.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    if (!open) resetReadout();
}

function resetReadout() {
    roGroup.textContent = "downut";
    roName.textContent = "Where to?";
    wheel.style.removeProperty("--ro-accent");
}

function showReadout(item) {
    roGroup.textContent = item.dataset.group;
    roName.textContent = item.dataset.label;
    wheel.style.setProperty("--ro-accent", item.style.getPropertyValue("--accent"));
}

function setActiveItem(hash) {
    wheelItems.forEach(item => {
        const on = item.getAttribute("href") === hash;
        item.classList.toggle("active", on);
        if (on) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
    });
}

wheelHub.addEventListener("click", () => setWheel(!wheel.classList.contains("open")));
wheelBackdrop.addEventListener("click", () => setWheel(false));

wheelItems.forEach(item => {
    item.addEventListener("mouseenter", () => showReadout(item));
    item.addEventListener("focus", () => showReadout(item));
    item.addEventListener("mouseleave", resetReadout);
    item.addEventListener("blur", resetReadout);
    item.addEventListener("click", () => {
        setActiveItem(item.getAttribute("href"));
        setWheel(false);
    });
});

document.addEventListener("keydown", event => {
    if (!wheel.classList.contains("open")) return;

    if (event.key === "Escape") {
        setWheel(false);
        wheelHub.focus();
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown" ||
               event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
        const current = wheelItems.indexOf(document.activeElement);
        const next = current === -1
            ? (forward ? 0 : wheelItems.length - 1)
            : (current + (forward ? 1 : -1) + wheelItems.length) % wheelItems.length;
        wheelItems[next].focus();
    }
});

// Keep the highlighted page in step with the address bar and with scrolling to the top.
window.addEventListener("hashchange", () => setActiveItem(location.hash || "#home"));
window.addEventListener("scroll", () => {
    if (window.scrollY < 80 && !document.body.classList.contains("on-page")) setActiveItem("#home");
}, { passive: true });

window.addEventListener("resize", layoutWheel);
layoutWheel();
setActiveItem(location.hash || "#home");


/* 2. QUOTE SYSTEM */

const quotes = [
    {
        text: "Collect moments, not just memories.",
        author: "A gentle reminder"
    },
    {
        text: "You are allowed to be both a masterpiece and a work in progress.",
        author: "Sophia Bush"
    },
    {
        text: "The secret of getting ahead is getting started.",
        author: "Mark Twain"
    },
    {
        text: "Little by little, one travels far.",
        author: "J.R.R. Tolkien"
    },
    {
        text: "How we spend our days is, of course, how we spend our lives.",
        author: "Annie Dillard"
    },
    {
        text: "Nothing is impossible. The word itself says I'm possible.",
        author: "Audrey Hepburn"
    },
    {
        text: "Be where your feet are.",
        author: "A gentle reminder"
    }
];

let savedQuotes = JSON.parse(localStorage.getItem("downutQuotes")) || [];

let allQuotes = [...quotes, ...savedQuotes];

const quoteText = document.getElementById("quoteText");
const quoteAuthor = document.getElementById("quoteAuthor");
const newQuoteButton = document.getElementById("newQuote");

let currentQuoteIndex = -1;

function displayRandomQuote() {

    if (allQuotes.length === 0) return;

    let randomIndex;

    do {
        randomIndex = Math.floor(Math.random() * allQuotes.length);
    } while (
        allQuotes.length > 1 &&
        randomIndex === currentQuoteIndex
    );

    currentQuoteIndex = randomIndex;

    quoteText.textContent = allQuotes[randomIndex].text;
    quoteAuthor.textContent = "— " + allQuotes[randomIndex].author;
}

// New quote on every page visit
displayRandomQuote();

newQuoteButton.addEventListener("click", displayRandomQuote);


/* 3. ADD YOUR OWN QUOTES */

const addQuoteButton = document.getElementById("addQuoteButton");
const quoteForm = document.getElementById("quoteForm");

addQuoteButton.addEventListener("click", () => {
    quoteForm.classList.toggle("hidden");
});

quoteForm.addEventListener("submit", function(event) {

    event.preventDefault();

    const text = document.getElementById("customQuote").value.trim();

    const author =
        document.getElementById("customAuthor").value.trim()
        || "You";

    if (!text) return;

    const newQuote = {
        text: text,
        author: author
    };

    savedQuotes.push(newQuote);

    localStorage.setItem(
        "downutQuotes",
        JSON.stringify(savedQuotes)
    );
    if (window.downutSyncRaw) window.downutSyncRaw("downutQuotes");

    allQuotes = [...quotes, ...savedQuotes];

    currentQuoteIndex = allQuotes.length - 1;

    quoteText.textContent = newQuote.text;
    quoteAuthor.textContent = "— " + newQuote.author;

    quoteForm.reset();
    quoteForm.classList.add("hidden");

});


/* 4. LIVE DATE AND TIME */

function updateClock() {

    const now = new Date();

    const day = now.toLocaleDateString("en-IN", {
        weekday: "long"
    });

    const date = now.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    const time = now.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
    });

    document.getElementById("currentDay").textContent = day;

    document.getElementById("currentDate").textContent = date;

    document.getElementById("currentTime").textContent = time;
}

updateClock();
setInterval(updateClock, 1000);


/* 5. DAILY DIARY ENTRY */

const entryArea = document.getElementById("entryArea");
const dailyEntry = document.getElementById("dailyEntry");

const addEntry = document.getElementById("addEntry");
const updateEntry = document.getElementById("updateEntry");
const deleteEntry = document.getElementById("deleteEntry");
const saveEntry = document.getElementById("saveEntry");

const entryStatus = document.getElementById("entryStatus");

const ENTRY_KEY = "downutDailyEntry";

function loadEntry() {

    const savedEntry = localStorage.getItem(ENTRY_KEY);

    if (savedEntry) {
        dailyEntry.value = savedEntry;
        entryStatus.textContent = "Your thoughts are saved ♡";
    }

}

loadEntry();

addEntry.addEventListener("click", () => {

    entryArea.classList.remove("hidden");

    dailyEntry.value = "";

    dailyEntry.focus();

    entryStatus.textContent = "Write something about your day.";

});

updateEntry.addEventListener("click", () => {

    entryArea.classList.remove("hidden");

    const savedEntry = localStorage.getItem(ENTRY_KEY);

    dailyEntry.value = savedEntry || "";

    dailyEntry.focus();

});

saveEntry.addEventListener("click", () => {

    const text = dailyEntry.value.trim();

    if (!text) {
        entryStatus.textContent = "Write something before saving.";
        return;
    }

    localStorage.setItem(ENTRY_KEY, text);
    if (window.downutSyncRaw) window.downutSyncRaw(ENTRY_KEY);

    entryStatus.textContent = "Your thoughts have been saved ♡";

    entryArea.classList.add("hidden");

});

deleteEntry.addEventListener("click", () => {

    const confirmDelete = confirm(
        "Are you sure you want to delete today's entry?"
    );

    if (confirmDelete) {

        localStorage.removeItem(ENTRY_KEY);
        if (window.downutSyncRaw) window.downutSyncRaw(ENTRY_KEY);

        dailyEntry.value = "";

        entryArea.classList.add("hidden");

        entryStatus.textContent = "Today's entry has been deleted.";

    }

});


/* 6. LIQUID CURSOR
   A precise dot sits exactly on the pointer. Around it, a small blob of "liquid"
   follows with a little lag, stretches in the direction you move, and leaves a
   short gooey tail. It swells over clickable things and squishes when you press.
   Switch it off in Settings → Cursor. */

(() => {
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduceMotion) return;

    const SIZE = 320, HALF = SIZE / 2;
    const HEAD = 34;
    const TAIL = [26, 23, 20, 17, 14, 11, 8];
    const CLICKABLE = "a, button, [role='button'], [role='checkbox'], [role='switch'], label, summary, select, input[type='checkbox'], input[type='range'], .proj-card";
    const TEXTY = "input:not([type='checkbox']):not([type='range']):not([type='button']):not([type='submit']), textarea, [contenteditable='true'], iframe";

    let state = null;

    function enable() {
        if (state) return;
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("width", "0");
        svg.setAttribute("height", "0");
        svg.setAttribute("aria-hidden", "true");
        svg.style.position = "absolute";
        svg.innerHTML = `<filter id="liquidGoo" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur"/>
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"/></filter>`;

        const box = document.createElement("div");
        box.className = "lq";
        box.setAttribute("aria-hidden", "true");
        const head = document.createElement("span");
        head.className = "lq-blob lq-head";
        head.style.width = head.style.height = `${HEAD}px`;
        box.append(head);

        const tail = TAIL.map((size, i) => {
            const b = document.createElement("span");
            b.className = "lq-blob";
            b.style.width = b.style.height = `${size}px`;
            b.style.background = `color-mix(in srgb, var(--lq-a), var(--lq-b) ${Math.round((i + 1) / TAIL.length * 100)}%)`;
            box.append(b);
            return { el: b, size, x: 0, y: 0 };
        });

        const dot = document.createElement("div");
        dot.className = "lq-dot";
        dot.setAttribute("aria-hidden", "true");
        document.body.append(svg, box, dot);
        document.documentElement.classList.add("liquid-cursor");

        const s = state = { svg, box, dot, head, tail, raf: 0 };
        let tx = -300, ty = -300, hx = -300, hy = -300, vx = 0, vy = 0;
        let seen = false, hovering = false, pressed = false, hidden = false;
        let alpha = 0, scale = 1, dotScale = 1, last = 0;

        const onMove = e => {
            tx = e.clientX; ty = e.clientY;
            if (!seen) {
                seen = true; hx = tx; hy = ty;
                tail.forEach(t => { t.x = tx; t.y = ty; });
            }
            const el = e.target;
            hidden = !!(el.closest && el.closest(TEXTY));
            hovering = !hidden && !!(el.closest && el.closest(CLICKABLE));
        };
        const onDown = () => { pressed = true; };
        const onUp = () => { pressed = false; };
        const onLeave = () => { seen = false; alpha = 0; };
        document.addEventListener("mousemove", onMove, { passive: true });
        document.addEventListener("mousedown", onDown, { passive: true });
        document.addEventListener("mouseup", onUp, { passive: true });
        document.documentElement.addEventListener("mouseleave", onLeave);
        s.off = () => {
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("mouseup", onUp);
            document.documentElement.removeEventListener("mouseleave", onLeave);
        };

        function frame(t) {
            const dt = Math.min(Math.max((t - (last || t)) / 16.667, 0.25), 3);
            last = t;

            // Head glides toward the pointer; velocity drives the stretch.
            const px = hx, py = hy;
            const k = 1 - Math.pow(1 - 0.3, dt);
            hx += (tx - hx) * k;
            hy += (ty - hy) * k;
            vx += ((hx - px) / dt - vx) * 0.35;
            vy += ((hy - py) / dt - vy) * 0.35;

            const speed = Math.hypot(vx, vy);
            const stretch = Math.min(speed * 0.05, 0.85);
            const angle = Math.atan2(vy, vx);
            const target = pressed ? 0.7 : hovering ? 1.55 : 1;
            scale += (target - scale) * (1 - Math.pow(1 - 0.18, dt));
            const breathe = 1 + Math.sin(t * 0.004) * 0.035;

            box.style.transform = `translate3d(${hx - HALF}px, ${hy - HALF}px, 0)`;
            head.style.transform = `translate3d(${HALF}px, ${HALF}px, 0) translate(-50%, -50%) rotate(${angle}rad) scale(${(1 + stretch) * scale * breathe}, ${(1 - stretch * 0.42) * scale * breathe})`;

            // Tail blobs each chase the one in front, which makes the liquid ribbon.
            let fx = hx, fy = hy;
            tail.forEach((b, i) => {
                const f = 1 - Math.pow(1 - (0.36 - i * 0.03), dt);
                b.x += (fx - b.x) * f;
                b.y += (fy - b.y) * f;
                fx = b.x; fy = b.y;
                let rx = b.x - hx, ry = b.y - hy;
                const d = Math.hypot(rx, ry), max = HALF - 20;
                if (d > max) { rx *= max / d; ry *= max / d; }
                b.el.style.transform = `translate3d(${HALF + rx}px, ${HALF + ry}px, 0) translate(-50%, -50%) scale(${0.65 + 0.35 * scale})`;
            });

            // Precise dot exactly on the pointer
            dotScale += ((hovering ? 0.55 : pressed ? 0.8 : 1) - dotScale) * 0.25;
            dot.style.transform = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, -50%) scale(${dotScale})`;

            alpha += (((seen && !hidden) ? 1 : 0) - alpha) * 0.18;
            box.style.opacity = (alpha * 0.62).toFixed(3);
            dot.style.opacity = (seen && !hidden ? 1 : 0).toString();

            s.raf = requestAnimationFrame(frame);
        }
        s.raf = requestAnimationFrame(frame);
    }

    function disable() {
        if (!state) return;
        cancelAnimationFrame(state.raf);
        state.off();
        state.svg.remove(); state.box.remove(); state.dot.remove();
        document.documentElement.classList.remove("liquid-cursor");
        state = null;
    }

    window.downutCursor = { enable, disable, get on() { return !!state; } };

    let pref = "on";
    try { pref = JSON.parse(localStorage.getItem("downut:cursor")) || "on"; } catch { /* default */ }
    if (pref !== "off") enable();
})();


/* 7. SCROLL REVEAL ANIMATIONS */

const revealElements = document.querySelectorAll(".reveal");

const observer = new IntersectionObserver((entries) => {

    entries.forEach(entry => {

        if (entry.isIntersecting) {

            entry.target.classList.add("visible");

            observer.unobserve(entry.target);

        }

    });

}, {
    threshold: 0.12
});

revealElements.forEach(element => {
    observer.observe(element);
});


/* ==============================
   DOWNUT HOMEPAGE READY
================================ */

console.log("Welcome to downut! ♡");


/* ==============================
   8. COSMIC BACKGROUND
================================ */

const cosmicLayer = document.getElementById("cosmicLayer");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (cosmicLayer && !prefersReducedMotion) {
    // Create a gentle field of stars. Positions are percentages so they
    // adapt to different screen sizes.
    for (let i = 0; i < 46; i++) {
        const star = document.createElement("span");
        const isCross = i % 7 === 0;

        star.className = isCross ? "cosmic-star star-cross" : "cosmic-star";
        if (isCross) star.textContent = i % 2 === 0 ? "✦" : "✧";

        const size = isCross ? (12 + Math.random() * 8) : (2 + Math.random() * 3);
        star.style.setProperty("--x", `${Math.random() * 100}%`);
        star.style.setProperty("--y", `${Math.random() * 100}%`);
        star.style.setProperty("--size", `${size}px`);
        star.style.setProperty("--delay", `${Math.random() * -6}s`);
        star.style.setProperty("--twinkle-time", `${2.5 + Math.random() * 4}s`);
        star.style.setProperty("--drift-time", `${9 + Math.random() * 10}s`);
        cosmicLayer.appendChild(star);
    }

    // A few larger moons create depth without covering the content.
    const moonPositions = [
        { x: "8%", y: "18%", size: "31px", delay: "-2s" },
        { x: "87%", y: "38%", size: "42px", delay: "-6s" },
        { x: "72%", y: "82%", size: "27px", delay: "-4s" }
    ];

    moonPositions.forEach((moon, index) => {
        const element = document.createElement("span");
        element.className = "cosmic-moon";
        element.textContent = index === 1 ? "☾" : "☽";
        element.style.setProperty("--x", moon.x);
        element.style.setProperty("--y", moon.y);
        element.style.setProperty("--moon-size", moon.size);
        element.style.setProperty("--delay", moon.delay);
        element.style.setProperty("--float-time", `${10 + index * 2}s`);
        cosmicLayer.appendChild(element);
    });

    // Subtle parallax: the sky shifts slightly as the page scrolls.
    let scrollFrame = null;
    window.addEventListener("scroll", () => {
        if (scrollFrame) return;
        scrollFrame = requestAnimationFrame(() => {
            const offset = window.scrollY * 0.08;
            cosmicLayer.style.transform = `translateY(${-offset}px)`;
            scrollFrame = null;
        });
    }, { passive: true });
}


/* ==============================
   9. INTERACTIVE QUOTE ORB
   A soft, slowly rotating globe of light particles. When the pointer
   approaches, the particles drift outward in a gentle wave and settle
   evenly across the whole viewport as a glowing mist. Once the pointer
   leaves, they flow smoothly back into the globe.
================================ */

(() => {
    const orb = document.getElementById("quoteOrb");
    if (!orb) return;

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduceMotion) return;

    const canvas = document.createElement("canvas");
    canvas.className = "quote-orb-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    document.body.classList.add("orb-canvas-active");

    const ctx = canvas.getContext("2d", { alpha: true });
    let width = 0, height = 0;
    let centerX = 0, centerY = 0, radius = 100;
    let pointerX = -2000, pointerY = -2000;
    let spreading = false;      // goal state: false = globe, true = spread across site
    let spreadStart = 0;
    let lastFrame = 0;

    const PARTICLES = 760;
    const MIN_SPREAD_MS = 2600; // let the spread be seen before it can return
    const particles = [];

    // Pre-rendered soft glow sprites. Drawing one image per particle is far
    // cheaper than shadowBlur, and it never blows out into a solid disc.
    const HUES = [262, 272, 284, 296, 308, 322];
    const sprites = HUES.map(h => {
        const c = document.createElement("canvas");
        c.width = c.height = 64;
        const g = c.getContext("2d");
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, `hsla(${h}, 100%, 92%, 1)`);
        grad.addColorStop(0.22, `hsla(${h}, 95%, 80%, 0.55)`);
        grad.addColorStop(0.6, `hsla(${h}, 90%, 68%, 0.12)`);
        grad.addColorStop(1, `hsla(${h}, 90%, 65%, 0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        return c;
    });

    function resizeCanvas() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        updateOrbPosition();
    }

    function updateOrbPosition() {
        const rect = orb.getBoundingClientRect();
        centerX = rect.left + rect.width / 2;
        centerY = rect.top + rect.height / 2;
        radius = Math.min(rect.width, rect.height) * 0.46;
    }

    // Fibonacci sphere, so the globe is even rather than clumped.
    for (let i = 0; i < PARTICLES; i++) {
        const y = 1 - (i / (PARTICLES - 1)) * 2;
        const ring = Math.sqrt(1 - y * y);
        const angle = i * Math.PI * (3 - Math.sqrt(5));
        particles.push({
            nx: Math.cos(angle) * ring,
            ny: y,
            nz: Math.sin(angle) * ring,
            // Spread target as a fraction of the viewport: uniform, no edge pile-up.
            sx: -0.03 + Math.random() * 1.06,
            sy: -0.03 + Math.random() * 1.06,
            size: 1.1 + Math.random() * 1.9,
            sprite: sprites[(Math.random() * sprites.length) | 0],
            alpha: 0.45 + Math.random() * 0.5,
            phase: Math.random() * Math.PI * 2,
            drift: 0.25 + Math.random() * 0.6,
            amp: 14 + Math.random() * 42,
            curve: (Math.random() - 0.5) * 0.7, // curved flight paths feel organic
            mix: 0,                              // 0 = on the globe, 1 = fully spread
            wait: 0
        });
    }

    function homePosition(p, cos, sin) {
        const x = p.nx * cos + p.nz * sin;
        const z = -p.nx * sin + p.nz * cos;
        return { x: centerX + x * radius, y: centerY + p.ny * radius, z };
    }

    function startSpread(now) {
        spreading = true;
        spreadStart = now;
        particles.forEach(p => {
            const h = homePosition(p, 1, 0);
            // A ripple: particles nearest the pointer leave first.
            const d = Math.hypot(h.x - pointerX, h.y - pointerY);
            p.wait = Math.min(d / (radius * 2.2), 1) * 260 + Math.random() * 140;
        });
    }

    function startReturn() {
        spreading = false;
        particles.forEach(p => { p.wait = Math.random() * 500; });
    }

    document.addEventListener("mousemove", event => {
        pointerX = event.clientX;
        pointerY = event.clientY;
        const distance = Math.hypot(pointerX - centerX, pointerY - centerY);
        const now = performance.now();

        if (!spreading && distance < radius + 90) {
            startSpread(now);
        } else if (spreading && distance > radius + 190 && now - spreadStart > MIN_SPREAD_MS) {
            startReturn();
        }
    }, { passive: true });

    document.addEventListener("mouseleave", () => {
        if (spreading && performance.now() - spreadStart > MIN_SPREAD_MS) startReturn();
    });

    window.addEventListener("resize", resizeCanvas);
    resizeCanvas();

    function draw(time) {
        const delta = Math.min((time - (lastFrame || time)) / 16.667, 3);
        const frameMs = delta * 16.667;
        lastFrame = time;
        updateOrbPosition();
        ctx.clearRect(0, 0, width, height);

        const seconds = time * 0.001;
        const rot = seconds * 0.22;
        const cos = Math.cos(rot), sin = Math.sin(rot);
        const goal = spreading ? 1 : 0;
        const rate = spreading ? 0.018 : 0.03;
        const ease = 1 - Math.pow(1 - rate, delta);

        // Late return of the mouse after a spread that has been idle:
        // if the pointer comes to rest far from the orb, bring particles home.
        if (spreading && time - spreadStart > MIN_SPREAD_MS * 3 &&
            Math.hypot(pointerX - centerX, pointerY - centerY) > radius + 190) {
            startReturn();
        }

        for (const p of particles) {
            if (p.wait > 0) {
                p.wait -= frameMs;
            } else {
                p.mix += (goal - p.mix) * ease;
                if (Math.abs(goal - p.mix) < 0.0005) p.mix = goal;
            }

            const t = p.mix * p.mix * (3 - 2 * p.mix); // smoothstep
            const home = homePosition(p, cos, sin);

            // Slowly flowing mist position
            const spreadX = p.sx * width + Math.sin(seconds * 0.35 * p.drift + p.phase) * p.amp;
            const spreadY = p.sy * height + Math.cos(seconds * 0.30 * p.drift + p.phase) * p.amp;

            const dx = spreadX - home.x;
            const dy = spreadY - home.y;
            const bow = Math.sin(Math.PI * t) * p.curve;
            const x = home.x + dx * t - dy * bow;
            const y = home.y + dy * t + dx * bow;

            // Depth shading on the globe (back is dimmer), calm mist when spread
            const depth = home.z * 0.5 + 0.5;
            const globeAlpha = (0.35 + 0.65 * depth) * 0.85;
            const twinkle = 0.82 + 0.18 * Math.sin(seconds * 1.6 + p.phase * 3);
            const alpha = p.alpha * (globeAlpha + (0.5 - globeAlpha) * t) * twinkle;
            const globeSize = p.size * (0.7 + 0.4 * depth);
            const size = (globeSize + (p.size * 0.9 - globeSize) * t) * 4.2;

            ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
            ctx.drawImage(p.sprite, x - size / 2, y - size / 2, size, size);
        }

        ctx.globalAlpha = 1;
        requestAnimationFrame(draw);
    }

    requestAnimationFrame(draw);
})();
