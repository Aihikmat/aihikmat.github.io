/* ------------------------------------------------------------------
   Pattern engine
   All ornament on this site is generated as SVG from geometry:
   - starCross : star-and-cross tilework (Samarkand / Bukhara)
   - medallion : large tile rosette that draws itself (hero)
   - hazaragi  : counted-thread stitch bands (Hazaragi embroidery)
   - ikat      : abr / ikat lozenges with dyed-thread edge bleed (Bukhara)
   - suzani    : embroidered sun / flower medallion (Bukhara suzani)
   Colours come from CSS custom properties, so every pattern follows
   the day / night theme automatically.
------------------------------------------------------------------- */
(function () {
  const f = (n) => Math.round(n * 100) / 100;
  let counter = 0;
  const uid = (p) => `${p}-${++counter}`;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);

  /* {n/step} star polygon as an SVG path */
  function star(cx, cy, R, n = 8, step = 3, rot = -90) {
    const pts = [];
    for (let k = 0; k < n; k++) {
      const a = ((360 / n) * k + rot) * (Math.PI / 180);
      pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
    }
    const g = gcd(n, step);
    let d = "";
    for (let s = 0; s < g; s++) {
      let k = s;
      d += `M${f(pts[k][0])},${f(pts[k][1])}`;
      for (let i = 0; i < n / g; i++) {
        k = (k + step) % n;
        d += `L${f(pts[k][0])},${f(pts[k][1])}`;
      }
      d += "Z";
    }
    return d;
  }

  const svgWrap = (inner, attrs = "") =>
    `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" ${attrs}>${inner}</svg>`;

  /* ---------- Star-and-cross tilework ---------- */
  function starCross(o = {}) {
    const size = o.size || 90;
    const line = o.line || "var(--pat-line)";
    const gap = o.gap || "var(--pat-gap)";
    const bg = o.bg || "transparent";
    const fillStar = o.fillStar || "none";
    const fillRose = o.fillRose || "none";
    const w = o.width || 3;
    const id = uid("sc");
    const main = star(50, 50, 50, 8, 3);
    const rose = [[0, 0], [100, 0], [0, 100], [100, 100]]
      .map(([x, y]) => star(x, y, 22, 8, 2, -90 + 22.5))
      .join("");
    const inner = star(50, 50, 16, 8, 2, -90 + 22.5);
    const tile = `
      <rect width="100" height="100" style="fill:${bg}"/>
      <path d="${main}" style="fill:${fillStar};fill-rule:nonzero"/>
      <path d="${rose}" style="fill:${fillRose}"/>
      <g style="fill:none;stroke-linejoin:round">
        <path d="${main}${rose}${inner}" style="stroke:${line};stroke-width:${w}"/>
        <path d="${main}${rose}${inner}" style="stroke:${gap};stroke-width:${f(w / 3)}"/>
      </g>
      <circle cx="50" cy="50" r="5" style="fill:${line}"/>`;
    return svgWrap(
      `<defs><pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" viewBox="0 0 100 100">${tile}</pattern></defs>
       <rect width="100%" height="100%" fill="url(#${id})"/>`,
      'width="100%" height="100%" preserveAspectRatio="none"'
    );
  }

  /* ---------- Hero rosette (draws itself) ---------- */
  function medallion() {
    const c = 200;
    const layers = [
      { d: star(c, c, 190, 16, 6), cls: "m1" },
      { d: star(c, c, 150, 8, 3), cls: "m2" },
      { d: star(c, c, 150, 8, 3, -90 + 22.5), cls: "m2" },
      { d: star(c, c, 92, 8, 2, -90 + 22.5), cls: "m3" },
      { d: star(c, c, 52, 8, 3), cls: "m4" },
    ];
    let petals = "";
    for (let k = 0; k < 16; k++) {
      const a = (360 / 16) * k;
      petals += `<ellipse cx="${c}" cy="${c - 168}" rx="7" ry="15" transform="rotate(${a} ${c} ${c})" class="m-petal" pathLength="1"/>`;
    }
    const paths = layers
      .map((l, i) => `<path d="${l.d}" class="m-line ${l.cls}" pathLength="1" style="animation-delay:${i * 0.35}s"/>`)
      .join("");
    return svgWrap(
      `<circle cx="${c}" cy="${c}" r="196" class="m-ring" pathLength="1"/>
       <circle cx="${c}" cy="${c}" r="120" class="m-ring m-ring-2" pathLength="1"/>
       ${paths}${petals}
       <circle cx="${c}" cy="${c}" r="14" class="m-core"/>`,
      'viewBox="0 0 400 400" class="medallion"'
    );
  }

  /* ---------- Hazaragi counted-thread embroidery band ---------- */
  const HZ = { r: "var(--hz-red)", y: "var(--hz-yellow)", g: "var(--hz-green)", o: "var(--hz-orange)", w: "var(--hz-white)" };
  function hazaragiCell(x, y) {
    const W = 16, H = 11;
    if (y === 0 || y === H - 1) return "r";
    if ((y === 1 || y === H - 2) && x % 2 === 0) return null;
    const d = Math.abs(x - 7) + Math.abs(y - 5);
    if (x <= 13 && x >= 1) {
      if (d === 0) return "w";
      if (d === 1) return "g";
      if (d === 2) return "y";
      if (d === 4) return "r";
    }
    const xs = (x + 8) % W; // shifted column for the half-diamonds between motifs
    if (Math.abs(xs - 7) + Math.abs(y - 1) <= 2 && y >= 1) return "o";
    if (Math.abs(xs - 7) + Math.abs(y - 9) <= 2 && y <= 9) return "g";
    if (d === 6 && y > 1 && y < 9 && (x === 0 || x === 14 || x === 15)) return null;
    return null;
  }
  function hazaragi(o = {}) {
    const cell = o.cell || 4;
    const W = 16, H = 11;
    const id = uid("hz");
    let rects = "";
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const c = hazaragiCell(x, y);
        if (c) rects += `<rect x="${x * cell + 0.4}" y="${y * cell + 0.4}" width="${cell - 0.8}" height="${cell - 0.8}" rx="${cell * 0.18}" style="fill:${HZ[c]}"/>`;
      }
    const vertical = o.vertical;
    const pat = `<pattern id="${id}" width="${W * cell}" height="${H * cell}" patternUnits="userSpaceOnUse"${vertical ? ` patternTransform="rotate(90)"` : ""}>
        <rect width="${W * cell}" height="${H * cell}" style="fill:var(--hz-ground)"/>${rects}</pattern>`;
    return svgWrap(
      `<defs>${pat}</defs><rect width="100%" height="100%" fill="url(#${id})"/>`,
      `width="100%" height="100%"`
    );
  }

  /* ---------- Ikat / abr lozenges with thread bleed ---------- */
  function ikat(o = {}) {
    const h = o.height || 40;
    const id = uid("ik"), fid = uid("ikf");
    const s = h / 40;
    const tile = `
      <rect width="80" height="40" style="fill:var(--ik-ground)"/>
      <path d="M0,20 L20,2 L40,20 L20,38 Z M40,20 L60,2 L80,20 L60,38 Z" style="fill:var(--ik-a)"/>
      <path d="M8,20 L20,9 L32,20 L20,31 Z M48,20 L60,9 L72,20 L60,31 Z" style="fill:var(--ik-b)"/>
      <path d="M14,20 L20,14 L26,20 L20,26 Z" style="fill:var(--ik-c)"/>
      <path d="M54,20 L60,14 L66,20 L60,26 Z" style="fill:var(--ik-d)"/>
      <path d="M40,0 L46,6 L40,12 L34,6 Z M40,28 L46,34 L40,40 L34,34 Z" style="fill:var(--ik-c)"/>`;
    return svgWrap(
      `<defs>
         <filter id="${fid}" x="-5%" y="-5%" width="110%" height="110%">
           <feTurbulence type="fractalNoise" baseFrequency="0.9 0.025" numOctaves="2" seed="${o.seed || 3}" result="n"/>
           <feColorMatrix in="n" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="m"/>
           <feDisplacementMap in="SourceGraphic" in2="m" scale="${o.bleed || 7}" xChannelSelector="R" yChannelSelector="G"/>
         </filter>
         <pattern id="${id}" width="${80 * s}" height="${40 * s}" patternUnits="userSpaceOnUse" viewBox="0 0 80 40">${tile}</pattern>
       </defs>
       <rect width="100%" height="100%" fill="url(#${id})" filter="url(#${fid})"/>`,
      'width="100%" height="100%"'
    );
  }

  /* ---------- Suzani medallion ---------- */
  function suzaniInner(cx, cy, r) {
    let petals = "", dots = "";
    for (let k = 0; k < 8; k++) {
      const a = 45 * k;
      petals += `<ellipse cx="${cx}" cy="${f(cy - r * 0.62)}" rx="${f(r * 0.2)}" ry="${f(r * 0.36)}" transform="rotate(${a} ${cx} ${cy})" style="fill:var(--sz-petal)"/>`;
      dots += `<circle cx="${cx}" cy="${f(cy - r * 0.93)}" r="${f(r * 0.07)}" transform="rotate(${a + 22.5} ${cx} ${cy})" style="fill:var(--sz-dot)"/>`;
    }
    return `${petals}${dots}
      <circle cx="${cx}" cy="${cy}" r="${f(r * 0.36)}" style="fill:var(--sz-core)"/>
      <circle cx="${cx}" cy="${cy}" r="${f(r * 0.2)}" style="fill:var(--sz-petal)"/>
      <circle cx="${cx}" cy="${cy}" r="${f(r * 0.08)}" style="fill:var(--sz-core)"/>`;
  }
  function suzani() {
    return svgWrap(suzaniInner(50, 50, 48), 'viewBox="0 0 100 100" class="suzani"');
  }
  function suzaniField(o = {}) {
    const size = o.size || 110;
    const id = uid("sz");
    const tile = `<rect width="100" height="100" style="fill:var(--sz-ground)"/>
      ${suzaniInner(50, 50, 34)}
      ${[[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => suzaniInner(x, y, 18)).join("")}`;
    return svgWrap(
      `<defs><pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" viewBox="0 0 100 100">${tile}</pattern></defs>
       <rect width="100%" height="100%" fill="url(#${id})"/>`,
      'width="100%" height="100%"'
    );
  }

  /* ---------- Mount: <div data-pattern="..."> ---------- */
  const makers = {
    star: (el) => starCross({ size: +el.dataset.size || undefined }),
    "star-tile": (el) =>
      starCross({
        size: +el.dataset.size || 120,
        bg: "var(--tile-bg)",
        fillStar: "var(--tile-star)",
        fillRose: "var(--tile-rose)",
        line: "var(--tile-line)",
        gap: "var(--tile-bg)",
        width: 4,
      }),
    medallion: () => medallion(),
    hazaragi: (el) => hazaragi({ cell: +el.dataset.cell || 4, vertical: el.dataset.vertical === "true" }),
    ikat: (el) => ikat({ height: +el.dataset.height || 40, seed: +el.dataset.seed || 3, bleed: +el.dataset.bleed || 7 }),
    suzani: () => suzani(),
    "suzani-field": (el) => suzaniField({ size: +el.dataset.size || 110 }),
  };

  function mountPatterns(root = document) {
    root.querySelectorAll("[data-pattern]").forEach((el) => {
      const make = makers[el.dataset.pattern];
      if (make) el.innerHTML = make(el);
    });
  }

  window.Patterns = { mountPatterns, star, starCross, hazaragi, ikat, suzani, medallion };
})();
