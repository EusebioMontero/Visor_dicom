// Lector DICOM: cabeceras, agrupación en series y decodificación de píxeles.
// Sin dependencias, salvo los códecs JPEG poco comunes, que se cargan solo si hacen falta.
const DICOM = (() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/';
  const LARGOS = new Set(['OB', 'OW', 'OF', 'OD', 'OL', 'OV', 'SQ', 'UC', 'UR', 'UT', 'UN', 'SV', 'UV']);

  // etiqueta: [VR, nombre]. El VR hace falta para leer archivos "implicit VR".
  const DIC = {};
  `00020010 UI Sintaxis de transferencia|00080005 CS Juego de caracteres|00080008 CS Tipo de imagen|00080016 UI Clase SOP|00080018 UI UID de la instancia
00080020 DA Fecha del estudio|00080021 DA Fecha de la serie|00080022 DA Fecha de adquisición|00080030 TM Hora del estudio|00080031 TM Hora de la serie|00080032 TM Hora de adquisición
00080050 SH Número de acceso|00080060 CS Modalidad|00080068 CS Intención de presentación|00080070 LO Fabricante|00080080 LO Centro|00080090 PN Médico solicitante|00081010 SH Nombre del equipo
00081030 LO Descripción del estudio|0008103E LO Descripción de la serie|00081090 LO Modelo del equipo|00081140 SQ Imágenes referenciadas|00100010 PN Paciente|00100020 LO ID del paciente
00100030 DA Fecha de nacimiento|00100040 CS Sexo|00101010 AS Edad|00101020 DS Talla|00101030 DS Peso|00180015 CS Región anatómica|00180022 CS Opciones de escaneo|00180050 DS Grosor de corte
00180060 DS kVp|00180088 DS Espacio entre cortes|00180090 DS Diámetro de adquisición|00181020 LO Versión del software|00181030 LO Protocolo|00181100 DS Diámetro de reconstrucción
00181110 DS Distancia foco-detector|00181111 DS Distancia foco-paciente|00181114 DS Factor de magnificación|00181120 DS Inclinación del gantry|00181150 IS Tiempo de exposición|00181151 IS Corriente del tubo
00181152 IS Exposición (mAs)|00181160 SH Filtro|00181164 DS Tamaño de píxel en detector|00181210 SH Kernel de reconstrucción|00185100 CS Posición del paciente|00185101 CS Proyección
0020000D UI UID del estudio|0020000E UI UID de la serie|00200010 SH ID del estudio|00200011 IS Número de serie|00200012 IS Número de adquisición|00200013 IS Número de imagen|00200020 CS Orientación del paciente
00200032 DS Posición de la imagen|00200037 DS Orientación de la imagen|00200052 UI UID del marco de referencia|00200060 CS Lateralidad|00200062 CS Lateralidad de la imagen|00201041 DS Posición del corte
00280002 US Muestras por píxel|00280004 CS Interpretación fotométrica|00280006 US Configuración planar|00280008 IS Número de fotogramas|00280010 US Filas|00280011 US Columnas
00280030 DS Tamaño de píxel|00280100 US Bits reservados|00280101 US Bits usados|00280102 US Bit alto|00280103 US Representación de píxel|00280120 US Valor de relleno|00280301 CS Anotaciones incrustadas
00281050 DS Centro de ventana|00281051 DS Ancho de ventana|00281052 DS Intercepto de reescala|00281053 DS Pendiente de reescala|00281054 LO Unidades|00281055 LO Nombre de la ventana|00281056 CS Función de ventana
00281101 US Descriptor paleta roja|00281102 US Descriptor paleta verde|00281103 US Descriptor paleta azul|00281201 OW Paleta roja|00281202 OW Paleta verde|00281203 OW Paleta azul
00282110 CS Compresión con pérdida|00289110 SQ Medidas de píxel|00289132 SQ Ventana por fotograma|00289145 SQ Transformación de valores|00209113 SQ Posición de plano|00209116 SQ Orientación de plano|00209111 SQ Contenido de fotograma
52009229 SQ Grupos funcionales comunes|52009230 SQ Grupos funcionales por fotograma|7FE00010 OW Datos de píxel`
    .split(/[|\n]/).forEach(l => { const m = l.match(/^(\w{8}) (\w\w) (.+)$/); DIC[m[1]] = [m[2], m[3]]; });

  const SINTAXIS = {
    '1.2.840.10008.1.2': 'Sin comprimir (implícita)', '1.2.840.10008.1.2.1': 'Sin comprimir', '1.2.840.10008.1.2.1.99': 'Deflate',
    '1.2.840.10008.1.2.2': 'Sin comprimir (big endian)', '1.2.840.10008.1.2.5': 'RLE', '1.2.840.10008.1.2.4.50': 'JPEG', '1.2.840.10008.1.2.4.51': 'JPEG extendido',
    '1.2.840.10008.1.2.4.57': 'JPEG sin pérdida', '1.2.840.10008.1.2.4.70': 'JPEG sin pérdida', '1.2.840.10008.1.2.4.80': 'JPEG-LS', '1.2.840.10008.1.2.4.81': 'JPEG-LS con pérdida',
    '1.2.840.10008.1.2.4.90': 'JPEG 2000 sin pérdida', '1.2.840.10008.1.2.4.91': 'JPEG 2000'
  };

  const charset = cs => {
    cs = (cs || '').split('\\').pop().trim();
    const m = { 'ISO_IR 192': 'utf-8', 'GB18030': 'gb18030', 'GBK': 'gbk', 'ISO_IR 13': 'shift_jis', 'ISO_IR 101': 'iso-8859-2', 'ISO_IR 144': 'iso-8859-5', 'ISO_IR 127': 'iso-8859-6', 'ISO_IR 126': 'iso-8859-7', 'ISO_IR 138': 'iso-8859-8', 'ISO_IR 148': 'iso-8859-9' };
    return new TextDecoder(m[cs.replace('ISO 2022 IR', 'ISO_IR')] || 'windows-1252');
  };

  function leerDatos(c, pos, fin, le, expl) {
    const { dv, u8 } = c, ds = {};
    while (pos + 8 <= fin) {
      const g = dv.getUint16(pos, le), e = dv.getUint16(pos + 2, le);
      if (g === 0xFFFE) { pos += 8; if (e === 0xE00D || e === 0xE0DD) break; continue; }
      const t = (g.toString(16).padStart(4, '0') + e.toString(16).padStart(4, '0')).toUpperCase();
      let vr, len; pos += 4;
      const a = u8[pos], b = u8[pos + 1];
      if (expl && a >= 65 && a <= 90 && b >= 65 && b <= 90) {
        vr = String.fromCharCode(a, b);
        if (LARGOS.has(vr)) { len = dv.getUint32(pos + 4, le); pos += 8; } else { len = dv.getUint16(pos + 2, le); pos += 4; }
      } else { vr = DIC[t]?.[0] || 'UN'; len = dv.getUint32(pos, le); pos += 4; }
      const indef = len === 0xFFFFFFFF;
      if (t === '7FE00010') {
        if (indef) {
          const fr = [];
          while (pos + 8 <= fin) {
            const e2 = dv.getUint16(pos + 2, true), l2 = dv.getUint32(pos + 4, true); pos += 8;
            if (e2 !== 0xE000) break;
            fr.push([pos, Math.min(l2, fin - pos)]); pos += l2;
          }
          ds[t] = { vr, frags: fr, len: fr.reduce((s, f) => s + f[1], 0) };
        } else { ds[t] = { vr, off: pos, len: Math.min(len, fin - pos) }; pos += len; }
        continue;
      }
      if (vr === 'SQ' || indef) {
        const lim = indef ? fin : Math.min(pos + len, fin), items = [], ex = vr === 'UN' ? false : expl;
        while (pos + 8 <= lim) {
          const e2 = dv.getUint16(pos + 2, le), l2 = dv.getUint32(pos + 4, le);
          if (dv.getUint16(pos, le) !== 0xFFFE) break;
          pos += 8;
          if (e2 !== 0xE000) break;
          const r = leerDatos(c, pos, l2 === 0xFFFFFFFF ? lim : Math.min(pos + l2, lim), le, ex);
          items.push(r.ds); pos = l2 === 0xFFFFFFFF ? r.pos : pos + l2;
        }
        if (!indef) pos = lim;
        ds[t] = { vr: 'SQ', items }; continue;
      }
      if (len > fin - pos) len = fin - pos;
      ds[t] = { vr, v: valor(c, t, vr, pos, len, le), len };
      if (t === '00080005') c.txt = charset(ds[t].v);
      pos += len;
    }
    return { ds, pos };
  }

  function valor(c, t, vr, p, len, le) {
    const { dv, u8 } = c;
    if (/^002812/.test(t)) return u8.slice(p, p + len);
    const num = { US: [2, 'getUint16'], SS: [2, 'getInt16'], UL: [4, 'getUint32'], SL: [4, 'getInt32'], FL: [4, 'getFloat32'], FD: [8, 'getFloat64'] }[vr];
    if (num) { const r = []; for (let i = 0; i + num[0] <= Math.min(len, 512); i += num[0]) r.push(dv[num[1]](p + i, le)); return r; }
    if (vr === 'AT') return Array.from({ length: Math.min(len >> 2, 32) }, (_, i) => [0, 2].map(k => dv.getUint16(p + i * 4 + k, le).toString(16).padStart(4, '0')).join(','));
    const b = u8.subarray(p, p + Math.min(len, 2048));
    if (vr[0] === 'O' || (vr === 'UN' && b.some(x => x < 9 && x > 0 || x > 126))) return null;
    return (/^(PN|LO|SH|ST|LT|UT|UC)$/.test(vr) ? c.txt : new TextDecoder('latin1')).decode(b).replace(/[\0 ]+$/, '').trimStart();
  }

  const descomprimir = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  // Algunos archivos llevan hasta 8 bytes de más al final (relleno o suma de control): si falla, se quitan.
  const inflar = async (b, sobra = 0) => { for (let i = 0; ; i++) try { return await descomprimir(i ? b.subarray(0, -i) : b); } catch (e) { if (i >= sobra) throw e; } };

  async function leer(blob) {
    let u8 = new Uint8Array(await blob.arrayBuffer());
    if (u8.length < 140) return null;
    const c = { u8, dv: new DataView(u8.buffer), txt: charset('') };
    let pos = 0, le = true, expl = true, ts = '', meta = {};
    const magia = u8[128] === 68 && u8[129] === 73 && u8[130] === 67 && u8[131] === 77;
    if (magia) pos = 132;
    const g0 = c.dv.getUint16(pos, true);
    if (!magia && ![2, 8].includes(g0)) return null;
    while (pos + 8 < u8.length && c.dv.getUint16(pos, true) === 2) {
      const vr = String.fromCharCode(u8[pos + 4], u8[pos + 5]), l = LARGOS.has(vr) ? 12 + c.dv.getUint32(pos + 8, true) : 8 + c.dv.getUint16(pos + 6, true);
      Object.assign(meta, leerDatos(c, pos, pos + l, true, true).ds); pos += l;
    }
    ts = String(meta['00020010']?.v || '').trim();
    if (ts === '1.2.840.10008.1.2.1.99') { u8 = await inflar(u8.subarray(pos), 8); blob = new Blob([u8]); c.u8 = u8; c.dv = new DataView(u8.buffer); pos = 0; }
    if (ts === '1.2.840.10008.1.2.2') le = false;
    const v0 = u8[pos + 4], v1 = u8[pos + 5];
    expl = v0 >= 65 && v0 <= 90 && v1 >= 65 && v1 <= 90;
    if (!ts) ts = expl ? '1.2.840.10008.1.2.1' : '1.2.840.10008.1.2';
    const ds = Object.assign(meta, leerDatos(c, pos, u8.length, le, expl).ds);
    return { blob, ds, ts, le };
  }

  const str = (ds, t) => { const v = ds?.[t]?.v; return v == null ? '' : Array.isArray(v) ? v.join('\\') : typeof v === 'string' ? v : ''; };
  const nums = s => String(s).split('\\').map(parseFloat).filter(x => !isNaN(x));
  function buscar(ds, t, f) { // en multifotograma: primero el fotograma, luego lo común, luego la raíz
    for (const g of [ds['52009230']?.items?.[f], ds['52009229']?.items?.[0]]) if (g) for (const k in g) { const it = g[k].items?.[0]; if (it?.[t]) return str(it, t); }
    return str(ds, t);
  }

  function cortes(inst, nombre) {
    const { ds } = inst, px = ds['7FE00010'];
    const rows = nums(str(ds, '00280010'))[0], cols = nums(str(ds, '00280011'))[0];
    if (!px || !rows || !cols || str(ds, '00020002') === '1.2.840.10008.1.3.10') return [];
    const n = Math.max(1, parseInt(str(ds, '00280008')) || 1), out = [];
    inst.n = n; inst.rows = rows; inst.cols = cols; inst.spp = nums(str(ds, '00280002'))[0] || 1;
    inst.fot = str(ds, '00280004') || 'MONOCHROME2';
    for (let f = 0; f < n; f++) {
      const q = t => nums(buscar(ds, t, f));
      let ps = q('00280030'), det = false;
      if (ps.length < 2) { ps = q('00181164'); det = ps.length > 1; }
      const iop = q('00200037'), ipp = q('00200032');
      out.push({
        inst, f, nombre, rows, cols, det, sy: ps[0] || 0, sx: ps[1] || 0, iop: iop.length === 6 ? iop : null, ipp: ipp.length === 3 ? ipp : null,
        num: (parseInt(str(ds, '00200013')) || 0) + f / 1e5, wc: q('00281050')[0], ww: q('00281051')[0],
        pend: q('00281053')[0] ?? 1, inter: q('00281052')[0] ?? 0, grosor: q('00180050')[0], ms: []
      });
    }
    return out;
  }

  // Safari da InvalidStateError al leer un canvas si justo entonces se reinicia su proceso gráfico: con otro canvas, un momento después, funciona.
  async function pixeles(im, w, h, ajustar) {
    for (let i = 0; ; i++) try {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const x = cv.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; if (ajustar) x.drawImage(im, 0, 0, w, h); else x.drawImage(im, 0, 0);
      return x.getImageData(0, 0, w, h);
    } catch (e) { if (e.name !== 'InvalidStateError' || i === 3) throw e; await new Promise(r => setTimeout(r, 200)); }
  }

  // ---------- Radiografías en JPG o PNG ----------
  // Se pasan a grises. No traen escala fiable (los ppp del archivo no son los de la radiografía): sx y sy quedan a 0 hasta calibrar.
  const formato = b => b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF ? 'JPG' : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 ? 'PNG' : '';
  const MAXPX = 16e6; // iOS no admite lienzos mayores
  let nFotos = 0;
  async function lienzo(blob) {
    const url = URL.createObjectURL(blob), im = new Image(); // <img> aplica el giro EXIF de las fotos de móvil
    try {
      im.src = url; await im.decode();
      const w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, Math.sqrt(MAXPX / (w * h)));
      return await pixeles(im, Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k)), true);
    } finally { URL.revokeObjectURL(url); }
  }
  async function foto(blob, nombre, tipo) {
    const { width: cols, height: rows } = await lienzo(blob);
    const ds = { '0008103E': { vr: 'LO', v: nombre }, '00280004': { vr: 'CS', v: 'MONOCHROME2' }, '00280010': { vr: 'US', v: [rows] }, '00280011': { vr: 'US', v: [cols] } };
    const inst = { foto: blob, formato: tipo, id: 'foto' + ++nFotos, ds, ts: '', le: true, n: 1, rows, cols, spp: 1, fot: 'MONOCHROME2' };
    return { inst, f: 0, nombre, rows, cols, det: false, sy: 0, sx: 0, iop: null, ipp: null, num: 0, wc: 128, ww: 256, pend: 1, inter: 0, ms: [] };
  }
  async function grises(blob) {
    const d = (await lienzo(blob)).data, o = new Uint8Array(d.length / 4);
    for (let i = 0, p = 0; i < o.length; i++, p += 4) o[i] = d[p] * .299 + d[p + 1] * .587 + d[p + 2] * .114 + .5;
    return o;
  }

  const cruz = o => [o[1] * o[5] - o[2] * o[4], o[2] * o[3] - o[0] * o[5], o[0] * o[4] - o[1] * o[3]];
  const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function agrupar(lista) {
    const m = new Map();
    for (const c of lista) {
      const ds = c.inst.ds, k = [str(ds, '0020000E') || c.inst.id || c.nombre, c.rows, c.cols, c.iop ? c.iop.map(x => Math.round(x * 20) + 0) : '', c.inst.n > 1 && !c.ipp ? str(ds, '00080018') : ''].join('|');
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(c);
    }
    return [...m].map(([id, cs]) => ordenar({ id, cortes: cs })).sort((a, b) => a.numero - b.numero);
  }

  function ordenar(s) {
    const c0 = s.cortes[0], ds = c0.inst.ds, geo = s.cortes.every(c => c.ipp && c.iop);
    if (geo) { const n = cruz(c0.iop); s.cortes.forEach(c => c.z = punto(n, c.ipp)); }
    s.cortes.sort((a, b) => (geo && Math.abs(a.z - b.z) > 1e-3 ? a.z - b.z : a.num - b.num));
    s.foto = !!c0.inst.foto; s.mod = str(ds, '00080060') || c0.inst.formato || ''; s.desc = str(ds, '0008103E') || str(ds, '00181030') || str(ds, '00081030') || 'Serie sin nombre';
    s.numero = parseInt(str(ds, '00200011')) || 0; s.paciente = str(ds, '00100010').replace(/\^+/g, ' ').trim(); s.fecha = str(ds, '00080020');
    s.ori = str(ds, '00200020').split('\\'); s.avisos = [];
    s.color = c0.inst.spp > 1 || c0.inst.fot === 'PALETTE COLOR';
    if (geo && s.cortes.length >= 8 && !s.color && c0.sx) {
      const d = s.cortes.slice(1).map((c, i) => c.z - s.cortes[i].z), o = [...d].sort((a, b) => a - b), med = o[o.length >> 1];
      if (o[0] > 1e-3) {
        s.dz = med; s.mpr = true;
        if (o[o.length - 1] > med * 1.2 || o[0] < med * .8) s.avisos.push('Los cortes no están a la misma distancia: las reconstrucciones pueden salir deformadas.');
        const a = s.cortes[0].ipp, b = s.cortes[s.cortes.length - 1].ipp, l = Math.hypot(...a.map((x, i) => b[i] - x)), h = Math.abs(s.cortes[s.cortes.length - 1].z - s.cortes[0].z);
        if (l > h * 1.003) s.avisos.push('Adquisición con el gantry inclinado: las reconstrucciones no corrigen esa inclinación.');
      }
    }
    return s;
  }

  // ---------- Códecs ----------
  const cargados = {};
  const script = (url, global) => cargados[url] ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = url; s.onload = () => ok(self[global]);
    s.onerror = () => { delete cargados[url]; no(new Error('No se ha podido cargar el decodificador. Comprueba la conexión.')); };
    document.head.append(s);
  });
  const mod = (url, global) => cargados[global] ||= script(url, global).then(f => f({ print() { }, printErr() { } })).catch(e => { delete cargados[global]; throw e; });

  function conCodec(M, clase, datos) {
    const d = new M[clase]();
    try {
      d.getEncodedBuffer(datos.length).set(datos); d.decode();
      const i = d.getFrameInfo(), b = d.getDecodedBuffer().slice();
      return { i, il: d.getInterleaveMode?.(), datos: i.bitsPerSample > 8 ? new (i.isSigned ? Int16Array : Uint16Array)(b.buffer) : i.isSigned ? new Int8Array(b.buffer) : b };
    } finally { d.delete(); }
  }

  function rle(u8, rows, cols, spp, bytes) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), ns = dv.getUint32(0, true), n = rows * cols, out = new Uint8Array(n * spp * bytes);
    for (let s = 0; s < ns; s++) {
      let p = dv.getUint32(4 + s * 4, true); const fin = s + 1 < ns ? dv.getUint32(8 + s * 4, true) : u8.length;
      const m = Math.floor(s / bytes), by = bytes - 1 - s % bytes; let o = (m * bytes * 1) + by, k = 0; const paso = spp * bytes;
      while (p < fin && k < n) {
        const h = u8[p++];
        if (h < 128) for (let i = 0; i <= h && k < n; i++, k++, o += paso) out[o] = u8[p++];
        else if (h > 128) { const v = u8[p++]; for (let i = 0; i < 257 - h && k < n; i++, k++, o += paso) out[o] = v; }
      }
    }
    return out; // intercalado por píxel, little endian
  }

  async function bytesFotograma(c) {
    const { inst, f } = c, px = inst.ds['7FE00010'], trozo = async (a, l) => new Uint8Array(await inst.blob.slice(a, a + l).arrayBuffer());
    if (!px.frags) {
      const bits = nums(str(inst.ds, '00280100'))[0] || 16;
      if (bits === 1) return { bit0: f * c.rows * c.cols, u8: await trozo(px.off, px.len) };
      const l = c.rows * c.cols * (/422/.test(inst.fot) ? 2 : inst.spp) * Math.ceil(bits / 8);
      return { u8: await trozo(px.off + f * l, Math.min(l, px.len - f * l)) };
    }
    const fr = px.frags.slice(1);
    let mios;
    if (inst.n === 1) mios = fr; else if (fr.length === inst.n) mios = [fr[f]];
    else { // varios fragmentos por fotograma: cada uno empieza por la marca SOI
      if (!inst.grupos) {
        inst.grupos = [];
        for (const x of fr) { const h = await trozo(x[0], 2); if (h[0] === 0xFF && (h[1] === 0xD8 || h[1] === 0x4F) || !inst.grupos.length) inst.grupos.push([]); inst.grupos.at(-1).push(x); }
      }
      mios = inst.grupos[f] || [];
    }
    if (!mios.length) throw new Error('El fotograma no tiene datos.');
    return { u8: new Uint8Array(await new Blob(mios.map(([a, l]) => inst.blob.slice(a, a + l))).arrayBuffer()) };
  }

  const precision = u8 => { for (let p = 2; p < u8.length - 9;) { if (u8[p] !== 0xFF) { p++; continue; } const m = u8[p + 1]; if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return { sof: m, bits: u8[p + 4] }; if (m === 0xFF) { p++; continue; } p += 2 + (u8[p + 2] << 8 | u8[p + 3]); } return {}; };

  async function decodificar(c) {
    const { inst, rows, cols } = c, { ds, ts } = inst, n = rows * cols;
    if (inst.sint) return acabar({ w: cols, h: rows, datos: inst.sint[c.f] }, c);
    if (inst.foto) return acabar({ w: cols, h: rows, datos: await grises(inst.foto) }, c);
    const bits = nums(str(ds, '00280100'))[0] || 16, usados = nums(str(ds, '00280101'))[0] || bits, alto = nums(str(ds, '00280102'))[0] ?? usados - 1, signo = nums(str(ds, '00280103'))[0] === 1;
    let spp = inst.spp, fot = inst.fot, planar = nums(str(ds, '00280006'))[0] === 1, datos, { u8, bit0 } = await bytesFotograma(c), listo = false;
    const T = ts.split('.4.')[1];
    if (inst.ds['7FE00010'].frags) {
      if (ts === '1.2.840.10008.1.2.5') { u8 = rle(u8, rows, cols, spp, bits / 8); planar = false; }
      else if (T === '90' || T === '91') { const r = conCodec(await mod(CDN + '@cornerstonejs/codec-openjpeg@1.3.6/dist/openjpegjs_decode.js', 'OpenJPEGJS'), 'J2KDecoder', u8); datos = r.datos; planar = false; if (spp === 3) fot = 'RGB'; listo = r.i.isSigned; }
      else if (T === '80' || T === '81') { const r = conCodec(await mod(CDN + '@cornerstonejs/codec-charls@1.2.7/dist/charlsjs_decode.js', 'CharLS'), 'JpegLSDecoder', u8); datos = r.datos; planar = false; }
      else {
        const p = precision(u8);
        if (p.sof === 0xC3) {
          const m = await (cargados.jll ||= import(CDN + 'jpeg-lossless-decoder-js@2.1.2/release/lossless-min.js').catch(e => { delete cargados.jll; throw new Error('No se ha podido cargar el decodificador. Comprueba la conexión.'); }));
          const b = new m.Decoder().decode(u8.buffer, u8.byteOffset, u8.length, p.bits > 8 ? 2 : 1);
          datos = p.bits > 8 ? new Uint16Array(b.buffer || b) : new Uint8Array(b.buffer || b); planar = false;
        } else if (p.bits > 8) { datos = conCodec(await mod(CDN + '@cornerstonejs/codec-libjpeg-turbo-12bit@0.4.7/dist/libjpegturbo12js.js', 'libjpegturbo12js'), 'JPEGDecoder', u8).datos; }
        else {
          const bm = await createImageBitmap(new Blob([u8], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' });
          const d = (await pixeles(bm, cols, rows, false)).data;
          if (spp === 3) return { w: cols, h: rows, rgba: d };
          datos = new Uint8Array(n); for (let i = 0; i < n; i++) datos[i] = d[i * 4];
        }
      }
    }
    if (bit0 != null) { datos = new Uint8Array(n); for (let i = 0; i < n; i++) { const b = bit0 + i; datos[i] = u8[b >> 3] >> (b & 7) & 1; } }
    let pend = c.pend, inter = c.inter;
    if (!datos) {
      if (bits === 8) datos = u8;
      else {
        const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), le = inst.le || !!inst.ds['7FE00010'].frags, m = Math.floor(u8.length / (bits / 8));
        if (bits === 16) {
          datos = le && u8.byteOffset % 2 === 0 ? new Uint16Array(u8.buffer, u8.byteOffset, m) : Uint16Array.from({ length: m }, (_, i) => dv.getUint16(i * 2, le));
        } else if (bits === 32) { // se reescala a 16 bits
          let mx = 0; const x = new Float64Array(m); for (let i = 0; i < m; i++) { x[i] = dv.getUint32(i * 4, le); if (x[i] > mx) mx = x[i]; }
          const k = mx > 65535 ? mx / 65535 : 1; datos = new Uint16Array(m); for (let i = 0; i < m; i++) datos[i] = x[i] / k; pend *= k; listo = true;
        } else throw new Error(`Imagen de ${bits} bits por píxel: no compatible.`);
      }
    }
    if (spp === 1 && fot !== 'PALETTE COLOR') {
      if (datos.length < n) { const d = new datos.constructor(n); d.set(datos); datos = d; }
      if (!listo && datos instanceof Uint16Array && (signo || usados < 16)) {
        const izq = 31 - alto, der = 32 - usados, o = signo ? new Int16Array(n) : new Uint16Array(n);
        if (signo) for (let i = 0; i < n; i++) o[i] = datos[i] << izq >> der; else for (let i = 0; i < n; i++) o[i] = datos[i] << izq >>> der;
        datos = o;
      } else if (!listo && signo && datos instanceof Uint8Array) datos = new Int8Array(datos.buffer, datos.byteOffset, n);
      return acabar({ w: cols, h: rows, datos }, { ...c, pend, inter });
    }
    // Color
    const out = new Uint8ClampedArray(n * 4).fill(255);
    if (fot === 'PALETTE COLOR') {
      const L = [1, 2, 3].map(k => { const d = nums(str(ds, '0028110' + k)), b = ds['0028120' + k]?.v || new Uint8Array(2), w16 = b.length >= (d[0] || 65536) * 2; return { n: d[0] || 65536, p: d[1] || 0, g: i => w16 ? b[i * 2 + (inst.le ? 1 : 0)] : b[i] }; });
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const l = L[k]; out[i * 4 + k] = l.g(Math.max(0, Math.min(l.n - 1, datos[i] - l.p))); }
      return { w: cols, h: rows, rgba: out };
    }
    const des = datos.BYTES_PER_ELEMENT === 2 ? Math.max(0, usados - 8) : 0, ybr = /^YBR_FULL/.test(fot), s422 = /422/.test(fot) && !inst.ds['7FE00010'].frags;
    for (let i = 0; i < n; i++) {
      let a, b, d;
      if (s422) { const j = (i >> 1) * 4; a = datos[j + (i & 1)]; b = datos[j + 2]; d = datos[j + 3]; }
      else if (planar) { a = datos[i] >> des; b = datos[i + n] >> des; d = datos[i + 2 * n] >> des; }
      else { a = datos[i * 3] >> des; b = datos[i * 3 + 1] >> des; d = datos[i * 3 + 2] >> des; }
      if (ybr) { const cb = b - 128, cr = d - 128, y = a; a = y + 1.402 * cr; b = y - .344136 * cb - .714136 * cr; d = y + 1.772 * cb; }
      out[i * 4] = a; out[i * 4 + 1] = b; out[i * 4 + 2] = d;
    }
    return { w: cols, h: rows, rgba: out };
  }

  function acabar(r, c) {
    r.pend = c.pend || 1; r.inter = c.inter || 0;
    const relleno = nums(str(c.inst.ds, '00280120'))[0], m = [], paso = Math.max(1, Math.floor(r.datos.length / 20000));
    for (let i = 0; i < r.datos.length; i += paso) if (r.datos[i] !== relleno) m.push(r.datos[i]);
    m.sort((a, b) => a - b);
    const p = q => (m[Math.floor(q * (m.length - 1))] ?? 0) * r.pend + r.inter, lo = p(.01), hi = p(.995);
    r.auto = [(lo + hi) / 2, Math.max(1, hi - lo)];
    return r;
  }

  // ---------- ZIP (los CD de los hospitales suelen compartirse así) ----------
  async function zip(blob) {
    const cola = Math.min(blob.size, 66000), t = new DataView(await blob.slice(blob.size - cola).arrayBuffer());
    let p = cola - 22; while (p >= 0 && t.getUint32(p, true) !== 0x06054b50) p--;
    if (p < 0) throw new Error('El ZIP está dañado o incompleto.');
    const n = t.getUint16(p + 10, true), dir = new DataView(await blob.slice(t.getUint32(p + 16, true), t.getUint32(p + 16, true) + t.getUint32(p + 12, true)).arrayBuffer()), out = [];
    for (let i = 0, o = 0; i < n && o + 46 <= dir.byteLength; i++) {
      const cifrado = dir.getUint16(o + 8, true) & 1, met = dir.getUint16(o + 10, true), cs = dir.getUint32(o + 20, true), us = dir.getUint32(o + 24, true), nl = dir.getUint16(o + 28, true), off = dir.getUint32(o + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(dir.buffer, o + 46, nl));
      o += 46 + nl + dir.getUint16(o + 30, true) + dir.getUint16(o + 32, true);
      if (cifrado) throw new Error('El ZIP tiene contraseña. Descomprímelo antes y abre los archivos.');
      if (us > 140) out.push({ name, abrir: async () => {
        const h = new DataView(await blob.slice(off, off + 30).arrayBuffer()), a = off + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = blob.slice(a, a + cs);
        if (met === 0) return b; if (met === 8) return new Blob([await inflar(b)]);
        throw new Error('Compresión ZIP no compatible.');
      } });
    }
    return out;
  }

  return { leer, cortes, formato, foto, agrupar, ordenar, decodificar, zip, str, nums, DIC, SINTAXIS, cruz, punto };
})();
