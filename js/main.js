(function () {
  const root = document.documentElement;

  /* Theme: day (sand & turquoise) / night (lapis & gold) */
  function storedTheme() {
    try { return localStorage.getItem("theme"); } catch (e) { return null; }
  }
  function setTheme(t) {
    root.dataset.theme = t;
    try { localStorage.setItem("theme", t); } catch (e) {}
    const btn = document.querySelector(".theme-toggle");
    if (btn) {
      btn.setAttribute("aria-pressed", t === "night");
      btn.querySelector(".theme-label").textContent = t === "night" ? "Night" : "Day";
    }
  }
  const initial =
    storedTheme() ||
    (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day");
  setTheme(initial);

  document.addEventListener("DOMContentLoaded", () => {
    setTheme(root.dataset.theme);
    window.Patterns.mountPatterns();

    const btn = document.querySelector(".theme-toggle");
    if (btn) btn.addEventListener("click", () => setTheme(root.dataset.theme === "night" ? "day" : "night"));

    /* Mobile nav */
    const navBtn = document.querySelector(".nav-toggle");
    const nav = document.querySelector(".site-nav");
    if (navBtn && nav) {
      navBtn.addEventListener("click", () => {
        const open = nav.classList.toggle("open");
        navBtn.setAttribute("aria-expanded", open);
      });
      nav.querySelectorAll("a").forEach((a) =>
        a.addEventListener("click", () => {
          nav.classList.remove("open");
          navBtn.setAttribute("aria-expanded", "false");
        })
      );
    }

    /* Year */
    document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));

    /* Reveal on scroll */
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const items = document.querySelectorAll(".reveal");
    if (reduce || !("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("in"));
    } else {
      const io = new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add("in");
              io.unobserve(e.target);
            }
          }),
        { threshold: 0.12 }
      );
      items.forEach((el) => io.observe(el));
    }
  });
})();
