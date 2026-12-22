// Piezas de osteosíntesis genéricas y prótesis de cadera (no corresponden a ningún fabricante): geometría, mallas y sección en los cortes.
// Sistema local: origen en el punto de entrada, x hacia la punta, y hacia arriba. Todo en mm.
const PIEZAS = (() => {
  const TIPOS = {
    can: { n: 'Tornillo canulado 7,3', corto: 'Canulado', min: 50, max: 130, paso: 5, L: 95, color: [.25, .72, .78], ico: 'M4 9v6M6 12h14M13 9.500l1.500 5M16 9.500l1.500 5M19 10l1.500 4' },
    cor: { n: 'Tornillo cortical 4,5', corto: 'Cortical', min: 20, max: 90, paso: 5, L: 40, color: [.93, .76, .35], ico: 'M5 8v8M7 12h13M9 10l1 4M12 10l1 4M15 10l1 4M18 10l1 4' },
    agu: { n: 'Aguja guía 2,8', corto: 'Aguja', min: 50, max: 180, paso: 5, L: 95, color: [.82, .86, .9], ico: 'M3 12h16l3 0M17 10.500l4 1.500-4 1.500' },
    dhs: { n: 'Tornillo-placa 135°', corto: 'Placa 135°', min: 60, max: 130, paso: 5, L: 95, color: [.72, .76, .84], ico: 'M9 7L5 20M9 7l3 1L8 21l-3-1M10 9l10-6M7 14l5 1.500M6 18l5 1.500' }
  ,
    rec: { n: 'Placa recta', corto: 'Placa recta', min: 3, max: 8, paso: 1, L: 5, talla: true, color: [.72, .76, .84], ico: 'M9 3h6v18H9zM12 6.500v.1M12 10v.1M12 14v.1M12 17.500v.1' },
    cla: { n: 'Clavo', corto: 'Clavo', min: 60, max: 100, paso: 5, L: 80, color: [.45, .8, .58], ico: 'M9 3h4l-.500 18h-2.500zM7 13l12-8M8 18h6' },
    hem: { n: 'Cabeza parcial', corto: 'C. parcial', min: 38, max: 60, paso: 1, L: 44, talla: true, color: [.86, .7, .78], ico: 'M12 4a8 8 0 100 16 8 8 0 000-16zM9 17l3-5 3 5' },
    vas: { n: 'Vástago', corto: 'Vástago', min: 1, max: 12, paso: 1, L: 6, talla: true, color: [.74, .77, .82], ico: 'M8 4a3 3 0 106 0 3 3 0 00-6 0M12 7l2 3M10 10l6-1c1 4 0 8-1.500 12h-1.500C12 17 11 13 10 10z' },
    cot: { n: 'Cotilo', corto: 'Cotilo', min: 42, max: 66, paso: 2, L: 50, talla: true, color: [.45, .68, .9], ico: 'M4 15a8 8 0 0116 0zM8 15a4 4 0 018 0' }
  };
  const BLOQUES = { fx: ['can', 'cor', 'agu', 'dhs', 'rec', 'cla'], pr: ['vas', 'cot', 'hem'] }, CLA = 150, X0 = 50; // clavo: longitud y altura del tornillo cefálico
  const nombre = p => p.t === 'rec' ? `Placa recta de ${p.L} orificios` : p.t === 'cla' ? `Clavo ${CLA} mm, tornillo ${p.L + 22} mm` : p.t === 'hem' ? `Cabeza parcial ${p.L} mm` : p.t === 'vas' ? `Vástago talla ${p.L}` : p.t === 'cot' ? `Cotilo ${p.L} mm` : `${TIPOS[p.t].n} × ${p.L} mm`;
  const lon = p => p.t === 'vas' ? 70 + 5 * p.L : p.t === 'cot' || p.t === 'hem' ? p.L / 2 : p.t === 'cla' ? CLA : p.t === 'rec' ? 36 : p.L; // del origen a la punta
  // Vástago: x baja por el eje del fémur, y va hacia dentro (medial). Ángulo cervicodiafisario de 130° y cabeza de 32 mm.
  const CUE = [-.6428, .766, 0], RC = 16, offset = t => 34 + 2 * t, centroCabeza = p => { const o = offset(p.L); return aMundo(p, [-o * .8391, o, 0]); };
  const cefalico = p => aMundo(p, [X0 + CUE[0] * p.L, CUE[1] * p.L, 0]); // punta del tornillo cefálico del clavo
  const cuello = p => 17 * (.8 + .04 * p.L), reseccion = (p, alto = 0) => { const B = base(p), w = i => [0, 1, 2].map(j => B[0][j] * CUE[0] + B[1][j] * CUE[1])[i]; return { p: aMundo(p, CUE.map(x => x * (cuello(p) + alto))), n: [w(0), w(1), w(2)], o: [...p.p], m: [...p.g] }; };
  const v = { sum: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], uni: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); } };
  const X = [1, 0, 0], q = Math.SQRT1_2, DIS = [-q, -q, 0], MED = [q, -q, 0]; // placa: dirección distal y dirección medial
  const cortical = (o, d, L) => ({ o, d, perf: [[-3.4, 0], [-3.4, 3], [-2.4, 4], [-.8, 4], [0, 2.2], [L - 2, 2.2], [L, .3]], rosca: [.5, L - 1.5, 1.6, 1.75] });
  function partes(t, L) {
    if (t === 'can') return [{ o: [0, 0, 0], d: X, perf: [[-4.6, 0], [-4.6, 3.6], [-3.6, 4.2], [-.6, 4.2], [0, 2.4], [L - 32, 2.4], [L - 31.9, 3.65], [L - 2.500, 3.65], [L, 1.2], [L, 0]], rosca: [L - 31.5, L - 2, 2.4, 2.75] }];
    if (t === 'cor') return [cortical([0, 0, 0], X, L)];
    if (t === 'vas') {
      const k = .8 + .04 * L, l = 70 + 5 * L, c = offset(L) / .766, h = 5 + .18 * L, esf = Array.from({ length: 15 }, (_, i) => { const a = Math.PI * (1 - i / 14); return [c + RC * Math.cos(a), RC * Math.sin(a)]; });
      return [{ loft: [[-17, 1, 4, 3.500], [-14, 1, 6, 5], [0, 6 * k, 15 * k, 7 * k], [18, 3 * k, 11 * k, 6.8 * k], [45, .5, h + .8, h], [l * .75, 0, h, h - .4], [l - 7, 0, 5, 4.8], [l, 0, 1.5, 1.5]] },
        { o: [0, 0, 0], d: CUE, perf: [[8, 0], [8, 7.5], [20, 6.5], [c - 10, 6]], r: 1.4 }, { o: [0, 0, 0], d: CUE, perf: esf, esfera: true }];
    }
    if (t === 'rec') return [{ caja: true, c: [-2, 0, 0], ax: [[0, 1, 0], X, [0, 0, 1]], h: [8 * L, 2, 6] }, ...Array.from({ length: L }, (_, i) => cortical([-1.5, (i - (L - 1) / 2) * 16, 0], X, 36))];
    if (t === 'cla') return [{ o: [0, 0, 0], d: X, perf: [[0, 0], [0, 7.5], [58, 7.5], [76, 5], [CLA - 4, 5], [CLA, 2.5], [CLA, 0]], r: 5 }, { o: [X0, 0, 0], d: CUE, perf: [[-22, 0], [-22, 5], [L - 26, 5], [L - 2, 5.2], [L, 2.5], [L, 0]], rosca: [L - 25, L - 2, 3.6, 3] }, cortical([CLA - 22, -19, 0], [0, 1, 0], 38)];
    if (t === 'hem') { const r = L / 2; return [{ o: [0, 0, 0], d: X, perf: [[-r * .55, 0], ...Array.from({ length: 16 }, (_, i) => { const a = Math.PI * (1 - (.315 + .685 * i / 15)); return [r * Math.cos(a), r * Math.sin(a)]; })], esfera: true, c0: true, R: r }]; }
    if (t === 'cot') return [{ casq: [L / 2, 17] }];
    if (t === 'agu') return [{ o: [0, 0, 0], d: X, perf: [[-45, 0], [-45, 1.4], [L - 5, 1.4], [L, .1]] }];
    return [{ o: [0, 0, 0], d: X, perf: [[-1, 0], [-1, 6.3], [36, 6.3], [36.1, 4], [L - 24, 4], [L - 23.9, 6.25], [L - 2, 6.25], [L, 3.5], [L, 0]], rosca: [L - 23.5, L - 1.5, 4, 3] },
      { caja: true, c: v.sum(DIS.map(x => x * 33), MED, -3), ax: [DIS, MED, [0, 0, 1]], h: [48, 3, 9.5] },
      ...[24, 40, 56, 72].map(k => cortical(v.sum(DIS.map(x => x * k), MED, -4), MED, 40))];
  }
  const memo = new Map(), de = p => { const k = p.t + p.L; if (!memo.has(k)) memo.set(k, partes(p.t, p.L)); return memo.get(k); };
  const base = p => [p.d, p.g, v.cruz(p.d, p.g)];
  const aMundo = (p, l, B = base(p)) => p.p.map((x, i) => x + B[0][i] * l[0] + B[1][i] * l[1] + B[2][i] * l[2]);
  const girarA = (p, d) => { p.d = v.uni(d); let g = v.sum(p.g, p.d, -v.dot(p.g, p.d)); if (Math.hypot(...g) < .05) g = v.cruz(p.d, Math.abs(p.d[0]) < .8 ? X : [0, 1, 0]); p.g = v.uni(g); };
  const punta = p => v.sum(p.p, p.d, lon(p));
  const radio = (s, x) => { const P = s.perf; if (x < P[0][0] || x > P.at(-1)[0]) return 0; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [a, r] = P[i - 1], [b, R] = P[i]; return b === a ? Math.max(r, R) : r + (R - r) * (x - a) / (b - a); } return 0; };
  const seccionLoft = (F, x) => { if (x < F[0][0] || x > F.at(-1)[0]) return null; let i = 1; while (x > F[i][0]) i++; const a = F[i - 1], b = F[i], t = (x - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t); };
  // Puntos de la superficie del vástago entre dos alturas, para comprobar si se sale del hueso
  const superficie = (p, x0) => { const F = de(p)[0].loft, B = base(p), o = []; for (let x = x0; x < lon(p) - 3; x += 4) { const c = seccionLoft(F, x); for (let j = 0; j < 12; j++) { const a = j / 6 * Math.PI, C = Math.cos(a), S = Math.sin(a), k = (Math.abs(C) ** 3 + Math.abs(S) ** 3) ** (-1 / 3); o.push(aMundo(p, [x, c[0] + C * k * c[1], S * k * c[2]], B)); } } return o; };
  // Punto (coordenadas locales) dentro de la pieza
  function dentro(S, l) {
    for (const s of S) {
      if (s.casq) { const r = l[0] ** 2 + l[1] ** 2 + l[2] ** 2; if (l[0] >= 0 && r <= s.casq[0] ** 2 && r >= s.casq[1] ** 2) return true; continue; }
      if (s.loft) { const c = seccionLoft(s.loft, l[0]); if (c && Math.abs((l[1] - c[0]) / c[1]) ** 3 + Math.abs(l[2] / c[2]) ** 3 <= 1) return true; continue; }
      if (s.caja) { const w = v.sum(l, s.c, -1); if (s.ax.every((a, i) => Math.abs(v.dot(a, w)) <= s.h[i])) return true; continue; }
      const a = l[0] - s.o[0], b = l[1] - s.o[1], c = l[2] - s.o[2], x = a * s.d[0] + b * s.d[1] + c * s.d[2], r2 = a * a + b * b + c * c - x * x;
      if (r2 < 910 && r2 <= radio(s, x) ** 2) return true;
    }
    return false;
  }
  // Extremos para calcular contornos y límites: segmentos [a, b, radio]
  const segmentos = p => { const B = base(p); return de(p).map(s => s.casq ? [p.p, punta(p), s.casq[0], true] : s.loft ? [aMundo(p, [-15, 1, 0], B), punta(p), 7.5] : s.c0 ? [p.p, p.p, s.R] : s.esfera ? [centroCabeza(p), centroCabeza(p), RC] : s.caja ? [aMundo(p, v.sum(s.c, s.ax[0], -s.h[0]), B), aMundo(p, v.sum(s.c, s.ax[0], s.h[0]), B), 9.5] : [aMundo(p, v.sum(s.o, s.d, s.perf[0][0]), B), aMundo(p, v.sum(s.o, s.d, s.perf.at(-1)[0]), B), s.rosca ? s.rosca[2] : s.r === 5 ? 6 : s.r === 1.4 ? 6.5 : 1.4]); };

  const mallas = new Map();
  function malla(p) {
    const k = p.t + p.L; if (mallas.has(k)) return mallas.get(k);
    const o = [], tri = (a, b, c) => { const n = v.uni(v.cruz(v.sum(b, a, -1), v.sum(c, a, -1))); o.push(...a, ...n, ...b, ...n, ...c, ...n); };
    for (const s of de(p)) {
      if (s.loft) {
        const F = [], N = 28; for (let i = 0; i + 1 < s.loft.length; i++) for (let k = 0; k < 6; k++) F.push(s.loft[i][0] + (s.loft[i + 1][0] - s.loft[i][0]) * k / 6); F.push(s.loft.at(-1)[0]);
        const A = F.map(x => { const c = seccionLoft(s.loft, x); return Array.from({ length: N + 1 }, (_, j) => { const a = j / N * 2 * Math.PI, C = Math.cos(a), S = Math.sin(a), k = (Math.abs(C) ** 3 + Math.abs(S) ** 3) ** (-1 / 3); return [x, c[0] + C * k * c[1], S * k * c[2]]; }); });
        for (let i = 0; i + 1 < A.length; i++) for (let j = 0; j < N; j++) { tri(A[i][j], A[i + 1][j], A[i + 1][j + 1]); tri(A[i][j], A[i + 1][j + 1], A[i][j + 1]); }
        for (const f of [A[0], A.at(-1)]) for (let j = 1; j + 1 < N; j++) tri(f[0], f[j], f[j + 1]); continue;
      }
      if (s.casq) {
        const [R, r] = s.casq, M = 14, N = 40, P = []; for (let i = 0; i <= M; i++) P.push([R * Math.sin(i / M * Math.PI / 2), R * Math.cos(i / M * Math.PI / 2)]); for (let i = M; i >= 0; i--) P.push([r * Math.sin(i / M * Math.PI / 2), r * Math.cos(i / M * Math.PI / 2)]); P.push(P[0]);
        const q = ([x, y], j) => { const a = j / N * 2 * Math.PI; return [x, y * Math.cos(a), y * Math.sin(a)]; };
        for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < N; j++) { const a = q(P[i], j), b = q(P[i + 1], j), c = q(P[i + 1], j + 1), d = q(P[i], j + 1); tri(a, b, c); tri(a, c, d); } continue;
      }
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
  return { TIPOS, BLOQUES, CUE, cefalico, cuello, nombre, lon, offset, centroCabeza, reseccion, superficie, v, de, base, aMundo, girarA, punta, dentro, segmentos, malla };
})();
