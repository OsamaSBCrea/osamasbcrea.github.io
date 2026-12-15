const root = document.documentElement;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");
const canAnimateViews = () => Boolean(document.startViewTransition) && !reducedMotion.matches;
const clamp01 = (value) => Math.min(Math.max(value, 0), 1);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const THEME_KEY = "theme";
const THEME_COLORS = { light: "#f7f6f2", dark: "#0c0e11" };

function readStoredTheme() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

function storeTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is blocked in some private modes; the theme then lasts for this visit only.
  }
}

function applyTheme(theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = THEME_COLORS[theme];
  document
    .querySelector("[data-theme-toggle]")
    .setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
}

function revealThemeFrom(x, y, nextTheme) {
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.add("theme-transition");
  const transition = document.startViewTransition(() => applyTheme(nextTheme));
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 650, easing: "cubic-bezier(0.16, 1, 0.3, 1)", pseudoElement: "::view-transition-new(root)" },
    );
  });
  transition.finished.finally(() => root.classList.remove("theme-transition"));
}

function setupThemeToggle() {
  const toggle = document.querySelector("[data-theme-toggle]");
  applyTheme(root.dataset.theme);

  toggle.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    storeTheme(next);
    if (!canAnimateViews()) {
      applyTheme(next);
      return;
    }
    const box = toggle.getBoundingClientRect();
    revealThemeFrom(box.left + box.width / 2, box.top + box.height / 2, next);
  });

  prefersDark.addEventListener("change", (event) => {
    if (!readStoredTheme()) applyTheme(event.matches ? "dark" : "light");
  });
}

function setupScrollEffects() {
  const nav = document.querySelector("[data-nav]");
  const portrait = document.querySelector("[data-portrait]");
  const timeline = document.querySelector("[data-timeline]");
  const roles = [...timeline.querySelectorAll(".role")];
  let frameQueued = false;

  function update() {
    frameQueued = false;
    const scrollable = root.scrollHeight - innerHeight;
    root.style.setProperty("--scroll", scrollable > 0 ? (scrollY / scrollable).toFixed(4) : "0");
    nav.classList.toggle("is-scrolled", scrollY > 8);

    if (!reducedMotion.matches) {
      const photo = portrait.getBoundingClientRect();
      const rise = clamp01((innerHeight - photo.top) / (photo.height * 0.85));
      portrait.style.setProperty("--rise", rise.toFixed(3));
    }

    const readingLine = innerHeight * 0.6;
    const box = timeline.getBoundingClientRect();
    const progress = clamp01((readingLine - box.top) / box.height);
    timeline.style.setProperty("--progress", progress.toFixed(4));
    for (const role of roles) {
      role.classList.toggle("is-passed", role.getBoundingClientRect().top + 24 < readingLine);
    }
  }

  const queueUpdate = () => {
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(update);
  };
  addEventListener("scroll", queueUpdate, { passive: true });
  addEventListener("resize", queueUpdate);
  update();
}

function setupActiveNavLink() {
  const links = new Map(
    [...document.querySelectorAll(".nav__links a")].map((link) => [link.hash.slice(1), link]),
  );
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const [id, link] of links) {
          const isActive = id === entry.target.id;
          link.classList.toggle("is-active", isActive);
          if (isActive) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        }
      }
    },
    { rootMargin: "-40% 0px -55% 0px" },
  );
  for (const section of document.querySelectorAll("main > section[id]")) observer.observe(section);
}

function setupReveal() {
  for (const group of document.querySelectorAll("[data-stagger]")) {
    [...group.children].forEach((child, index) => child.style.setProperty("--i", Math.min(index, 6)));
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
  );
  for (const element of document.querySelectorAll("[data-reveal]")) observer.observe(element);
}

const formatCount = (element, value) => value.toFixed(Number(element.dataset.decimals ?? 0));

