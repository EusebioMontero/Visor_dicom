// Tórax sintético: genera una TAC y su radiografía para probar el visor sin datos de nadie.
const MANIQUI = (() => {
  let sem = 7; const az = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
  const caps = []; // vasos pulmonares: cápsulas [x1,y1,z1,x2,y2,z2,r]
  const rama = (x, y, z, a, b, l, r, n) => {
    const X = x + Math.cos(b) * Math.cos(a) * l, Y = y + Math.sin(a) * l * .8, Z = z + Math.sin(b) * l;
    caps.push([x, y, z, X, Y, Z, r]);
    if (n) for (let i = 0; i < 2; i++) rama(X, Y, Z, a + (az() - .5) * 1.5, b + (az() - .5) * 1.5 + (i ? .35 : -.35), l * (.7 + az() * .2), r * .7, n - 1);
  };
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) rama(s * 34, 8, 8, (az() - .5) * 1.8, (s < 0 ? Math.PI : 0) + (i - 2.5) * .5 * s, 30, 4.2, 4);
  const el = (x, y, z, a, b, c, h, solo) => ({ x, y, z, a, b, c, h, solo });

  // Pinta un corte axial en z (mm). x hacia la izquierda del paciente, y hacia la espalda, z hacia la cabeza.
  function corte(z, nx, ny, sx, sy, d) {
    d.fill(-1000);
    const X0 = -nx * sx / 2, Y0 = -ny * sy / 2;
    const elipse = (e) => {
      const k = 1 - ((z - e.z) / e.c) ** 2; if (k <= 0) return;
      const q = Math.sqrt(k), A = e.a * q, B = e.b * q;
      const y0 = Math.max(0, Math.ceil((e.y - B - Y0) / sy - .5)), y1 = Math.min(ny - 1, Math.floor((e.y + B - Y0) / sy - .5));
      for (let j = y0; j <= y1; j++) {
        const w = A * Math.sqrt(Math.max(0, 1 - ((Y0 + (j + .5) * sy - e.y) / B) ** 2));
        const x0 = Math.max(0, Math.ceil((e.x - w - X0) / sx - .5)), x1 = Math.min(nx - 1, Math.floor((e.x + w - X0) / sx - .5));
        for (let i = x0, o = j * nx + x0; i <= x1; i++, o++) if (!e.solo || d[o] < e.solo) d[o] = e.h;
      }
    };
    const disco = (x, y, a, b, h, solo) => elipse(el(x, y, z, a, b, 1, h, solo));
    const hombro = Math.max(0, Math.min(1, (z - 85) / 65)), cuello = Math.max(0, (z - 128) / 22);
    const ax = 168 + hombro * 18 - cuello ** 2 * 60, ay = 112 - hombro * 22;
    disco(0, 0, ax, ay, -95); disco(0, 1, ax - 13, ay - 12, 48);
    // pulmones, con las cúpulas del diafragma encima
    elipse(el(-68, 4, -8, 58, 80, 138, -860)); elipse(el(70, 6, -10, 56, 78, 136, -860));
    for (const c of caps) {
      const [x1, y1, z1, x2, y2, z2, r] = c; if (z < Math.min(z1, z2) - r || z > Math.max(z1, z2) + r) continue;
      const dz = z2 - z1, t0 = Math.abs(dz) < .5 ? 0 : Math.max(0, Math.min(1, (z - r - z1) / dz)), t1 = Math.abs(dz) < .5 ? 1 : Math.max(0, Math.min(1, (z + r - z1) / dz)), n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * Math.abs(t1 - t0) / (r * .6)));
      for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n, q = r * r - (z - z1 - dz * t) ** 2; if (q > 0) disco(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, Math.sqrt(q), Math.sqrt(q), 60, -500); }
    }
    elipse(el(-74, 0, -140, 84, 92, 84, 112)); elipse(el(76, 14, -156, 74, 84, 84, 95));
    elipse(el(66, -18, -122, 34, 34, 30, 20)); elipse(el(64, -38, -112, 24, 16, 17, -950));
    disco(0, -8, 25, 58, 42); // mediastino
    elipse(el(24, -26, -42, 58, 46, 50, 52)); elipse(el(38, -24, -48, 32, 27, 32, 165)); elipse(el(-14, -26, -34, 26, 27, 34, 150));
    if (z < 48) disco(20, 40, 11.5, 11.5, 175); // aorta descendente
    if (z > -10 && z < 48) disco(-12 + z * .1, -20, 14, 14, 180);
    if (z >= 34) { const k = 1 - ((z - 48) / 14) ** 2; if (k > 0) for (let i = 0; i <= 24; i++) { const t = i / 24; disco(-8 + 28 * t, -20 + 60 * t, 11 * Math.sqrt(k), 11 * Math.sqrt(k), 178); } }
    if (z > 5 && z < 52) disco(-30, -12, 8.5, 9, 140); // cava
    if (z > 20) disco(0, 14, 8.5, 8, -980); else if (z > -25) for (const s of [-1, 1]) disco(s * (6 + (20 - z) * .75), 14, 6, 5.5, -970, 200);
    disco(3, 31, 5, 4, 30);
    // columna: cuerpos de 21 mm y discos de 5 mm
    const f = ((z + 400) % 26), hueso = f < 21, cur = 58 + 8 * Math.cos(z / 95);
    disco(0, cur, 17, 14, hueso ? 620 : 85); if (hueso) disco(0, cur, 15, 12, 210);
    if (hueso && f > 6) { for (const s of [-1, 1]) { disco(s * 13, cur + 17, 5, 9, 560); disco(s * 27, cur + 21, 15, 4.5, 480); } }
    if (f > 3 && f < 17) disco(0, cur + 36, 3, 13, 520);
    disco(0, cur + 21, 9, 8, 28);
    // costillas: anillos inclinados
    for (let i = 0; i < 11; i++) {
      const zp = 118 - i * 26, R = Math.min(1, .62 + i * .1) * (i > 8 ? 1 : 1), ca = 137 * R, cb = 97 * Math.min(1, .72 + i * .07), alto = 6.2;
      if (z > zp + alto || z < zp - 72 - alto) continue;
      for (let k = 0; k < 220; k++) {
        const th = k / 220 * Math.PI, y = Math.cos(th); if (i > 7 && y < -.1 - (10 - i) * .2) continue;
        const zc = zp - (1 - y) * 36, dz = (z - zc) / alto; if (Math.abs(dz) >= 1) continue;
        const cart = y < -.72, w = 5.2 * Math.sqrt(1 - dz * dz);
        for (const s of [-1, 1]) { const x = s * Math.sin(th) * ca, yy = y * cb - 2; if (Math.abs(x) < 17) continue; disco(x, yy, w, w * .8, cart ? 130 : 640); if (!cart && w > 2.6) disco(x, yy, w * .5, w * .38, 260, 641); }
      }
    }
    if (z > -40 && z < 92) { disco(0, -96, 15, 5.5, 480); disco(0, -96, 12, 3, 190); }
    for (const s of [-1, 1]) { // clavículas y escápulas
      for (let i = 0; i <= 60; i++) { const t = i / 60, zc = 98 + 22 * t, q = 1 - ((z - zc) / 6) ** 2; if (q > 0) disco(s * (16 + 116 * t), -76 + 26 * Math.sin(t * 3) + 34 * t, 5 * Math.sqrt(q), 5 * Math.sqrt(q), 600); }
      if (z > 5 && z < 118) { const t = (z - 5) / 113; for (let i = 0; i <= 14; i++) disco(s * (84 + 34 * t + (i - 7) * 4 * (.3 + t * .7)), 88 - 10 * t - i * 1.7, 3, 2.6, 540, 639); }
    }
    elipse(el(-86, -8, 44, 8, 7.5, 8.5, 38)); // nódulo de prueba
    return d;
  }

  const ds = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { vr: DICOM.DIC[k][0], v: String(v) }]));
  const base = { '00100010': 'Maniquí^Tórax', '00100020': 'DEMO-001', '00080020': '20261222', '00081030': 'Tórax sintético de ejemplo', '00080070': 'Generado por el visor', '00280002': 1, '00280004': 'MONOCHROME2', '00280100': 16, '00280101': 16, '00180015': 'CHEST' };

  async function tac(avance) {
    const n = 100, nx = 256, sx = 1.5, dz = 3, img = [], cs = [];
    const d = ds({ ...base, '00080060': 'CT', '0008103E': 'TAC de tórax sintética', '0020000E': 'demo.1', '00200011': 1, '00280010': nx, '00280011': nx, '00280030': '1.5\\1.5', '00180050': dz, '00281050': 40, '00281051': 400, '00281052': 0, '00281053': 1, '00280008': 1 });
    const inst = { ds: d, sint: img, n, rows: nx, cols: nx, spp: 1, fot: 'MONOCHROME2', ts: '' };
    for (let k = 0; k < n; k++) {
      const z = -148.5 + k * dz, a = corte(z, nx, nx, sx, sx, new Int16Array(nx * nx)), b = new Int16Array(a.length);
      for (let i = 0; i < a.length; i++) { const e = i % nx, dcha = e < nx - 1 ? a[i + 1] : a[i], ab = i + nx < a.length ? a[i + nx] : a[i]; b[i] = (a[i] * 2 + dcha + ab) / 4 + (az() + az() + az() - 1.5) * 26; }
      img.push(b);
      cs.push({ inst, f: k, nombre: 'demo', rows: nx, cols: nx, sx, sy: sx, iop: [1, 0, 0, 0, 1, 0], ipp: [-nx * sx / 2, -nx * sx / 2, z], num: k + 1, wc: 40, ww: 400, pend: 1, inter: 0, grosor: dz, ms: [] });
      if (k % 10 === 9) await avance(k / n * .6);
    }
    return DICOM.ordenar({ id: 'demo.1', cortes: cs });
  }

  async function rx(avance) {
    const nx = 720, nz = 600, ny = 84, sx = .5, sy = 3, a = new Int16Array(nx * ny), o = new Uint16Array(nx * nz), s = new Float32Array(nx);
    for (let k = 0; k < nz; k++) {
      corte(149.75 - k * .5, nx, ny, sx, sy, a); s.fill(0);
      for (let j = 0, i = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) s[x] += a[i] <= 45 ? (a[i] + 1000) / 1000 : 1.045 + (a[i] - 45) / 1000 * 2.6;
      for (let x = 0; x < nx; x++) o[k * nx + x] = Math.max(0, Math.min(4095, 4000 * (1 - Math.exp(-s[x] * sy * .0092)) + (az() + az() - 1) * 26));
      if (k % 100 === 99) await avance(.6 + k / nz * .4);
    }
    const d = ds({ ...base, '00080060': 'DX', '0008103E': 'Radiografía PA sintética', '0020000E': 'demo.2', '00200011': 2, '00280010': nz, '00280011': nx, '00181164': '0.5\\0.5', '00185101': 'PA', '00200020': 'L\\F', '00280008': 1 });
    const inst = { ds: d, sint: [o], n: 1, rows: nz, cols: nx, spp: 1, fot: 'MONOCHROME2', ts: '' };
    return DICOM.ordenar({ id: 'demo.2', cortes: [{ inst, f: 0, nombre: 'demo', rows: nz, cols: nx, sx, sy: sx, det: true, iop: null, ipp: null, num: 1, pend: 1, inter: 0, ms: [] }] });
  }
  return { tac, rx };
})();
