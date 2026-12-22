// TAC real de cadera (recortada) del conjunto TotalSegmentator, sujeto s1397. CC BY 4.0, Wasserthal et al., doi 10.1148/ryai.230024.
// Los 64 primeros cortes (96 mm) son una prolongación simulada de la diáfisis: la TAC original acaba en el trocánter menor.
// cadera.png guarda los cortes en mosaico: rojo y verde = (UH + 1024) / 3, azul = hueso más cercano (1-5) + 8 si el vóxel es hueso.
const CADERA = (() => {
  const nx = 240, ny = 144, nz = 214, cols = 12, e = 1.5;
  // Se lee el PNG a mano: pasar por un canvas puede alterar los valores en algunos navegadores.
  async function png(buf) {
    const u = new Uint8Array(buf), dv = new DataView(buf), t = []; let p = 8, w, h;
    while (p < u.length) { const l = dv.getUint32(p), k = String.fromCharCode(...u.subarray(p + 4, p + 8)); if (k === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); } if (k === 'IDAT') t.push(u.subarray(p + 8, p + 8 + l)); p += 12 + l; }
    const d = new Uint8Array(await new Response(new Blob(t).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), n = w * 3, o = new Uint8Array(n * h);
    for (let y = 0, i = 0; y < h; y++) {
      const f = d[i++], b = y * n;
      for (let x = 0; x < n; x++) {
        const A = x > 2 ? o[b + x - 3] : 0, B = y ? o[b + x - n] : 0; let q = 0;
        if (f === 1) q = A; else if (f === 2) q = B; else if (f === 3) q = (A + B) >> 1;
        else if (f === 4) { const C = x > 2 && y ? o[b + x - n - 3] : 0, r = A + B - C, a = Math.abs(r - A), c = Math.abs(r - B), g = Math.abs(r - C); q = a <= c && a <= g ? A : c <= g ? B : C; }
        o[b + x] = d[i++] + q;
      }
    }
    return { w, o };
  }
  async function cargar(avance) {
    const r = await fetch('cadera.png'); if (!r.ok) throw new Error('No se ha podido descargar la cadera.');
    const tot = 5405886, lec = r.body.getReader(), t = []; let n = 0;
    for (; ;) { const { done, value } = await lec.read(); if (done) break; t.push(value); n += value.length; await avance(Math.min(.8, n / tot * .8)); }
    const { w, o } = await png(await new Blob(t).arrayBuffer()), etiq = new Uint8Array(nx * ny * nz), img = [], cs = []; await avance(.95);
    const base = { '00100010': 'Ejemplo^Cadera', '00100020': 's1397', '0020000D': 'demo', '0020000E': 'demo.0', '00080060': 'CT', '0008103E': 'TAC de cadera', '00200011': 0, '00080070': 'TotalSegmentator (CC BY 4.0), recortado y con la diáfisis prolongada', '00180015': 'PELVIS', '00180050': e, '00280002': 1, '00280004': 'MONOCHROME2', '00280008': 1, '00280010': ny, '00280011': nx, '00280030': e + '\\' + e, '00280100': 16, '00280101': 16, '00281050': 400, '00281051': 1800, '00281052': 0, '00281053': 1 };
    const inst = { ds: Object.fromEntries(Object.entries(base).map(([k, v]) => [k, { vr: DICOM.DIC[k][0], v: String(v) }])), sint: img, n: nz, rows: ny, cols: nx, spp: 1, fot: 'MONOCHROME2', ts: '' };
    for (let k = 0; k < nz; k++) {
      const a = new Int16Array(nx * ny);
      for (let y = 0; y < ny; y++) for (let x = 0, p = ((Math.floor(k / cols) * ny + y) * w + (k % cols) * nx) * 3, i = y * nx; x < nx; x++, i++, p += 3) { a[i] = (o[p] << 8 | o[p + 1]) * 3 - 1024; etiq[k * nx * ny + i] = o[p + 2]; }
      img.push(a);
      cs.push({ inst, f: k, nombre: 'cadera', rows: ny, cols: nx, sx: e, sy: e, iop: [1, 0, 0, 0, 1, 0], ipp: [-nx * e / 2, -ny * e / 2, k * e], num: k + 1, wc: 400, ww: 1800, pend: 1, inter: 0, grosor: e, ms: [] });
    }
    const s = DICOM.ordenar({ id: 'demo.0', cortes: cs });
    // etiquetas: 1 y 2 hueso coxal (der., izq.), 3 sacro, 4 y 5 fémur (der., izq.). Centros de las cabezas femorales y ejes de las diáfisis (punto y dirección) en mm.
    Object.assign(s, { etiq, cabezas: { 4: [92.2, 71.2, 156.8], 5: [267.8, 81.8, 158.2] }, radios: { 4: 21.7, 5: 22.3 }, ejes: { 4: [[48.8, 84.5, 96], [.0896, 0, -.996]], 5: [[311.2, 95.8, 96], [-.0896, 0, -.996]] }, credito: 'TotalSegmentator, CC BY 4.0\nFémur inferior simulado', abrir3d: true });
    return s;
  }
  return { cargar };
})();
