/* ------------------------------------------------------------------
   AI motifs
   - neuralRosette : a 12-fold girih rosette whose vertices are network
                     nodes; signals travel along the tile lines
   - terminal      : an agent run streaming into a terminal card
   - pipeline      : pulses moving through the agent build loop
   - chat          : a scripted "ask my agent" demo (no model behind it)
------------------------------------------------------------------- */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const S = (n, a, p) => {
    const e = document.createElementNS(NS, n);
    for (const k in a) e.setAttribute(k, a[k]);
    if (p) p.appendChild(e);
    return e;
  };
  const whenVisible = (el, onIn, onOut) => {
    if (!("IntersectionObserver" in window)) return onIn();
    new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? onIn() : onOut && onOut())), { threshold: 0.05 }).observe(el);
  };

  /* ================= Neural girih rosette ================= */
  function neuralRosette(host) {
    const c = 220;
    const svg = S("svg", { viewBox: "0 0 440 440", class: "neural", "aria-hidden": "true" }, host);
    const ring = (n, R, rot) =>
      [...Array(n)].map((_, k) => {
        const a = ((360 / n) * k + rot) * (Math.PI / 180);
        return { x: c + R * Math.cos(a), y: c + R * Math.sin(a) };
      });
    const O = ring(12, 186, -90), M = ring(12, 116, -75), I = ring(6, 58, -90), C = { x: c, y: c };
    const nodes = [...O, ...M, ...I, C];
    const id = (p) => nodes.indexOf(p);

    // decorative tile layer (girih petals)
    const deco = S("g", { class: "nn-deco" }, svg);
    const star = window.Patterns.star;
    S("path", { d: star(c, c, 186, 12, 5), class: "nn-petal" }, deco);
    S("path", { d: star(c, c, 116, 12, 5, -75), class: "nn-petal nn-petal-2" }, deco);
    S("circle", { cx: c, cy: c, r: 206, class: "nn-ring" }, deco);
    S("circle", { cx: c, cy: c, r: 150, class: "nn-ring nn-ring-dash" }, deco);

    // edges
    const E = new Map();
    const add = (a, b) => {
      const k = Math.min(a, b) + "-" + Math.max(a, b);
      if (a !== b && !E.has(k)) E.set(k, [a, b]);
    };
    for (let i = 0; i < 12; i++) {
      add(id(O[i]), id(O[(i + 5) % 12]));
      add(id(M[i]), id(M[(i + 5) % 12]));
      add(id(O[i]), id(M[i]));
      add(id(O[i]), id(M[(i + 11) % 12]));
      add(id(M[i]), id(I[Math.floor(i / 2)]));
    }
    for (let j = 0; j < 6; j++) {
      add(id(I[j]), id(C));
      add(id(I[j]), id(I[(j + 1) % 6]));
    }
    const edges = [...E.values()];
    const gEdges = S("g", { class: "nn-edges" }, svg);
    edges.forEach(([a, b], i) => {
      const l = S("line", { x1: nodes[a].x, y1: nodes[a].y, x2: nodes[b].x, y2: nodes[b].y, pathLength: 1, class: "nn-edge" }, gEdges);
      l.style.animationDelay = (i * 0.012).toFixed(3) + "s";
    });

    // nodes
    const gNodes = S("g", { class: "nn-nodes" }, svg);
    const els = nodes.map((p, i) => {
      const r = i === nodes.length - 1 ? 22 : i >= 24 ? 6.5 : i >= 12 ? 4 : 5;
      const n = S("circle", { cx: p.x, cy: p.y, r, class: "nn-node" + (i === nodes.length - 1 ? " nn-core" : "") }, gNodes);
      n.style.animationDelay = (0.6 + i * 0.02).toFixed(2) + "s";
      return n;
    });
    S("text", { x: c, y: c + 4.5, class: "nn-core-label", "text-anchor": "middle" }, svg).textContent = "LLM";

    // labels on six outer nodes
    const labels = ["Planner", "Tools", "Memory", "RAG", "Evals", "MCP"];
    labels.forEach((t, k) => {
      const i = k * 2, a = ((360 / 12) * i - 90) * (Math.PI / 180);
      const x = c + 210 * Math.cos(a), y = c + 210 * Math.sin(a) + 4;
      const anchor = Math.abs(Math.cos(a)) < 0.2 ? "middle" : Math.cos(a) > 0 ? "start" : "end";
      S("text", { x, y, class: "nn-label", "text-anchor": anchor }, svg).textContent = t;
    });

    if (RM) return;

    // signals
    const gP = S("g", { class: "nn-pulses" }, svg);
    let pulses = [], running = false, last = 0, spawnAcc = 0;
    function spawn() {
      // bias: signals flow toward or away from the core
      const [a, b] = edges[(Math.random() * edges.length) | 0];
      const inward = Math.random() < 0.55;
      const da = Math.hypot(nodes[a].x - c, nodes[a].y - c), db = Math.hypot(nodes[b].x - c, nodes[b].y - c);
      const [from, to] = (da > db) === inward ? [a, b] : [b, a];
      const dot = S("circle", { r: 2.6, class: "nn-pulse" }, gP);
      pulses.push({ from, to, t: 0, dur: 700 + Math.random() * 700, dot });
    }
    function frame(ts) {
      if (!running) return;
      const dt = last ? Math.min(ts - last, 50) : 16;
      last = ts;
      spawnAcc += dt;
      while (spawnAcc > 120) { spawn(); spawnAcc -= 120; }
      pulses = pulses.filter((p) => {
        p.t += dt / p.dur;
        const A = nodes[p.from], B = nodes[p.to];
        if (p.t >= 1) {
          p.dot.remove();
          const n = els[p.to];
          n.classList.add("hot");
          clearTimeout(n._t);
          n._t = setTimeout(() => n.classList.remove("hot"), 260);
          return false;
        }
        const e = p.t < 0.5 ? 2 * p.t * p.t : 1 - Math.pow(-2 * p.t + 2, 2) / 2;
        p.dot.setAttribute("cx", (A.x + (B.x - A.x) * e).toFixed(1));
        p.dot.setAttribute("cy", (A.y + (B.y - A.y) * e).toFixed(1));
        return true;
      });
      requestAnimationFrame(frame);
    }
    setTimeout(() => {
      whenVisible(host, () => { if (!running) { running = true; last = 0; requestAnimationFrame(frame); } }, () => (running = false));
    }, 1800);
  }

  /* ================= Streaming terminal ================= */
  const RUN = [
    ["cmd", '$ agent run --goal "why did CI fail on #482?"'],
    ["dim", "→ plan  3 steps · temperature 0.2"],
    ["ok", "✓ tool  github.get_logs(run=4812)        142 ms"],
    ["ok", "✓ tool  rag.search(\"flaky test runbook\")  4 chunks"],
    ["ok", "✓ eval  faithfulness 0.94 · citations 4/4"],
    ["acc", "✓ done  3.2 s · 1,284 tokens · €0.004"],
  ];
  function terminal(host) {
    const body = host.querySelector(".term-body");
    if (!body) return;
    if (RM) {
      body.innerHTML = RUN.map(([c, t]) => `<div class="tl ${c}">${t}</div>`).join("");
      return;
    }
    let started = false;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    async function play() {
      for (;;) {
        body.innerHTML = "";
        for (const [cls, text] of RUN) {
          const line = document.createElement("div");
          line.className = "tl " + cls;
          body.appendChild(line);
          const step = cls === "cmd" ? 1 : 3;
          for (let i = 0; i <= text.length; i += step) {
            line.textContent = text.slice(0, i);
            await sleep(cls === "cmd" ? 32 : 9);
          }
          line.textContent = text;
          await sleep(cls === "cmd" ? 450 : 320);
        }
        await sleep(4200);
      }
    }
    whenVisible(host, () => { if (!started) { started = true; play(); } });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-neural]").forEach(neuralRosette);
    document.querySelectorAll("[data-terminal]").forEach(terminal);
    document.querySelectorAll("[data-star-icon]").forEach((el) => {
      const svg = S("svg", { viewBox: "0 0 60 60", "aria-hidden": "true" }, el);
      S("path", { d: window.Patterns.star(30, 30, 28, 8, 3), class: "si-a" }, svg);
      S("path", { d: window.Patterns.star(30, 30, 16, 8, 2, -67.5), class: "si-b" }, svg);
      S("circle", { cx: 30, cy: 30, r: 4, class: "si-c" }, svg);
    });
  });
})();
