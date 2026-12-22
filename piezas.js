// Piezas de osteosíntesis genéricas (no corresponden a ningún fabricante): geometría, mallas y sección en los cortes.
// Sistema local: origen en el punto de entrada, x hacia la punta, y hacia arriba. Todo en mm.
const PIEZAS = (() => {
  const TIPOS = {
    can: { n: 'Tornillo canulado 7,3', corto: 'Canulado', min: 50, max: 130, paso: 5, L: 95, color: [.25, .72, .78], ico: 'M4 9v6M6 12h14M13 9.500l1.500 5M16 9.500l1.500 5M19 10l1.500 4' },
    cor: { n: 'Tornillo cortical 4,5', corto: 'Cortical', min: 20, max: 90, paso: 5, L: 40, color: [.93, .76, .35], ico: 'M5 8v8M7 12h13M9 10l1 4M12 10l1 4M15 10l1 4M18 10l1 4' },
    agu: { n: 'Aguja guía 2,8', corto: 'Aguja', min: 50, max: 180, paso: 5, L: 95, color: [.82, .86, .9], ico: 'M3 12h16l3 0M17 10.500l4 1.500-4 1.500' },
    dhs: { n: 'Tornillo-placa 135°', corto: 'Placa 135°', min: 60, max: 130, paso: 5, L: 95, color: [.72, .76, .84], ico: 'M9 7L5 20M9 7l3 1L8 21l-3-1M10 9l10-6M7 14l5 1.500M6 18l5 1.500' }
  };
  const v = { sum: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], uni: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); } };
  const X = [1, 0, 0], q = Math.SQRT1_2, DIS = [-q, -q, 0], MED = [q, -q, 0]; // placa: dirección distal y dirección medial
  const cortical = (o, d, L) => ({ o, d, perf: [[-3.4, 0], [-3.4, 3], [-2.4, 4], [-.8, 4], [0, 2.2], [L - 2, 2.2], [L, .3]], rosca: [.5, L - 1.5, 1.6, 1.75] });
  function partes(t, L) {
    if (t === 'can') return [{ o: [0, 0, 0], d: X, perf: [[-4.6, 0], [-4.6, 3.6], [-3.6, 4.2], [-.6, 4.2], [0, 2.4], [L - 32, 2.4], [L - 31.9, 3.65], [L - 2.500, 3.65], [L, 1.2], [L, 0]], rosca: [L - 31.5, L - 2, 2.4, 2.75] }];
    if (t === 'cor') return [cortical([0, 0, 0], X, L)];
    if (t === 'agu') return [{ o: [0, 0, 0], d: X, perf: [[-45, 0], [-45, 1.4], [L - 5, 1.4], [L, .1]] }];
    return [{ o: [0, 0, 0], d: X, perf: [[-1, 0], [-1, 6.3], [36, 6.3], [36.1, 4], [L - 24, 4], [L - 23.9, 6.25], [L - 2, 6.25], [L, 3.5], [L, 0]], rosca: [L - 23.5, L - 1.5, 4, 3] },
      { caja: true, c: v.sum(DIS.map(x => x * 16), MED, -3), ax: [DIS, MED, [0, 0, 1]], h: [31, 3, 9.5] },
      ...[23, 38].map(k => cortical(v.sum(DIS.map(x => x * k), MED, -4), MED, 40))];
  }
  const memo = new Map(), de = p => { const k = p.t + p.L; if (!memo.has(k)) memo.set(k, partes(p.t, p.L)); return memo.get(k); };
  const base = p => [p.d, p.g, v.cruz(p.d, p.g)];
  const aMundo = (p, l, B = base(p)) => p.p.map((x, i) => x + B[0][i] * l[0] + B[1][i] * l[1] + B[2][i] * l[2]);
  const girarA = (p, d) => { p.d = v.uni(d); let g = v.sum(p.g, p.d, -v.dot(p.g, p.d)); if (Math.hypot(...g) < .05) g = v.cruz(p.d, Math.abs(p.d[0]) < .8 ? X : [0, 1, 0]); p.g = v.uni(g); };
  const punta = p => v.sum(p.p, p.d, p.L);
  const radio = (s, x) => { const P = s.perf; if (x < P[0][0] || x > P.at(-1)[0]) return 0; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [a, r] = P[i - 1], [b, R] = P[i]; return b === a ? Math.max(r, R) : r + (R - r) * (x - a) / (b - a); } return 0; };
  // Punto (coordenadas locales) dentro de la pieza
  function dentro(S, l) {
    for (const s of S) {
      if (s.caja) { const w = v.sum(l, s.c, -1); if (s.ax.every((a, i) => Math.abs(v.dot(a, w)) <= s.h[i])) return true; continue; }
      const a = l[0] - s.o[0], b = l[1] - s.o[1], c = l[2] - s.o[2], x = a * s.d[0] + b * s.d[1] + c * s.d[2], r2 = a * a + b * b + c * c - x * x;
      if (r2 < 41 && r2 <= radio(s, x) ** 2) return true;
    }
    return false;
  }
  // Extremos para calcular contornos y límites: segmentos [a, b, radio]
  const segmentos = p => { const B = base(p); return de(p).map(s => s.caja ? [aMundo(p, v.sum(s.c, s.ax[0], -s.h[0]), B), aMundo(p, v.sum(s.c, s.ax[0], s.h[0]), B), 9.5] : [aMundo(p, v.sum(s.o, s.d, s.perf[0][0]), B), aMundo(p, v.sum(s.o, s.d, s.perf.at(-1)[0]), B), s.rosca ? s.rosca[2] : 1.4]); };

  const mallas = new Map();
  function malla(p) {
    const k = p.t + p.L; if (mallas.has(k)) return mallas.get(k);
    const o = [], tri = (a, b, c) => { const n = v.uni(v.cruz(v.sum(b, a, -1), v.sum(c, a, -1))); o.push(...a, ...n, ...b, ...n, ...c, ...n); };
    for (const s of de(p)) {
      if (s.caja) {
        const P = (a, b, c) => { let r = s.c; [a, b, c].forEach((x, i) => r = v.sum(r, s.ax[i], x * s.h[i])); return r; }, c = .55, per = [[-1, -c], [-1, c], [-c, 1], [c, 1], [1, c], [1, -c], [c, -1], [-c, -1]]; // sección achaflanada
        const pt = (t, i) => P(t, per[i % 8][0], per[i % 8][1]);
        for (let i = 0; i < 8; i++) { tri(pt(-1, i), pt(1, i), pt(1, i + 1)); tri(pt(-1, i), pt(1, i + 1), pt(-1, i + 1)); tri(P(-1, 0, 0), pt(-1, i), pt(-1, i + 1)); tri(P(1, 0, 0), pt(1, i + 1), pt(1, i)); }
        continue;
      }
      const u = v.uni(v.cruz(s.d, Math.abs(s.d[2]) < .8 ? [0, 0, 1] : [0, 1, 0])), w = v.cruz(s.d, u), N = 22, xs = s.perf.map(a => [a[0], a[1]]);
      const R = s.rosca; let anillos = xs.map(([x, r]) => [x, () => r]);
      if (R) { const paso = R[3] / 7; anillos = anillos.filter(a => a[0] <= R[0] || a[0] >= R[1]); for (let x = R[0]; x <= R[1]; x += paso) anillos.push([x, j => { const f = ((x / R[3] - j / N) % 1 + 1) % 1, h = Math.max(0, 1 - Math.abs(f - .5) * 3.2), fuera = radio(s, x), nuc = Math.min(R[2], fuera), al = Math.min(1, (R[1] - x) / 3 + .2); return nuc + (fuera - nuc) * h * al; }]); anillos.sort((a, b) => a[0] - b[0]); }
      const pt = ([x, r], j) => { const a = j / N * 2 * Math.PI, z = r(j % N); return v.sum(v.sum(v.sum(s.o, s.d, x), u, Math.cos(a) * z), w, Math.sin(a) * z); };
      for (let i = 0; i + 1 < anillos.length; i++) for (let j = 0; j < N; j++) { const a = pt(anillos[i], j), b = pt(anillos[i + 1], j), c = pt(anillos[i + 1], j + 1), d = pt(anillos[i], j + 1); tri(a, b, c); tri(a, c, d); }
    }
    const m = new Float32Array(o); mallas.set(k, m); return m;
  }
  return { TIPOS, v, de, base, aMundo, girarA, punta, dentro, segmentos, malla };
})();