function countUp(element) {
  const from = Number(element.dataset.countFrom ?? 0);
  const to = Number(element.dataset.countTo);
  const duration = 1600;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - (1 - t) ** 4;
    element.textContent = formatCount(element, from + (to - from) * eased);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function setupCounters() {
  if (reducedMotion.matches) return;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        countUp(entry.target);
      }
    },
    { threshold: 0.8 },
  );
  for (const counter of document.querySelectorAll("[data-count-to]")) {
    counter.textContent = formatCount(counter, Number(counter.dataset.countFrom ?? 0));
    observer.observe(counter);
  }
}

const parseYearMonth = (value) => {
  const [year, month] = value.split("-").map(Number);
  return new Date(year, month - 1, 1);
};

function formatMonths(total) {
  const years = Math.floor(total / 12);
  const months = total % 12;
  const parts = [];
  if (years) parts.push(`${years} yr${years > 1 ? "s" : ""}`);
  if (months) parts.push(`${months} mo${months > 1 ? "s" : ""}`);
  return parts.join(" ");
}

function setupDurations() {
  const today = new Date();
  for (const element of document.querySelectorAll("[data-start]")) {
    const start = parseYearMonth(element.dataset.start);
    const end = element.dataset.end ? parseYearMonth(element.dataset.end) : today;
    // Inclusive of both the start and end month, matching how LinkedIn counts tenure.
    const months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
    element.textContent = formatMonths(months);
  }
}

function setupLocalTime() {
  const element = document.querySelector("[data-local-time]");
  const timeZone = element.dataset.localTime;
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  const offset = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" });
  const tick = () => {
    const now = new Date();
    const zoneName = offset.formatToParts(now).find((part) => part.type === "timeZoneName").value;
    element.textContent = clock.format(now);
    element.title = `Local time (${zoneName})`;
  };
  tick();
  setInterval(tick, 15_000);
}

function setupOpeningLight() {
  const opening = document.querySelector("[data-opening]");
  const overlap = opening.querySelector("[data-venn-center]");

  function aimLight(x, y) {
    const box = opening.getBoundingClientRect();
    opening.style.setProperty("--fx", `${x - box.left}px`);
    opening.style.setProperty("--fy", `${y - box.top}px`);
  }
  function restOnOverlap() {
    if (overlap.getClientRects().length === 0) {
      opening.style.removeProperty("--fx");
      opening.style.removeProperty("--fy");
      return;
    }
    const dot = overlap.getBoundingClientRect();
    aimLight(dot.left + dot.width / 2, dot.top + dot.height / 2);
  }

  restOnOverlap();
  addEventListener("resize", restOnOverlap);
  if (!window.matchMedia("(hover: hover)").matches) return;
  opening.addEventListener("pointermove", (event) => aimLight(event.clientX, event.clientY));
  opening.addEventListener("pointerleave", restOnOverlap);
}

const DEMO_SEARCHES = [
  { text: "a dog catching a frisbee at sunset", frame: 23, time: "01:42:17", video: "#3,481" },
  { text: "someone sketching a diagram on a whiteboard", frame: 7, time: "00:12:05", video: "#812" },
  { text: "fireworks over a city skyline", frame: 31, time: "02:07:44", video: "#9,106" },
];
const REEL_FRAMES = 40;
const HIT_WIDTH = 3;

function setupSearchDemo() {
  const demo = document.querySelector("[data-search-demo]");
  const query = demo.querySelector("[data-query]");
  const reel = demo.querySelector("[data-reel]");
  const result = demo.querySelector("[data-result]");
  const frames = Array.from({ length: REEL_FRAMES }, (_, index) => {
    const frame = document.createElement("span");
    const height = 0.3 + 0.7 * Math.abs(Math.sin(index * 1.7) * Math.cos(index * 0.45));
    frame.style.setProperty("--h", height.toFixed(2));
    reel.append(frame);
    return frame;
  });

  function showResult(search) {
    query.textContent = search.text;
    frames.slice(search.frame, search.frame + HIT_WIDTH).forEach((frame) => frame.classList.add("is-hit"));
    result.querySelector("[data-time]").textContent = search.time;
    result.querySelector("[data-video]").textContent = search.video;
    result.classList.add("is-shown");
  }

  if (reducedMotion.matches) {
    showResult(DEMO_SEARCHES[0]);
    return;
  }

  let isVisible = false;
  let wakeUp = null;
  new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    if (isVisible && wakeUp) wakeUp();
  }).observe(demo);
  const whenVisible = () => (isVisible ? Promise.resolve() : new Promise((resolve) => { wakeUp = resolve; }));

  (async () => {
    for (let round = 0; ; round++) {
      const search = DEMO_SEARCHES[round % DEMO_SEARCHES.length];
      await whenVisible();
      query.textContent = "";
      result.classList.remove("is-shown");
      frames.forEach((frame) => frame.classList.remove("is-hit"));
      for (const character of search.text) {
        query.textContent += character;
        await sleep(45);
      }
      reel.classList.add("is-scanning");
      await sleep(1300);
      reel.classList.remove("is-scanning");
      showResult(search);
      await sleep(3000);
    }
  })();
}

function setupCardSpotlight() {
  for (const card of document.querySelectorAll(".card")) {
    card.addEventListener("pointermove", (event) => {
      const box = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${event.clientX - box.left}px`);
      card.style.setProperty("--my", `${event.clientY - box.top}px`);
    });
  }
}

function setupWorkFilter() {
  const bar = document.querySelector("[data-filters]");
  const buttons = [...bar.querySelectorAll("button[data-filter]")];
  const cards = [...document.querySelectorAll(".work-grid [data-category]")];
  cards.forEach((card, index) => card.style.setProperty("--vt", `work-card-${index}`));

  function moveIndicator() {
    const active = buttons.find((button) => button.getAttribute("aria-pressed") === "true");
    bar.style.setProperty("--x", `${active.offsetLeft}px`);
    bar.style.setProperty("--w", `${active.offsetWidth}px`);
  }

  function showCategory(filter) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    for (const card of cards) card.hidden = filter !== "all" && card.dataset.category !== filter;
    moveIndicator();
  }

  bar.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-filter]");
    if (!button || button.getAttribute("aria-pressed") === "true") return;
    if (!canAnimateViews()) {
      showCategory(button.dataset.filter);
      return;
    }
    root.classList.add("filtering");
    document
      .startViewTransition(() => showCategory(button.dataset.filter))
      .finished.finally(() => root.classList.remove("filtering"));
  });

  moveIndicator();
  addEventListener("resize", moveIndicator);
  document.fonts.ready.then(moveIndicator);
}

const TOAST_MS = 2000;
let toastTimer;

function showToast(message) {
  const toast = document.querySelector("[data-toast]");
  toast.textContent = message;
  toast.classList.add("is-shown");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-shown"), TOAST_MS);
}

function setupCopyEmail() {
  for (const button of document.querySelectorAll("[data-copy]")) {
    let resetTimer;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
      } catch {
        window.location.href = `mailto:${button.dataset.copy}`;
        return;
      }
      button.classList.add("is-copied");
      showToast("Email copied to clipboard");
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => button.classList.remove("is-copied"), TOAST_MS);
    });
  }
}

const LENSES = {
  engineer: {
    label: "Engineer",
    article: "an",
    sectionOrder: ["about", "experience", "work", "views", "education", "honors", "toolbox", "contact"],
  },
  researcher: {
    label: "Researcher",
    article: "a",
    sectionOrder: ["about", "work", "views", "education", "experience", "honors", "toolbox", "contact"],
  },
};
const LENS_IDS = Object.keys(LENSES);
const nextLensId = (id) => LENS_IDS[(LENS_IDS.indexOf(id) + 1) % LENS_IDS.length];
const describeLens = (lens) => `${lens.article} ${lens.label.toLowerCase()}`;

function orderSections(sectionOrder) {
  const main = document.querySelector("main");
  const navLinks = document.querySelector(".nav__links");
  for (const id of sectionOrder) {
    main.append(document.getElementById(id));
    const link = navLinks.querySelector(`a[href="#${id}"]`);
    if (link) navLinks.append(link);
  }
}

function showLensLabel(element, text, animate) {
  if (element.textContent === text) return;
  element.textContent = text;
  if (!animate || reducedMotion.matches) return;
  element.animate(
    [{ opacity: 0, transform: "translateY(0.5em)", filter: "blur(4px)" }, { opacity: 1, transform: "none", filter: "none" }],
    { duration: 500, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  );
}

function applyLens(id, { animate = false } = {}) {
  const lens = LENSES[id];
  root.dataset.lens = id;
  orderSections(lens.sectionOrder);
  for (const article of document.querySelectorAll("[data-lens-article]")) article.textContent = lens.article;
  for (const label of document.querySelectorAll("[data-lens-label]")) showLensLabel(label, lens.label, animate);
  for (const toggle of document.querySelectorAll("[data-lens-toggle]")) {
    toggle.setAttribute("aria-label", `Viewing as ${describeLens(lens)}. Switch to the ${LENSES[nextLensId(id)].label.toLowerCase()} view.`);
  }
}

function writeLensToUrl(id) {
  const url = new URL(window.location.href);
  if (id === root.dataset.defaultLens) url.searchParams.delete("as");
  else url.searchParams.set("as", id);
  history.replaceState(null, "", url);
}

function sectionUnderNav() {
  const navBottom = document.querySelector("[data-nav]").getBoundingClientRect().bottom;
  return [...document.querySelectorAll("main > section[id]")].find(
    (section) => section.getBoundingClientRect().bottom > navBottom + 1,
  );
}

function setupLens() {
  const nav = document.querySelector("[data-nav]");
  if (!LENSES[root.dataset.lens]) root.dataset.lens = root.dataset.defaultLens;
  applyLens(root.dataset.lens);

  // Reordering moves sections, so pin whatever the reader is looking at to the same spot on screen.
  // Chrome's own scroll anchoring would stack a second correction on ours (Safari has none), so it
  // is paused until the new layout has rendered once.
  function switchLens(toggle) {
    const nextId = nextLensId(root.dataset.lens);
    const anchor = sectionUnderNav();
    const anchorTop = anchor.getBoundingClientRect().top;
    const update = () => {
      root.style.overflowAnchor = "none";
      applyLens(nextId, { animate: true });
      if (anchor.offsetParent !== null) {
        window.scrollBy({ top: anchor.getBoundingClientRect().top - anchorTop, behavior: "instant" });
      }
      dispatchEvent(new Event("resize"));
      requestAnimationFrame(() => requestAnimationFrame(() => root.style.removeProperty("overflow-anchor")));
    };
    if (canAnimateViews()) document.startViewTransition(update);
    else update();
    writeLensToUrl(nextId);
    if (toggle.hasAttribute("data-lens-announce")) showToast(`Now viewing as ${describeLens(LENSES[nextId])}`);
  }

  for (const toggle of document.querySelectorAll("[data-lens-toggle]")) {
    toggle.addEventListener("click", () => switchLens(toggle));
  }

  new IntersectionObserver(([entry]) => nav.classList.toggle("show-lens", !entry.isIntersecting)).observe(
    document.querySelector("[data-lens-pick]"),
  );
}

setupLens();
setupThemeToggle();
setupScrollEffects();
setupActiveNavLink();
setupReveal();
setupCounters();
setupDurations();
setupLocalTime();
setupOpeningLight();
setupSearchDemo();
setupCardSpotlight();
setupWorkFilter();
setupCopyEmail();
