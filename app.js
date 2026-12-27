{
const $ = i => document.getElementById(i), lim = (x, a, b) => Math.max(a, Math.min(b, x)), pausa = () => new Promise(r => setTimeout(r));
const fmt = (x, d = 1) => x.toLocaleString('es-ES', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const { str } = DICOM;
let series = [], S = null, herr = 'corte', ocultar = false, cine = 0, mpr = null, toque = null, turno = 0;

// ---------- Herramientas ----------
const ICO = {
  desh: 'M9 8L4 13l5 5M4 13h11a5 5 0 000-10h-3',
  corte: 'M4 8l8-4 8 4-8 4zM4 12l8 4 8-4M4 16l8 4 8-4', vent: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M12 8h7M12 12h9M12 16h7', mover: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  cal: 'M3 9h18v7H3zM7 9v3M11 9v4M15 9v3M19 9v3',
  dist: 'M4 20L20 4M3 15l6 6M15 3l6 6', ang: 'M20 19H4L16 5M10 19a7 7 0 00-2-5', roi: 'M12 6c5 0 9 2.700 9 6s-4 6-9 6-9-2.700-9-6 4-6 9-6zM12 11v2M11 12h2', sonda: 'M12 3v6M12 15v6M3 12h6M15 12h6',
  mpr: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', inv: 'M4 4h16v16H4zM4 20L20 4v16z', rot: 'M20 12a8 8 0 11-3-6l3 2M20 3v5h-5', esp: 'M12 3v18M9 7l-6 10h6zM15 7l6 10h-6z', borra: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', reini: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', anon: 'M4 12s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6zM4 4l16 16'
};
const HERR = [['corte', 'Cortes'], ['vent', 'Ventana'], ['mover', 'Mover'], ['cal', 'Calibrar'], ['dist', 'Distancia'], ['ang', 'Ángulo'], ['roi', 'Región'], ['sonda', 'Valor']];
const ACC = [['mpr', '3D'], ['inv', 'Invertir'], ['rot', 'Girar'], ['esp', 'Espejo'], ['borra', 'Borrar'], ['reini', 'Encajar'], ['anon', 'Ocultar'], ['desh', 'Deshacer']];
const boton = ([k, t]) => `<button id="h-${k}" data-k="${k}"><svg viewBox="0 0 24 24"><path d="${ICO[k]}"/></svg>${t}</button>`;
$('herr').innerHTML = '<div id="band" class="fila"></div>' + HERR.map(boton).join('') + '<hr>' + ACC.map(boton).join('');
const PCT = [['Partes blandas', 40, 400], ['Pulmón', -600, 1500], ['Hueso', 500, 2000], ['Mediastino', 50, 350], ['Cerebro', 40, 80], ['Hígado', 70, 160], ['Angio', 300, 600]];
const presets = () => {
  if (!S || S.color) return [];
  const f = S.actual, o = S.orig || f?.auto || [0, 1], a = f?.auto || o;
  const l = S.mod === 'CT' ? [['Original', ...o], ...PCT] : [['Original', ...o], ['Automática', ...a], ['Más contraste', a[0], a[1] * .6], ['Menos contraste', a[0], a[1] * 1.6]];
  const igual = x => Math.abs(x[1] - o[0]) < .5 && Math.abs(x[2] - o[1]) < .5;
  return S.mod === 'CT' ? l.filter((x, i) => i || !l.slice(1).some(igual)) : l.filter((x, i) => !i || !igual(x));
};

// ---------- Avisos y carga ----------
let tAviso; const aviso = t => { $('aviso').textContent = t; $('aviso').hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => $('aviso').hidden = true, 6000); };
const carga = async (t, p) => { $('carga').hidden = t == null; if (t != null) { $('cTxt').textContent = t; $('cBar').style.width = p * 100 + '%'; await pausa(); } };

// ---------- Caché de fotogramas decodificados ----------
const cache = new Map(); let ocupado = 0; const TOPE = 160e6;
function cuadro(c) {
  if (cache.has(c)) { const v = cache.get(c); cache.delete(c); cache.set(c, v); return v.p; }
  const v = { b: 0 }; v.p = DICOM.decodificar(c).then(r => {
    if (cache.get(c) === v) { v.b = (r.datos || r.rgba).byteLength; ocupado += v.b; for (const [k, x] of cache) { if (ocupado <= TOPE || x === v) break; if (x.b) { ocupado -= x.b; cache.delete(k); } } }
    return r;
  }, e => { cache.delete(c); throw e; });
  cache.set(c, v); return v.p;
}

// ---------- Valores a grises ----------
const lut = new Uint8ClampedArray(65536);
function hacerLut(pend, inter, wc, ww, inv, sig) {
  const w = Math.max(1, ww), lo = wc - .5 - (w - 1) / 2, k = 255 / Math.max(1, w - 1);
  for (let i = 0; i < 65536; i++) { const v = ((sig && i > 32767 ? i - 65536 : i) * pend + inter - lo) * k; lut[i] = inv ? 255 - v : v; }
}
function pintar(f, cv, wc, ww, inv, paso = 1) {
  const w = Math.ceil(f.w / paso), h = Math.ceil(f.h / paso);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const x = cv.getContext('2d'), im = x.createImageData(w, h);
  if (f.rgba) { if (paso === 1) im.data.set(f.rgba); else for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) { const p = (j * paso * f.w + i * paso) * 4; for (let k = 0; k < 4; k++) im.data[o + k] = f.rgba[p + k]; } if (inv) for (let i = 0; i < im.data.length; i++) if (i % 4 < 3) im.data[i] = 255 - im.data[i]; }
  else {
    const d = f.datos, u = new Uint32Array(im.data.buffer); hacerLut(f.pend, f.inter, wc, ww, inv, d instanceof Int16Array || d instanceof Int8Array);
    for (let j = 0, o = 0; j < h; j++) for (let i = 0, p = j * paso * f.w; i < w; i++, p += paso) { const v = lut[d[p] & 65535]; u[o++] = v * 0x10101 | 0xFF000000; }
  }
  x.putImageData(im, 0, 0);
}

// ---------- Vista de una imagen ----------
const cv = $('cv'), ctx = cv.getContext('2d'), tmp = document.createElement('canvas'); let pend = 0, clave = '', mano = false;
const corte = () => S.cortes[S.i];
const unidad = () => S.mod === 'CT' ? ' UH' : '';
function ajustar(c) { const r = c.parentElement.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return [r.width, r.height, d]; }
function matriz() {
  const c = corte(), r = cv.parentElement.getBoundingClientRect(), v = S.v, ax = 1, ay = c.sx && c.sy ? c.sy / c.sx : 1, g = v.rot % 180 !== 0;
  const W = c.cols * ax, H = c.rows * ay, fit = Math.min(r.width / (g ? H : W), r.height / (g ? W : H)), z = fit * v.z;
  return new DOMMatrix().translateSelf(r.width / 2 + v.x, r.height / 2 + v.y).scaleSelf(v.esp ? -1 : 1, 1).rotateSelf(v.rot).scaleSelf(z * ax, z * ay).translateSelf(-c.cols / 2, -c.rows / 2);
}
const pt = (m, x, y) => { const p = m.transformPoint({ x, y }); return [p.x, p.y]; };
const pedir = () => { if (!pend) pend = requestAnimationFrame(() => { pend = 0; mpr ? dibujarMpr() : dibujar(); }); };

function dibujar() {
  if (!S || !S.actual) return;
  const [w, h, d] = ajustar(cv), f = S.actual, c = S.cActual, v = S.v;
  const paso = mano ? Math.ceil(Math.max(f.w, f.h) / 1100) : 1, mono1 = c.inst.fot === 'MONOCHROME1', k = [c.nombre, S.id, S.cortes.indexOf(c), v.wc, v.ww, v.inv, paso].join();
  if (k !== clave) { pintar(f, tmp, v.wc, v.ww, v.inv !== mono1, paso); clave = k; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  const m = matriz(), D = new DOMMatrix().scaleSelf(d, d).multiplySelf(m); ctx.setTransform(D);
  ctx.imageSmoothingEnabled = Math.abs(m.a) + Math.abs(m.b) < 6; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(tmp, 0, 0, tmp.width * paso, tmp.height * paso);
  ctx.setTransform(d, 0, 0, d, 0, 0); medidas(m, c, f); if (S.foto && c.sx) regla(m, c, w, h); textos(c, f, m);
}

const dist = (c, a, b) => Math.hypot((a[0] - b[0]) * (c.sx || 1), (a[1] - b[1]) * (c.sy || 1));
const mm = (c, x) => fmt(x) + (c.sx ? ' mm' + (c.det ? ' (detector)' : '') : ' px');
const valor = (f, x, y) => { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= f.w || y >= f.h) return null; const i = y * f.w + x; return f.rgba ? [...f.rgba.slice(i * 4, i * 4 + 3)].join(', ') : f.datos[i] * f.pend + f.inter; };
// Calibración de una imagen sin escala: la da una línea de referencia de longitud real conocida.
const referencia = c => c.ms.find(o => o.t === 'cal' && o.mm);
function recalibrar(c) { if (!c.inst.foto) return; const o = referencia(c), l = o && Math.hypot(o.p[0][0] - o.p[1][0], o.p[0][1] - o.p[1][1]); c.sx = c.sy = l ? o.mm / l : 0; }
function regla(m, c, w, h) {
  const k = Math.hypot(m.a, m.b) / c.sx, tope = lim(w - 230, 70, 260) / k, e = 10 ** Math.floor(Math.log10(tope)), L = [5, 2, 1].find(x => x * e <= tope) * e, a = L * k, x = (w - a) / 2, y = h - 14;
  const trazo = () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + a, y); for (let i = 0; i <= 10; i++) { ctx.moveTo(x + a * i / 10, y); ctx.lineTo(x + a * i / 10, y - (i % 5 ? 5 : 10)); } ctx.stroke(); };
  ctx.lineWidth = 4; ctx.strokeStyle = '#000a'; trazo(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; trazo();
  const t = fmt(L, 3) + ' mm'; ctx.font = '600 14px "IBM Plex Sans",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000a'; ctx.strokeText(t, w / 2, y - 15); ctx.fillStyle = '#fff'; ctx.fillText(t, w / 2, y - 15); ctx.textAlign = 'start';
}
function region(o, c, f) {
  const [a, b] = o.p, k = a + '|' + b + '|' + c.sx; if (o.k === k && o.f === f) return o.e;
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, rx = Math.abs(a[0] - b[0]) / 2, ry = Math.abs(a[1] - b[1]) / 2; let n = 0, s = 0, q = 0, mn = Infinity, mx = -Infinity;
  if (!f.rgba) for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(f.h - 1, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(f.w - 1, cx + rx); x++)
    if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1) { const v = f.datos[y * f.w + x] * f.pend + f.inter; n++; s += v; q += v * v; if (v < mn) mn = v; if (v > mx) mx = v; }
  o.k = k; o.f = f; const med = s / n;
  const ar = Math.PI * rx * ry * (c.sx ? c.sx * c.sy / 100 : 1);
  return o.e = [n ? `Media ${fmt(med)}${unidad()}, DE ${fmt(Math.sqrt(Math.max(0, q / n - med * med)))}` : '', n ? `Mín. ${fmt(mn, 0)}, máx. ${fmt(mx, 0)}` : '', `Área ${fmt(ar, 2)} ${c.sx ? 'cm²' : 'px²'}`].filter(Boolean);
}
function rotulo(x, y, ls) {
  ctx.font = '500 14px "IBM Plex Sans",system-ui,sans-serif'; const w = Math.max(...ls.map(l => ctx.measureText(l).width)) + 14, h = ls.length * 18 + 8, r = cv.getBoundingClientRect();
  x = lim(x, 4, Math.max(4, r.width - w - 4)); y = lim(y, 4, Math.max(4, r.height - h - 4));
  ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill(); ctx.fillStyle = '#ffb39d'; ls.forEach((l, i) => ctx.fillText(l, x + 7, y + 18 + i * 18));
}
function medidas(m, c, f) {
  ctx.lineWidth = 2; ctx.strokeStyle = '#ff8f70';
  for (const o of c.ms) {
    const P = o.p.map(p => pt(m, ...p)); ctx.beginPath();
    if (o.t === 'roi') { const [a, b] = o.p, n = 60; for (let i = 0; i <= n; i++) { const t = i / n * 2 * Math.PI, q = pt(m, (a[0] + b[0]) / 2 + Math.cos(t) * (a[0] - b[0]) / 2, (a[1] + b[1]) / 2 + Math.sin(t) * (a[1] - b[1]) / 2); ctx.lineTo(...q); } }
    else for (let i = 0; i + 1 < P.length; i += 2) { ctx.moveTo(...P[i]); ctx.lineTo(...P[i + 1]); }
    ctx.stroke();
    if (o.t !== 'sonda') for (const q of P) { ctx.beginPath(); ctx.arc(...q, 4, 0, 7); ctx.fillStyle = '#ff8f70'; ctx.fill(); }
    const X = Math.max(...P.map(q => q[0])) + 10, Y = P.reduce((s, q) => s + q[1], 0) / P.length - 13;
    if (o.t === 'dist') rotulo(X, Y, [mm(c, dist(c, ...o.p))]);
    if (o.t === 'cal') rotulo(X, Y, [o.mm ? `Referencia: ${fmt(o.mm, 2)} mm` : 'Referencia']);
    if (o.t === 'roi') rotulo(X, Y - 20, region(o, c, f));
    if (o.t === 'ang' && P.length === 4) { const g = i => Math.atan2((o.p[i + 1][1] - o.p[i][1]) * (c.sy || 1), (o.p[i + 1][0] - o.p[i][0]) * (c.sx || 1)); let a = Math.abs(g(0) - g(2)) * 180 / Math.PI % 180; if (a > 90) a = 180 - a; rotulo(X, Y, [fmt(a) + '°']); }
    else if (o.t === 'ang') rotulo(X, Y, ['Traza la segunda línea']);
  }
  if (toque) { const v = valor(f, ...toque), q = pt(m, ...toque); if (v != null) { ctx.beginPath(); ctx.moveTo(q[0] - 12, q[1]); ctx.lineTo(q[0] + 12, q[1]); ctx.moveTo(q[0], q[1] - 12); ctx.lineTo(q[0], q[1] + 12); ctx.stroke(); rotulo(q[0] - 30, q[1] - 74, [(typeof v === 'number' ? fmt(v, 1) : v) + unidad()]); } }
}
const rotuloSerie = s => s.foto && ocultar ? `Imagen ${s.mod}` : s.desc; // el nombre de un archivo suelto puede llevar el del paciente
const letras = v => { const o = [[Math.abs(v[0]), v[0] > 0 ? 'L' : 'R'], [Math.abs(v[1]), v[1] > 0 ? 'P' : 'A'], [Math.abs(v[2]), v[2] > 0 ? 'H' : 'F']].sort((a, b) => b[0] - a[0]); return o[0][1] + (o[1][0] > .35 ? o[1][1] : ''); };
const VEC = { L: [1, 0, 0], R: [-1, 0, 0], P: [0, 1, 0], A: [0, -1, 0], H: [0, 0, 1], F: [0, 0, -1] };
function textos(c, f, m) {
  const fe = S.fecha.replace(/(\d{4})(\d\d)(\d\d)/, '$3/$2/$1'), v = S.v;
  $('tSI').textContent = (ocultar || S.foto ? '' : (S.paciente || 'Sin nombre') + '\n') + rotuloSerie(S);
  $('tSD').textContent = [S.mod, ocultar ? '' : fe].filter(Boolean).join('\n');
  $('tII').textContent = f.rgba ? `Zoom ${fmt(v.z * 100, 0)} %` : `Centro ${fmt(v.wc, 0)}\nAncho ${fmt(v.ww, 0)}`;
  $('tID').textContent = [S.foto && !c.sx ? 'Sin calibrar' : '', c.z != null ? `Posición ${fmt(c.z)} mm` : '', c.grosor ? `Grosor ${fmt(c.grosor, 2)} mm` : '', !c.z && c.z !== 0 ? `${c.cols} × ${c.rows}` : ''].filter(Boolean).join('\n');
  let a = c.iop?.slice(0, 3), b = c.iop?.slice(3); if (!a && S.ori.length === 2) { a = VEC[S.ori[0][0]]; b = VEC[S.ori[1][0]]; }
  const L = {}; if (a && b) { const n = m.inverse(); for (const [k, x, y] of [['N', 0, -1], ['S', 0, 1], ['O', -1, 0], ['E', 1, 0]]) { const i = n.a * x + n.c * y, j = n.b * x + n.d * y, l = Math.hypot(i, j); L[k] = letras(a.map((q, t) => (q * i + b[t] * j) / l)); } }
  for (const k of 'NSOE') $('o' + k).textContent = L[k] || '';
}

// ---------- Navegación ----------
async function ir(i) {
  const s = S, n = s.cortes.length, t = ++turno; s.i = lim(Math.round(i), 0, n - 1); $('rCorte').value = s.i; $('oCorte').textContent = `${s.i + 1} / ${n}`;
  const c = corte();
  try {
    const f = await cuadro(c); if (t !== turno || S !== s) return;
    s.actual = f; s.cActual = c;
    if (!s.v.ww) { s.orig = c.ww > 0 ? [c.wc, c.ww] : f.auto || [128, 256]; [s.v.wc, s.v.ww] = s.orig; }
    pedir(); if (!s.pintado) { s.pintado = true; botones(); }
    for (const k of [1, -1, 2, 3]) if (s.cortes[s.i + k] && t === turno) await cuadro(s.cortes[s.i + k]).catch(() => { });
  } catch (e) { if (t === turno) { parar(); aviso(`No se puede mostrar esta imagen. ${e.message || 'Error del decodificador.'}`); } }
}
function abrirSerie(s) {
  parar(); if (mpr) cerrarMpr(); S = s; s.v ||= { z: 1, x: 0, y: 0, rot: 0, esp: false, inv: false, wc: 0, ww: 0 }; s.i ??= s.cortes.length >> 1; s.pintado = false; toque = null;
  const varios = s.cortes.length > 1; if (!varios && herr === 'corte') herr = 'vent'; else if (varios && herr === 'vent') herr = 'corte';
  if (herr === 'cal' && !s.foto) herr = varios ? 'corte' : 'vent';
  if (s.abrir3d) setTimeout(() => { if (S === s && !mpr) abrirMpr(); });
  $('desl').hidden = !varios; $('rCorte').max = s.cortes.length - 1; botones(); ir(s.i);
  document.querySelectorAll('#series button').forEach((b, i) => b.setAttribute('aria-pressed', series[i] === s));
}
const parar = () => { clearTimeout(cine); cine = 0; $('pCine').setAttribute('d', 'M8 5l11 7-11 7z'); $('bCine').setAttribute('aria-label', 'Reproducir'); };
$('bCine').onclick = () => {
  if (cine) return parar(); $('pCine').setAttribute('d', 'M8 5v14M16 5v14'); $('bCine').setAttribute('aria-label', 'Pausar');
  const s = S, paso = async () => { if (S !== s || !cine) return; const t = performance.now(); await cuadro(s.cortes[(s.i + 1) % s.cortes.length]).catch(() => { }); if (!cine) return; ir((s.i + 1) % s.cortes.length); cine = setTimeout(paso, Math.max(0, 66 - (performance.now() - t))); };
  cine = setTimeout(paso);
};
$('rCorte').oninput = e => { parar(); if (mpr) { mpr.c[2] = +e.target.value; moverMpr(); } else ir(+e.target.value); };

function botones() {
  $('band').hidden = !mpr; if (mpr) bandeja(); editor();
  for (const b of $('herr').querySelectorAll('button[data-k]')) {
    const k = b.dataset.k, h = HERR.some(x => x[0] === k);
    if (h) { b.setAttribute('aria-pressed', k === herr); b.hidden = !!mpr && !['corte', 'vent'].includes(k) || k === 'cal' && !S.foto; b.disabled = !mpr && (k === 'corte' && S.cortes.length < 2) || !mpr && k === 'vent' && S.color; }
    else { b.classList.toggle('on', !!{ mpr, inv: S.v.inv, anon: ocultar, esp: S.v.esp }[k]); b.hidden = mpr ? ['mpr', 'rot', 'esp', 'borra', 'reini'].includes(k) : k === 'desh'; b.disabled = k === 'mpr' && !S.mpr; }
  }
  if (mpr?.pr === 3) return botones3();
  const p = presets(); $('pres').hidden = !p.length;
  $('pres').replaceChildren(...p.map(([t, c, w]) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', Math.abs(S.v.wc - c) < .5 && Math.abs(S.v.ww - w) < .5); b.onclick = () => { S.v.wc = c; S.v.ww = w; const x = $('pres').scrollLeft; botones(); $('pres').scrollLeft = x; pedir(); }; return b; }));
}
function botones3() { // aspecto y vistas del 3D
  const t = S.tres, l = [['Hueso sólido', t.opaco, () => t.opaco = true], ['Translúcido', !t.opaco, () => t.opaco = false], ...(S.etiq ? [['Fémures', t.vis[0], () => t.vis[0] = !t.vis[0]], ['Pelvis', t.vis[1], () => t.vis[1] = !t.vis[1]], ['Sacro', t.vis[2], () => t.vis[2] = !t.vis[2]]] : []), ...VISTAS.map((v, i) => [v[0], null, () => verDesde(i)])];
  const u = document.createElement('label'); u.textContent = 'Umbral '; const r = document.createElement('input'); Object.assign(r, { type: 'range', id: 'rIso', min: S.mod === 'CT' ? 100 : 1, max: S.mod === 'CT' ? 700 : Math.round(S.orig[0] * 3), step: 5, value: t.iso }); r.oninput = () => { t.iso = +r.value; moviendo(); pedir(); }; u.append(r);
  $('pres').hidden = false; $('pres').replaceChildren(...l.map(([n, on, f]) => { const b = document.createElement('button'); b.textContent = n; if (on != null) b.setAttribute('aria-pressed', on); else b.className = 'ver'; b.onclick = () => { f(); const x = $('pres').scrollLeft; botones(); $('pres').scrollLeft = x; pedir(); }; return b; }), u);
}
$('herr').onclick = e => {
  const k = e.target.closest('button')?.dataset.k; if (!k || !S) return; const v = S.v;
  if (HERR.some(x => x[0] === k)) { herr = k; toque = null; }
  else if (k === 'mpr') mpr ? cerrarMpr() : abrirMpr();
  else if (k === 'inv') v.inv = !v.inv; else if (k === 'rot') v.rot = (v.rot + (v.esp ? 270 : 90)) % 360; else if (k === 'esp') v.esp = !v.esp;
  else if (k === 'borra') { if (corte().ms.length) { corte().ms.pop(); recalibrar(corte()); } else aviso('No hay medidas en esta imagen.'); }
  else if (k === 'reini') Object.assign(v, { z: 1, x: 0, y: 0, rot: 0, esp: false }); else if (k === 'anon') { ocultar = !ocultar; rotularSeries(); } else if (k === 'desh') deshacer();
  botones(); pedir();
};

// ---------- Gestos ----------
const ded = new Map(); let g = null, ultimo = 0;
const loc = (e, c) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function ventana(dx, dy, base) { const k = Math.max(.25, base.ww / 300); S.v.ww = Math.max(1, base.ww + dx * k); S.v.wc = base.wc + dy * k; }
function zoomEn(x, y, f) { const v = S.v, r = cv.getBoundingClientRect(), z = lim(v.z * f, .3, 30), k = z / v.z, cx = x - r.width / 2, cy = y - r.height / 2; v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.z = z; }
cv.oncontextmenu = e => e.preventDefault();
cv.onpointerdown = e => {
  if (!S?.actual) return; try { cv.setPointerCapture(e.pointerId); } catch { } const p = loc(e, cv); ded.set(e.pointerId, p); parar();
  if (ded.size === 2) { if (g?.nueva) { const ms = corte().ms; if (g.o.t === 'ang' && g.o.p.length === 4) g.o.p.length = 2; else ms.splice(ms.indexOf(g.o), 1); } const [a, b] = [...ded.values()]; g = { t: 'pinza', d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; toque = null; pedir(); return; }
  if (ded.size > 2) return;
  const t = e.button === 2 ? 'vent' : e.button === 1 ? 'mover' : herr, m = matriz(), q = pt(m.inverse(), ...p), v = S.v, ms = corte().ms;
  if (e.timeStamp - ultimo < 300 && ['corte', 'vent', 'mover'].includes(t)) { Object.assign(v, { z: 1, x: 0, y: 0 }); pedir(); } ultimo = e.timeStamp;
  g = { t, p, v: { ...v }, i: S.i };
  if (['dist', 'ang', 'roi', 'cal'].includes(t)) {
    const radio = e.pointerType === 'mouse' ? 10 : 24; let mejor = radio;
    for (const o of ms) o.p.forEach((x, i) => { const s = pt(m, ...x), d = Math.hypot(s[0] - p[0], s[1] - p[1]); if (d < mejor) { mejor = d; g.o = o; g.k = i; } });
    if (!g.o) { let o = t === 'ang' && ms.at(-1)?.t === 'ang' && ms.at(-1).p.length === 2 ? ms.at(-1) : null; if (o) o.p.push(q, [...q]); else ms.push(o = { t, p: [q, [...q]] }); g.o = o; g.k = o.p.length - 1; g.nueva = true; }
  }
  if (t === 'sonda') { toque = q; pedir(); }
};
cv.onpointermove = e => {
  if (!ded.has(e.pointerId) || !g) return; const p = loc(e, cv); ded.set(e.pointerId, p); mano = true;
  if (g.t === 'pinza') { if (ded.size < 2) return; const [a, b] = [...ded.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; S.v.x += m[0] - g.m[0]; S.v.y += m[1] - g.m[1]; zoomEn(...m, d / Math.max(1, g.d)); g.d = d; g.m = m; return pedir(); }
  const dx = p[0] - g.p[0], dy = p[1] - g.p[1];
  if (g.t === 'corte') { const i = lim(g.i + Math.round(dy / Math.max(3, Math.min(14, cv.clientHeight * .8 / S.cortes.length))), 0, S.cortes.length - 1); if (i !== S.i) ir(i); }
  else if (g.t === 'vent') { if (!S.color) ventana(dx, dy, g.v); } else if (g.t === 'mover') { S.v.x = g.v.x + dx; S.v.y = g.v.y + dy; }
  else if (g.o) { g.o.p[g.k] = pt(matriz().inverse(), ...p); if (g.o.t === 'cal') recalibrar(corte()); } else if (g.t === 'sonda') toque = pt(matriz().inverse(), ...p);
  pedir();
};
function pedirReferencia(c, o, anular) {
  const quitar = x => { const i = c.ms.indexOf(x); if (i >= 0) c.ms.splice(i, 1); }, m = matriz(), [a, b] = o.p.map(p => pt(m, ...p)), D = $('dCal');
  if (anular || Math.hypot(a[0] - b[0], a[1] - b[1]) < 6) return quitar(o);
  const antes = referencia(c); $('fCal').value = antes ? String(antes.mm).replace('.', ',') : ''; $('eCal').hidden = true; D.returnValue = '';
  D.onclose = () => { if (D.returnValue === 'ok') { if (antes) quitar(antes); o.mm = medidaCal(); if (S.foto) herr = 'dist'; } else quitar(o); recalibrar(c); botones(); pedir(); };
  D.showModal(); $('fCal').select();
}
const medidaCal = () => { const t = $('fCal').value.trim().replace(',', '.'); return /^\d*\.?\d+$/.test(t) && +t > 0 && +t <= 2000 ? +t : 0; };
$('foCal').onsubmit = e => { e.preventDefault(); if (medidaCal()) $('dCal').close('ok'); else { $('eCal').hidden = false; $('fCal').focus(); } };
$('bCal').onclick = () => $('dCal').close('');
cv.onpointerup = cv.onpointercancel = e => {
  if (!ded.delete(e.pointerId)) return; if (ded.size) { return; }
  if (g?.nueva && g.o.t === 'cal') pedirReferencia(corte(), g.o, e.type === 'pointercancel');
  else if (g?.nueva) { const m = matriz(), a = pt(m, ...g.o.p[g.k]), b = pt(m, ...g.o.p[g.k - 1]); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 6) { if (g.o.p.length === 4) g.o.p.length = 2; else corte().ms.splice(corte().ms.indexOf(g.o), 1); } }
  mano = false; if (g?.t === 'vent') botones(); g = null; pedir();
};
// Safari de Mac no envía el pellizco del panel táctil como Ctrl + rueda, sino con eventos propios; sin esto ampliaría la página entera.
// Con los dedos en pantalla (iPhone, iPad) ya se encargan los punteros.
function pellizco(c, ded, zoom) {
  let k = 1; c.addEventListener('gesturestart', e => { e.preventDefault(); k = e.scale; });
  c.addEventListener('gesturechange', e => { e.preventDefault(); if (!ded.size) zoom(...loc(e, c), e.scale / k); k = e.scale; });
  c.addEventListener('gestureend', e => e.preventDefault());
}
pellizco(cv, ded, (x, y, f) => { if (!S?.actual) return; zoomEn(x, y, f); pedir(); });
let rueda = 0;
cv.addEventListener('wheel', e => { e.preventDefault(); if (!S?.actual) return; if (e.ctrlKey || e.metaKey || S.cortes.length < 2) { zoomEn(...loc(e, cv), Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015))); return pedir(); } rueda += e.deltaMode ? e.deltaY * 30 : e.deltaY; if (Math.abs(rueda) >= 30) { parar(); ir(S.i + Math.sign(rueda) * Math.max(1, Math.floor(Math.abs(rueda) / 100))); rueda = 0; } }, { passive: false });
addEventListener('keydown', e => {
  if (!S || $('dEtq').open || $('dCal').open || /INPUT/.test(e.target.tagName)) return; const d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, PageUp: -10, PageDown: 10 }[e.key];
  if (d && !mpr) { e.preventDefault(); parar(); ir(S.i + d); } else if (e.key === 'i') $('h-inv').click(); else if (mpr && e.key === 'z' && (e.ctrlKey || e.metaKey)) deshacer(); else if (mpr?.sel && (e.key === 'Delete' || e.key === 'Backspace')) $('e-quita')?.click(); else if (e.key === 'Delete' || e.key === 'Backspace') { if (!mpr) $('h-borra').click(); } else if (e.key === ' ' && !/BUTTON/.test(e.target.tagName) && !mpr && S.cortes.length > 1) { e.preventDefault(); $('bCine').click(); }
});

// ---------- 3D y tres planos ----------
const PLANOS = [['Axial', [1, 0, 0], [0, 1, 0]], ['Coronal', [1, 0, 0], [0, 0, -1]], ['Sagital', [0, 1, 0], [0, 0, -1]]], TINTE = ['#7fd0ff', '#ffd27f', '#9be39b'];
const VISTAS = [['Frente', [1, 0, 0], [0, 0, 1]], ['Detrás', [-1, 0, 0], [0, 0, 1]], ['Lado derecho', [0, -1, 0], [0, 0, 1]], ['Lado izquierdo', [0, 1, 0], [0, 0, 1]], ['Arriba', [1, 0, 0], [0, -1, 0]]];
const PV = PIEZAS.v, HUESO = { 1: 'el coxal derecho', 2: 'el coxal izquierdo', 3: 'el sacro', 4: 'el fémur derecho', 5: 'el fémur izquierdo' };
const aV = a => S.vol.ejes.map(e => PV.dot(e, a)); // de ejes del paciente a ejes del volumen
const tamV = () => S.vol.n.map((n, i) => n * S.vol.e[i]);
const indice = p => { const V = S.vol; let o = 0, m = 1; for (let i = 0; i < 3; i++) { const k = Math.floor(p[i] / V.e[i]); if (k < 0 || k >= V.n[i]) return -1; o += k * m; m *= V.n[i]; } return o; };
const uh0 = p => { const i = indice(p); return i < 0 ? -1024 : S.vol.d[i]; }, et0 = p => { const i = indice(p); return i < 0 ? 0 : S.etiq[i]; };

// ---------- Fractura simulada ----------
// El fragmento es la parte del fémur derecho por debajo de la línea de fractura. Se mueve con T(p) = R(p - O) + O + t.
const ID = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], mxv = (M, a) => M.map(f => PV.dot(f, a)), tra = M => M.map((_, i) => M.map(f => f[i])), mxm = (A, B) => { const C = tra(B); return A.map(f => C.map(c => PV.dot(f, c))); };
const giro = (e, a) => { const [x, y, z] = PV.uni(e), c = Math.cos(a), s = Math.sin(a), k = 1 - c; return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]]; };
const fragmento = () => S.bloque === 'fx' ? S.frag : null;
const linea = (f, p) => PV.dot(PV.sum(p, f.O, -1), f.n) + 1.5 * Math.sin(p[0] * .45 + p[1] * .2) + 1.3 * Math.sin(p[2] * .5 + p[1] * .4); // igual que en el sombreador
const fT = (f, p) => PV.sum(PV.sum(mxv(f.R, PV.sum(p, f.O, -1)), f.O), f.t), fInv = (f, p) => PV.sum(mxv(tra(f.R), PV.sum(PV.sum(p, f.O, -1), f.t, -1)), f.O);
const et = p => { const f = fragmento(); if (!f) return et0(p); const q = fInv(f, p), e = et0(q); if (e === 12 && linea(f, q) > 0) return e; const o = et0(p); return o === 12 && linea(f, p) > 0 ? 4 : o; };
const uh = p => { const f = fragmento(); if (!f) return uh0(p); const q = fInv(f, p), e = et0(q), h = uh0(q); if ((e & 7) === 4 && (e > 7 || h > 90) && linea(f, q) > .5) return h; const o = et0(p), k = uh0(p); return (o & 7) === 4 && (o > 7 || k > 90) && linea(f, p) > -.5 ? 40 : k; };
const NEJE = s => PV.uni([.8 * s, -.17, .57]); // eje del cuello, hacia la cabeza
function fracturar(tipo) {
  const n = NEJE(1).map(x => -x), O = PV.sum(S.cabezas[4], n, tipo === 'cuello' ? 27 : 52);
  S.frag = { tipo, O, n: tipo === 'cuello' ? n : PV.uni(PV.sum(n, [0, 0, -.12])), t: [0, 0, 0], R: ID }; desplazar();
}
function desplazar() { const f = S.frag; f.R = mxm(giro([0, 0, 1], -.3), giro([0, 1, 0], f.tipo === 'cuello' ? -.16 : -.26)); f.t = f.tipo === 'cuello' ? [-7, 5, 13] : [-9, 7, 11]; }
const medirFr = f => [Math.hypot(...f.t), Math.acos(lim((f.R[0][0] + f.R[1][1] + f.R[2][2] - 1) / 2, -1, 1)) * 180 / Math.PI];
const reducida = f => { const [a, b] = medirFr(f); return a <= 2 && b <= 5; };
const asas = f => { const [o, d] = S.ejes[4]; return [fT(f, o), fT(f, PV.sum(o, d, 70)), fT(f, f.O)]; };

async function abrirMpr() {
  parar(); const s = S, c0 = s.cortes[0], n = s.cortes.length;
  if (!s.vol) {
    const tope = Math.min(innerWidth, innerHeight) < 700 ? 256 : 512; let r = Math.max(1, Math.ceil(Math.max(c0.cols, c0.rows) / tope)); while (Math.floor(c0.cols / r) * Math.floor(c0.rows / r) * n * 2 > 130e6) r++;
    const nx = Math.floor(c0.cols / r), ny = Math.floor(c0.rows / r);
    try {
      const d = new Int16Array(nx * ny * n);
      for (let k = 0; k < n; k++) {
        const f = await cuadro(s.cortes[k]); let o = k * nx * ny;
        for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let a = 0; for (let j = 0; j < r; j++) for (let i = 0, p = (y * r + j) * f.w + x * r; i < r; i++) a += f.datos[p + i]; d[o++] = lim(a / (r * r) * f.pend + f.inter, -32768, 32767); }
        if (k % 6 === 0) await carga('Preparando la vista 3D', k / n);
      }
      s.vol = { d, n: [nx, ny, n], e: [c0.sx * r, c0.sy * r, s.dz], ejes: [c0.iop.slice(0, 3), c0.iop.slice(3), DICOM.cruz(c0.iop)] };
    } catch (e) { carga(null); return aviso(`No se ha podido preparar la vista 3D. ${e.message || ''}`); }
    carga(null); if (S !== s) return;
  }
  const V = s.vol, M = [0, 1, 2].map(i => V.ejes[i].map(Math.abs)); // eje del volumen que mejor sigue a cada eje del paciente
  const orden = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(p => [p, M[p[0]][0] + M[p[1]][1] + M[p[2]][2]]).sort((a, b) => b[1] - a[1])[0][0];
  s.bloque ||= 'fx'; s.guard ||= { fx: [], pr: [] }; s.piezas = s.guard[s.bloque]; if (s.etiq && !s.frag) fracturar('cuello');
  s.tres ||= { opaco: true, cabeza: false, alto: 0, vis: [true, true, true], iso: s.mod === 'CT' ? 160 : Math.round(s.v.wc) };
  mpr = { h3: s.etiq && !s.piezas.length ? 'frag' : null, c: V.n.map((x, i) => i === 2 ? s.i : x >> 1), sel: null, hist: [], pr: 3, p: PLANOS.map(([t, a, b]) => { const ia = a.findIndex(x => x), ib = b.findIndex(x => x), u = orden[ia], w = orden[ib]; return { t, u, w, k: 3 - u - w, fu: V.ejes[u][ia] * a[ia] < 0, fw: V.ejes[w][ib] * b[ib] < 0, tmp: document.createElement('canvas'), l: [letras(a.map(x => -x)), letras(a), letras(b.map(x => -x)), letras(b)] }; }) };
  mpr.p.push({ t: '3D', tres: true, l: ['', '', '', ''] });
  $('tres').replaceChildren(...mpr.p.map((p, i) => panel(p, i)));
  const q = mpr.p[3]; q.v3 = VISTA3D(q.gl);
  // El navegador puede quitar la tarjeta gráfica (reposo, fallo del proceso gráfico): sin esto el 3D se quedaría en negro.
  const vigente = () => mpr?.p[3] === q;
  q.gl.addEventListener('webglcontextlost', e => { if (vigente()) e.preventDefault(); });
  q.gl.addEventListener('webglcontextrestored', () => { if (!vigente()) return; const v = VISTA3D(q.gl); if (!v) return; v.volumen(V, s.etiq); q.v3 = v; q.key = ''; pedir(); });
  if (q.v3) { try { q.v3.volumen(V, s.etiq); } catch (e) { q.v3 = null; } }
  if (!q.v3) { q.div.remove(); mpr.p.pop(); mpr.pr = 0; aviso('Este navegador no permite la vista 3D. Se muestran solo los tres planos.'); } else verDesde(0);
  if (herr !== 'vent') herr = 'corte'; $('uno').hidden = true; $('tres').hidden = false; $('app').classList.add('en3d');
  if (s.piezas.length) mpr.sel = s.piezas.at(-1); if (s.frag && mpr.h3) mpr.c = s.frag.O.map((x, i) => Math.floor(x / V.e[i]));
  principal(mpr.pr); moverMpr(); if (s.avisos.length) aviso(s.avisos.join(' '));
}
function principal(i) { mpr.pr = i; mpr.p.forEach((p, k) => { p.div.classList.toggle('m', k === i); p.amp.hidden = k === i; }); botones(); pedir(); }
function verDesde(i) { const [, r, u] = VISTAS[i], c = mpr.p[3].cam = { R: aV(r), U: aV(u), cen: tamV().map(x => x / 2), pan: [0, 0], z: 1 }; c.F = PV.cruz(c.U, c.R); pedir(); }

function panel(p, i) {
  const V = S.vol, d = p.div = document.createElement('div'), c = p.cv = document.createElement('canvas'); c.setAttribute('aria-label', p.t);
  if (p.tres) { p.gl = document.createElement('canvas'); p.gl.className = 'gl'; d.append(p.gl); } d.append(c);
  const T = document.createElement('div'); T.className = 'txt si'; T.style.color = TINTE[i] || ''; T.textContent = p.t; d.append(T);
  p.info = document.createElement('div'); p.info.className = p.tres ? 'txt sd' : 'txt ii'; d.append(p.info);
  p.let = ['o', 'e', 'n', 's'].map((k, j) => { const o = document.createElement('div'); o.className = 'or ' + k; o.textContent = p.l[j]; d.append(o); return o; });
  p.amp = document.createElement('button'); p.amp.className = 'amp'; p.amp.setAttribute('aria-label', `Ampliar ${p.t}`); p.amp.innerHTML = '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>'; p.amp.onclick = () => principal(mpr.p.indexOf(p)); d.append(p.amp);
  const ded = new Map(); let g = null;
  const cruzar = e => { const q = p.proy(), [x, y] = loc(e, c), P = aPunto(q, x, y, centroCruz()); for (const k of [p.u, p.w]) mpr.c[k] = lim(Math.floor(P[k] / V.e[k]), 0, V.n[k] - 1); moverMpr(); };
  c.oncontextmenu = e => e.preventDefault();
  c.onpointerdown = e => {
    try { c.setPointerCapture(e.pointerId); } catch { } const x = loc(e, c); ded.set(e.pointerId, x);
    if (ded.size === 2) { if ((g?.pz || g?.t === 'frag') && g.movida) deshacer(); const [a, b] = [...ded.values()]; g = p.tres ? { t: 'pinza', d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } : null; return; } if (ded.size > 2) return;
    const pz = e.button === 2 ? null : tocarPieza(p, x, e.pointerType === 'mouse' ? 9 : 22);
    const fa = !pz && mpr.h3 === 'frag' && fragmento() && e.button !== 2 ? asas(S.frag).slice(0, 2).findIndex(P => { const a = aPant(p.proy(), P); return Math.hypot(a[0] - x[0], a[1] - x[1]) < (e.pointerType === 'mouse' ? 14 : 26); }) : -1;
    if (pz) { g = { t: 'pieza', ...pz, x, ini: JSON.parse(JSON.stringify(pz.pz)) }; if (mpr.sel !== pz.pz) { mpr.sel = pz.pz; mpr.h3 = null; botones(); } }
    else if (fa >= 0) g = { t: 'frag', x, gira: fa === 1, ini: JSON.parse(JSON.stringify(S.frag)) };
    else if (p.tres) g = { t: e.button === 1 || e.button === 2 || e.shiftKey ? 'pan' : 'girar', x, x0: x };
    else { g = { t: herr === 'vent' || e.button === 2 ? 'vent' : 'cruz', x, v: { ...S.v } }; if (g.t === 'cruz') cruzar(e); }
    pedir();
  };
  c.onpointermove = e => {
    if (!ded.has(e.pointerId) || !g) return; const x = loc(e, c), dx = x[0] - g.x?.[0], dy = x[1] - g.x?.[1]; ded.set(e.pointerId, x);
    if (g.t === 'pieza') { if (!g.movida) { if (Math.hypot(dx, dy) < 3) return; g.movida = true; guardar(); } mpr.mano = true; moverPieza(p, g, dx, dy); }
    else if (g.t === 'frag') {
      if (!g.movida) { if (Math.hypot(dx, dy) < 3) return; g.movida = true; guardar(); } mpr.mano = true; const q = p.proy(), D = PV.sum(q.a.map(x => x * dx / q.s), q.b, dy / q.s), f = S.frag, i = g.ini;
      if (!g.gira) f.t = PV.sum(i.t, D); else { const [, b, o] = asas(i), u = PV.uni(PV.sum(b, o, -1)), w = PV.uni(PV.sum(PV.sum(b, D), o, -1)), e = PV.cruz(u, w), n = Math.hypot(...e); if (n > 1e-5) f.R = mxm(giro(e, Math.asin(Math.min(1, n))), i.R); }
      editor();
    }
    else if (g.t === 'pinza') { if (ded.size < 2) return; const [a, b] = [...ded.values()], D = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = p.proy().s; p.cam.pan = [p.cam.pan[0] + (m[0] - g.m[0]) / k, p.cam.pan[1] - (m[1] - g.m[1]) / k]; zoom3(p, ...m, D / Math.max(1, g.d)); g.d = D; g.m = m; mpr.mano = true; }
    else if (g.t === 'girar') { mpr.mano = true; rotar(p.cam, dx * .009, dy * .009); g.x = x; }
    else if (g.t === 'pan') { const k = p.proy().s; mpr.mano = true; p.cam.pan = [p.cam.pan[0] + dx / k, p.cam.pan[1] - dy / k]; g.x = x; }
    else if (g.t === 'vent') ventana(dx, dy, g.v); else cruzar(e);
    pedir();
  };
  c.onpointerup = c.onpointercancel = e => { if (!ded.delete(e.pointerId)) return; if (g?.t === 'girar' && mpr.sel && Math.hypot(g.x[0] - g.x0[0], g.x[1] - g.x0[1]) < 1 && !mpr.mano) { mpr.sel = null; } if (!ded.size) { mpr.mano = false; g = null; botones(); } else if (g?.t === 'pinza') g = null; pedir(); };
  c.addEventListener('wheel', e => { e.preventDefault(); if (p.tres) { zoom3(p, ...loc(e, c), Math.exp(-e.deltaY * .0015)); moviendo(); } else { mpr.c[p.k] = lim(mpr.c[p.k] + Math.sign(e.deltaY), 0, V.n[p.k] - 1); moverMpr(); } pedir(); }, { passive: false });
  pellizco(c, ded, (x, y, f) => { if (!p.tres) return; zoom3(p, x, y, f); moviendo(); pedir(); });
  // Proyección del panel: a la derecha, b hacia abajo, s píxeles por mm, o origen en pantalla
  p.proy = () => {
    const w = c.clientWidth, h = c.clientHeight, t = tamV();
    if (p.tres) { const m = p.cam, ext = a => t.reduce((x, y, i) => x + Math.abs(a[i]) * y, 0), s = Math.min(w / ext(m.ref ? m.ref[0] : (m.ref = [m.R, m.U])[0]), h / ext(m.ref[1])) * .94 * m.z; return { a: m.R, b: m.U.map(x => -x), s, x: w / 2 + (m.pan[0] - PV.dot(m.cen, m.R)) * s, y: h / 2 - (m.pan[1] - PV.dot(m.cen, m.U)) * s }; }
    const W = t[p.u], H = t[p.w], s = Math.min(w / W, h / H), a = [0, 0, 0], b = [0, 0, 0]; a[p.u] = p.fu ? -1 : 1; b[p.w] = p.fw ? -1 : 1; const X = (w - W * s) / 2, Y = (h - H * s) / 2;
    return { a, b, s, x: X + (p.fu ? W * s : 0), y: Y + (p.fw ? H * s : 0), g: { x: X, y: Y, w: W * s, h: H * s } };
  };
  return d;
}
const aPant = (q, P) => [q.x + PV.dot(P, q.a) * q.s, q.y + PV.dot(P, q.b) * q.s];
const aPunto = (q, x, y, base) => { const [X, Y] = aPant(q, base); return PV.sum(PV.sum(base, q.a, (x - X) / q.s), q.b, (y - Y) / q.s); };
const centroCruz = () => mpr.c.map((x, i) => (x + .5) * S.vol.e[i]);
const zoom3 = (p, x, y, f) => { const a = p.proy(), z = lim(p.cam.z * f, .5, 12), P = aPunto(a, x, y, p.cam.cen); p.cam.z = z; const b = p.proy(), [X, Y] = aPant(b, P); p.cam.pan = [p.cam.pan[0] + (x - X) / b.s, p.cam.pan[1] - (y - Y) / b.s]; };
function rotar(c, dx, dy) { const g = (a, b, t) => [PV.sum(a.map(x => x * Math.cos(t)), b, Math.sin(t)), PV.sum(b.map(x => x * Math.cos(t)), a, -Math.sin(t))]; [c.R, c.F] = g(c.R, c.F, dx); [c.F, c.U] = g(c.F, c.U, -dy); c.R = PV.uni(c.R); c.F = PV.uni(PV.cruz(c.U, c.R)); c.U = PV.uni(PV.cruz(c.R, c.F)); }
let tMov; function moviendo() { mpr.mano = true; clearTimeout(tMov); tMov = setTimeout(() => { if (mpr) { mpr.mano = false; pedir(); } }, 180); }
function moverMpr() { S.i = mpr.c[2]; $('rCorte').value = S.i; $('oCorte').textContent = `${S.i + 1} / ${S.cortes.length}`; pedir(); }
function cerrarMpr() { const q = mpr.p[3]; q?.gl?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); mpr = null; $('app').classList.remove('en3d'); $('edi').hidden = $('blq').hidden = true; $('uno').hidden = false; $('tres').hidden = true; $('tres').replaceChildren(); if (S) { clave = ''; ir(S.i); } }

// ---------- Piezas ----------
const guardar = () => { mpr.hist.push(JSON.stringify([S.piezas, S.piezas.indexOf(mpr.sel), S.frag, S.tres.alto, mpr.h3])); if (mpr.hist.length > 60) mpr.hist.shift(); };
function deshacer() { const h = mpr.hist.pop(); if (!h) return aviso('No hay nada que deshacer.'); const [l, i, f, a, k] = JSON.parse(h); S.piezas = S.guard[S.bloque] = l; mpr.sel = l[i] || null; if (f) S.frag = f; S.tres.alto = a; mpr.h3 = k; seguir(); botones(); }
const foco = z => z.t === 'vas' ? PIEZAS.centroCabeza(z) : z.t === 'cla' ? PIEZAS.cefalico(z) : ['cot', 'hem', 'rec'].includes(z.t) ? z.p : PIEZAS.punta(z); // punto que siguen los planos
function seguir() { if (mpr.sel) { const t = foco(mpr.sel); mpr.c = t.map((x, i) => lim(Math.floor(x / S.vol.e[i]), 0, S.vol.n[i] - 1)); } moverMpr(); editor(); }
function tocarPieza(p, x, rad) {
  const q = p.proy(), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (mpr.sel) { const t = D(aPant(q, PIEZAS.punta(mpr.sel)), x), c = D(aPant(q, mpr.sel.p), x); if (Math.min(t, c) < rad) return { pz: mpr.sel, modo: t <= c ? 'punta' : ['cot', 'hem', 'rec'].includes(mpr.sel.t) ? 'cuerpo' : 'cabeza' }; }
  let mejor = null, m = rad * .7;
  for (const z of S.piezas) for (const [a, b, r] of PIEZAS.segmentos(z)) { const A = aPant(q, a), B = aPant(q, b), l = D(A, B) ** 2, t = l ? lim(((x[0] - A[0]) * (B[0] - A[0]) + (x[1] - A[1]) * (B[1] - A[1])) / l, 0, 1) : 0, d = D([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], x) - r * q.s; if (d < m) { m = d; mejor = { pz: z, modo: 'cuerpo' }; } }
  return mejor;
}
function moverPieza(p, g, dx, dy) {
  const q = p.proy(), D = PV.sum(q.a.map(x => x * dx / q.s), q.b, dy / q.s), z = g.pz, i = g.ini, punta = PIEZAS.punta(i);
  if (g.modo === 'cuerpo') z.p = PV.sum(i.p, D); else { z.g = [...i.g]; if (g.modo === 'punta') { z.p = [...i.p]; PIEZAS.girarA(z, PV.sum(PV.sum(punta, D), i.p, -1)); } else { PIEZAS.girarA(z, PV.sum(punta, PV.sum(i.p, D), -1)); z.p = PV.sum(punta, z.d, -PIEZAS.lon(z)); } }
  seguir();
}
// Rayo desde la pantalla hasta la superficie del hueso
function picar(p, x, y) {
  const c = p.cam, o = PV.sum(aPunto(p.proy(), x, y, c.cen), c.F, -400), t = S.tres, vale = P => { const i = indice(P); if (i < 0 || uh(P) <= t.iso) return false; if (!S.etiq) return true; const l = et(P) & 7; return t.vis[l > 3 ? 0 : l === 3 ? 2 : 1]; };
  for (let k = 0; k < 800; k += .7) { const P = PV.sum(o, c.F, k); if (vale(P)) { let n = [0, 0, 0]; for (let a = -4; a <= 4; a += 2) for (let b = -4; b <= 4; b += 2) for (let e = -4; e <= 4; e += 2) if (!vale(PV.sum(P, [a, b, e]))) n = PV.sum(n, [a, b, e]); return { P, n: Math.hypot(...n) ? PV.uni(n) : c.F.map(x => -x) }; } }
  return null;
}
const hastaSalir = (P, d, l, max = 200) => { let k = 0, u = 0; for (; k < max; k += .5) if (et(PV.sum(P, d, k)) === l + 8) u = k; else if (k - u > 4) break; return u; };
function orientar(z, P, n) { // en el fémur apunta al centro de la cabeza; en el resto, perpendicular a la superficie
  if (['vas', 'cot', 'hem'].includes(z.t)) return protesis(z, P); if (z.t === 'cla') return clavo(z, P);
  const l = S.etiq ? et(P) & 7 : 0, C = S.cabezas?.[l]; let d = n.map(x => -x); z.p = P; z.g = aV([0, 0, 1]);
  if (z.t === 'rec') { if (C) z.g = S.ejes[l][1].map(x => -x); PIEZAS.girarA(z, C ? PV.uni(PV.sum(d, S.ejes[l][1], -PV.dot(d, S.ejes[l][1]))) : d); return z; }
  if (C && z.t !== 'cor') { const w = PV.sum(C, P, -1); if (Math.hypot(...w) > 35) { d = PV.uni(w); const T = PIEZAS.TIPOS[z.t]; z.L = lim(Math.floor((Math.hypot(...w) + hastaSalir(C, d, l) - 6) / T.paso) * T.paso, T.min, T.max); } }
  PIEZAS.girarA(z, d); return z;
}
const izq = P => PV.dot(PV.sum(P, tamV(), -.5), aV([1, 0, 0])) > 0; // lado izquierdo del paciente
function protesis(z, P) { // en la cadera de ejemplo encaja con el centro de la cabeza femoral y el eje del fémur
  const l = izq(P) ? 5 : 4, m = l === 5 ? -1 : 1, C = S.cabezas?.[l]; // m: hacia dentro
  if (z.t === 'hem') { z.p = C ? [...C] : P; z.g = aV([0, 0, 1]); if (C) z.L = lim(Math.round(S.radios[l] * 2), 38, 60); PIEZAS.girarA(z, aV([m * .77, 0, .64])); return z; }
  if (z.t === 'cot') { const r = Math.PI / 180, I = 42 * r, A = 16 * r; z.p = C ? [...C] : P; z.g = aV([0, 0, 1]); PIEZAS.girarA(z, aV([m * Math.cos(A) * Math.sin(I), Math.sin(A), Math.cos(A) * Math.cos(I)])); return z; }
  if (!C) { z.p = P; z.g = aV([m, 0, 0]); PIEZAS.girarA(z, aV([m * .09, 0, -1])); return z; }
  const [o, d] = S.ejes[l], w = PV.sum(C, o, -1), k = PV.dot(w, d), pie = PV.sum(o, d, k), g = PV.sum(C, pie, -1), T = PIEZAS.TIPOS.vas;
  z.L = lim(Math.round((Math.hypot(...g) - 34) / 2), T.min, T.max); z.g = PV.uni(g); z.p = PV.sum(pie, d, PIEZAS.offset(z.L) * .8391); PIEZAS.girarA(z, d); return z;
}
function clavo(z, P) { // por el eje del fémur, con el tornillo cefálico hacia el centro de la cabeza
  const l = izq(P) ? 5 : 4, m = l === 5 ? -1 : 1, C = S.cabezas?.[l]; if (!C) { z.p = P; z.g = aV([m, 0, 0]); PIEZAS.girarA(z, aV([m * .09, 0, -1])); return z; }
  const [o, d] = S.ejes[l], w = PV.sum(C, o, -1), k = PV.dot(w, d), pie = PV.sum(o, d, k), g = PV.sum(C, pie, -1), a = Math.hypot(...g); z.g = PV.uni(g); z.p = PV.sum(pie, d, a * .8391 - 50); z.L = lim(Math.floor((a / .766 + S.radios[l] - 7) / 5) * 5, 60, 100); PIEZAS.girarA(z, d); return z;
}
const nueva = t => ({ t, L: PIEZAS.TIPOS[t].L, p: [0, 0, 0], d: [1, 0, 0], g: [0, 0, 1] });
function ponerTocando(t) { // sin arrastrar: la coloca en un sitio razonable
  guardar(); const z = nueva(t);
  if (t === 'cla') clavo(z, S.etiq ? [0, 0, 0] : centroCruz());
  else if (t === 'rec' && S.etiq) { const [o, d] = S.ejes[4], w = PV.uni(PV.sum([-1, 0, 0], d, d[0])), c = PV.sum(o, d, 42); orientar(z, PV.sum(c, w, hastaSalir(c, w, 4, 40)), w); }
  else if (['vas', 'cot', 'hem'].includes(t)) { const s = aV([1, 0, 0]), c = tamV().map(x => x / 2), hay = S.piezas.some(x => x.t === t && izq(foco(x))); protesis(z, PV.sum(c, s, hay ? -60 : 60)); }
  else if (S.etiq) {
    const n = S.piezas.filter(x => x.t === t).length, lado = 4, s = lado === 4 ? 1 : -1, d = PV.uni([.8 * s, -.17, .57]), up = PV.uni([-.57 * s, 0, .8]), of = [[0, -5, 0], [0, 6, 6], [0, 6, -6]][n % 3];
    let C = S.cabezas[lado]; if (t !== 'dhs') C = PV.sum(PV.sum(C, up, of[1]), [0, 1, 0], of[2]);
    const T = PIEZAS.TIPOS[t], at = hastaSalir(C, d.map(x => -x), lado), ad = hastaSalir(C, d, lado); z.g = up;
    z.p = PV.sum(C, d, -at); PIEZAS.girarA(z, d); if (t !== 'cor') z.L = lim(Math.floor((at + ad - 6) / T.paso) * T.paso, T.min, T.max);
  } else { const p = mpr.p[3], r = p?.v3 && picar(p, p.cv.clientWidth / 2, p.cv.clientHeight / 2); r ? orientar(z, r.P, r.n) : (z.p = centroCruz()); }
  S.piezas.push(z); elegir(z);
}
function elegir(z) { if (fragmento() && !reducida(S.frag)) aviso('La fractura no está reducida. Redúcela antes de fijarla para que la pieza quede bien.'); mpr.h3 = null; mpr.sel = z; S.tres.opaco = false; seguir(); botones(); }
function arrastreNuevo(e, t) { // arrastrar desde la bandeja hasta el hueso
  const x0 = e.clientX, y0 = e.clientY, id = e.pointerId, sube = e.pointerType === 'mouse' ? 0 : 44; let z = null, va = false; const f = $('fant');
  const mov = ev => {
    if (ev.pointerId !== id) return; if (!va) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 9) return; va = true; guardar(); f.innerHTML = `<svg viewBox="0 0 24 24"><path d="${PIEZAS.TIPOS[t].ico}"/></svg>`; }
    const X = ev.clientX, Y = ev.clientY - sube; f.hidden = false; f.style.transform = `translate(${X - 24}px,${Y - 24}px)`; let hit = null;
    for (const p of mpr.p) { const r = p.cv.getBoundingClientRect(), x = X - r.left, y = Y - r.top; if (x < 0 || y < 0 || x > r.width || y > r.height) continue; if (p.tres) hit = picar(p, x, y); else { const P = aPunto(p.proy(), x, y, centroCruz()); if (indice(P) >= 0) hit = { P, n: PV.uni(PV.sum(P, tamV(), -.5)) }; } }
    if (hit) { if (!z) { z = nueva(t); S.piezas.push(z); elegir(z); } z.L = PIEZAS.TIPOS[t].L; orientar(z, hit.P, hit.n); mpr.mano = true; f.hidden = true; mpr.fijo = true; pedir(); editor(); }
  };
  const fin = ev => {
    if (ev.pointerId !== id) return; removeEventListener('pointermove', mov); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin); f.hidden = true; if (!mpr) return; mpr.mano = false;
    if (ev.type === 'pointercancel' && !va) return; if (!va) ponerTocando(t); else if (z) seguir(); else { mpr.hist.pop(); aviso('Suelta la pieza encima del hueso.'); } pedir();
  };
  addEventListener('pointermove', mov); addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
}
function estado(z) { // dónde queda la pieza respecto al hueso
  if (z.t === 'hem') { if (!S.etiq) return ['Sin referencia de la cabeza en este estudio', false]; const l = izq(z.p) ? 5 : 4, a = Math.hypot(...PV.sum(z.p, S.cabezas[l], -1)), o = S.radios[l] * 2; return [`La cabeza original mide unos ${fmt(o, 0)} mm; centro a ${fmt(a, 0)} mm`, Math.abs(z.L - o) > 2 || a > 3]; }
  if (z.t === 'rec') { if (!S.etiq) return ['Sin referencia del hueso en este estudio', false]; const B = PIEZAS.base(z), k = Array.from({ length: z.L }, (_, i) => { let n = 0; for (let x = 0; x < 34; x += .5) { const P = PIEZAS.aMundo(z, [x, (i - (z.L - 1) / 2) * 16, 0], B); if (et(P) > 7 && uh(P) > 500) n |= x < 14 ? 1 : 2; } return n; }), b = k.filter(x => x === 3).length; return [`${b} de ${z.L} tornillos cogen las dos corticales`, b < z.L]; }
  const fr = fragmento();
  if ((z.t === 'dhs' || z.t === 'cla') && S.etiq) { // distancia punta-ápice (Baumgaertner): suma en proyección frontal y lateral
    const P = foco(z), l = izq(P) ? 5 : 4, N = NEJE(l === 5 ? -1 : 1), A = PV.sum(S.cabezas[l], N, hastaSalir(S.cabezas[l], N, l, 40)), D = PV.sum(P, A, -1), T = Math.hypot(D[0], D[2]) + Math.hypot(D[1], D[2]); if (et(P) !== l + 8) return ['La punta sale de la cabeza femoral', true]; return [`Distancia punta-ápice ${fmt(T, 0)} mm${T > 25 ? ': mejor 25 o menos' : ''}`, T > 25];
  }
  if (fr && (z.t === 'can' || z.t === 'agu') && !izq(z.p) && et(PIEZAS.punta(z)) > 7) { if (linea(fr, PIEZAS.punta(z)) > 0) return ['No cruza la fractura', true]; if (z.t === 'can' && linea(fr, PV.sum(z.p, z.d, z.L - 31.5)) > 0) return ['La rosca cruza la fractura: no comprime', true]; }
  const mas = x => (Math.round(x) > 0 ? '+' : '') + fmt(Math.round(x) + 0, 0);
  if (z.t === 'cot') { const E = S.vol.ejes, a = [0, 1, 2].map(i => -(E[0][i] * z.d[0] + E[1][i] * z.d[1] + E[2][i] * z.d[2])), g = 180 / Math.PI, I = Math.atan2(Math.abs(a[0]), -a[2]) * g, A = Math.asin(lim(-a[1], -1, 1)) * g, mal = I < 30 || I > 50 || A < 5 || A > 25; return [`Inclinación ${fmt(I, 0)}°, anteversión ${fmt(A, 0)}°${mal ? ': fuera de lo habitual' : ''}${S.etiq ? `. Cobertura ósea ${fmt(cobertura(z), 0)} %` : ''}`, mal]; }
  if (z.t === 'vas') {
    if (!S.etiq) return ['Sin referencia del fémur en este estudio', false]; const h = foco(z), l = izq(h) ? 5 : 4, [, d] = S.ejes[l], D = PV.sum(h, S.cabezas[l], -1), a = -PV.dot(D, d), w = PV.sum(S.cabezas[l], S.ejes[l][0], -1), g = PV.uni(PV.sum(w, d, -PV.dot(w, d))), P = PIEZAS.superficie(z, 14).filter(p => indice(p) >= 0), f = P.filter(p => et(p) !== l + 8).length / Math.max(1, P.length);
    return f > .03 ? ['El vástago se sale del fémur', true] : [`Longitud de la pierna ${mas(a)} mm, desplazamiento lateral ${mas(PV.dot(D, g))} mm`, Math.abs(a) > 10];
  }
  const t = PIEZAS.punta(z); if (!S.etiq) return [`Punta: ${fmt(uh(t), 0)}${unidad()}`, false];
  const e = et(t), l = e & 7, h = new Set(); for (let k = 0; k <= z.L; k += .7) { const x = et(PV.sum(z.p, z.d, k)); if (x > 7) h.add(x & 7); }
  if ([...h].some(x => x > 3) && [...h].some(x => x < 3)) return ['Atraviesa la articulación de la cadera', true];
  if (e < 8) return [h.size ? 'La punta sale del hueso' : 'Fuera del hueso', true];
  let m = 40; for (let i = 0; i < 160; i++) { const c = 1 - 2 * (i + .5) / 160, s = Math.sqrt(1 - c * c), a = i * 2.39996, d = [s * Math.cos(a), s * Math.sin(a), c]; for (let k = 0; k < m; k += .5) if (et(PV.sum(t, d, k)) !== e) { m = k; break; } }
  return [`Punta en ${HUESO[l]}, a ${fmt(m, 0)} mm del borde`, m < 3];
}
function cobertura(z) { // parte de la cúpula con hueso de la pelvis a menos de 4 mm
  const B = PIEZAS.base(z), R = z.L / 2; let n = 0, t = 0; for (let i = 0; i < 240; i++) { const x = (i + .5) / 240, r = Math.sqrt(1 - x * x), a = i * 2.39996, u = [x, r * Math.cos(a), r * Math.sin(a)]; t++; for (let k = -1; k <= 4; k++) { const e = et0(PIEZAS.aMundo(z, u.map(q => q * (R + k)), B)); if (e === 9 || e === 10) { n++; break; } } } return n / t * 100;
}
// Movilidad hasta que el cuello del vástago toca el borde del cotilo. No tiene en cuenta choques de hueso ni partes blandas.
function movilidad() {
  const c = S.piezas.filter(z => z.t === 'cot').at(-1), v = c && S.piezas.filter(z => z.t === 'vas').sort((a, b) => Math.hypot(...PV.sum(foco(a), c.p, -1)) - Math.hypot(...PV.sum(foco(b), c.p, -1)))[0]; if (!v) return ['Coloca un vástago y un cotilo', true];
  const h = Math.hypot(...PV.sum(foco(v), c.p, -1)); if (h > 4) return [`La cabeza está a ${fmt(h, 0)} mm del centro del cotilo`, true];
  const E = S.vol.ejes, pac = a => [0, 1, 2].map(i => E[0][i] * a[0] + E[1][i] * a[1] + E[2][i] * a[2]), B = PIEZAS.base(v), cue = pac([0, 1, 2].map(i => -(B[0][i] * PIEZAS.CUE[0] + B[1][i] * PIEZAS.CUE[1]))), ab = pac(c.d.map(x => -x)), lado = izq(c.p) ? 1 : -1, r = Math.PI / 180, cono = Math.PI / 2 - Math.asin(6.2 / 17);
  const tope = f => { let a = 0; while (a < 150 && Math.acos(lim(PV.dot(PV.uni(mxv(f(a * r), cue)), ab), -1, 1)) < cono) a++; return Math.max(0, a - 1); }, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const m = [['Flexión', tope(a => giro(X, -a)), 110], ['extensión', tope(a => giro(X, a)), 30], ['abducción', tope(a => giro(Y, -a * lado)), 40], ['rotación interna a 90°', tope(a => mxm(giro(X, -Math.PI / 2), giro(Z, -a * lado))), 30]], mal = m.filter(x => x[1] < x[2]);
  return [m.map(x => `${x[0]} ${x[1]}°`).join(', ') + (mal.length ? `. Limitada: ${mal.map(x => x[0].toLowerCase()).join(', ')}` : ''), !!mal.length];
}
function editor() {
  const z = mpr?.sel, h = mpr?.h3; $('edi').hidden = !z && !h; if (!z && !h) return; let t, e, B;
  const hacer = f => () => { guardar(); f(); seguir(); botones(); };
  if (z) {
    const T = PIEZAS.TIPOS[z.t], L = k => hacer(() => { const c = z.t === 'vas' && foco(z); z.L = lim(z.L + k * T.paso, T.min, T.max); if (c) z.p = PV.sum(z.p, z.d, PV.dot(PV.sum(c, foco(z), -1), z.d)); });
    t = PIEZAS.nombre(z); e = estado(z); const n = z.t === 'rec' ? ['Menos orificios', 'Más orificios'] : z.t === 'cla' ? ['Tornillo más corto', 'Tornillo más largo'] : T.talla ? ['Más pequeño', 'Más grande'] : ['Más corto', 'Más largo'];
    B = [['corta', n[0], L(-1), z.L <= T.min], ['larga', n[1], L(1), z.L >= T.max], ['mete', 'Meter 1 mm', hacer(() => z.p = PV.sum(z.p, z.d))], ['saca', 'Sacar 1 mm', hacer(() => z.p = PV.sum(z.p, z.d, -1))]];
    if (['dhs', 'vas', 'cla', 'rec'].includes(z.t)) B.push(['gira', 'Girar 5°', hacer(() => { const w = PV.cruz(z.d, z.g), a = Math.PI / 36; z.g = PV.uni(PV.sum(z.g.map(x => x * Math.cos(a)), w, Math.sin(a))); })]);
    B.push(['quita', 'Quitar', hacer(() => { S.piezas.splice(S.piezas.indexOf(z), 1); mpr.sel = null; })]);
  } else if (h === 'frag') {
    const f = S.frag, [a, g] = medirFr(f), ok = reducida(f), eje = S.ejes[4][1], rot = k => hacer(() => f.R = mxm(giro([0, 0, 1], k * Math.PI / 36), f.R)); t = f.tipo === 'cuello' ? 'Fractura de cuello femoral' : 'Fractura pertrocantérea'; e = [ok ? `Reducida: ${fmt(a)} mm y ${fmt(g, 0)}°` : `Desplazamiento ${fmt(a, 0)} mm, giro ${fmt(g, 0)}°`, !ok];
    B = [['reduce', 'Reducir', hacer(() => { f.t = [0, 0, 0]; f.R = ID; }), a + g < .01], ['tracc', 'Tracción 2 mm', hacer(() => f.t = PV.sum(f.t, eje, 2))], ['rint', 'Rotar hacia dentro 5°', rot(1)], ['rext', 'Rotar hacia fuera 5°', rot(-1)], ['desp', 'Desplazar', hacer(desplazar)], ['tipo', f.tipo === 'cuello' ? 'Cambiar a pertrocantérea' : 'Cambiar a cuello', hacer(() => fracturar(f.tipo === 'cuello' ? 'pertro' : 'cuello'))]];
  } else if (h === 'corte') {
    const v = S.piezas.filter(z => z.t === 'vas').at(-1); t = 'Corte del cuello'; e = v ? [`A ${fmt(PIEZAS.offset(v.L) / .766 - PIEZAS.cuello(v) - S.tres.alto, 0)} mm del centro de la cabeza`, false] : ['Coloca antes un vástago', true]; const m = k => hacer(() => S.tres.alto = lim(S.tres.alto + k, -8, 20));
    B = [['alto', 'Más alto 1 mm', m(1), !v], ['bajo', 'Más bajo 1 mm', m(-1), !v], ['verc', S.tres.cabeza ? 'Quitar la cabeza' : 'Mostrar la cabeza', () => { S.tres.cabeza = !S.tres.cabeza; botones(); pedir(); }, !v]];
  } else { t = 'Movilidad'; e = movilidad(); B = []; }
  $('eTxt').textContent = t; $('eEst').textContent = e[0]; $('eEst').className = e[1] ? 'mal' : '';
  const x = $('eBot').scrollLeft; $('eBot').replaceChildren(...B.map(([id, n, f, no]) => { const b = document.createElement('button'); b.id = 'e-' + id; b.textContent = n; b.disabled = !!no; b.onclick = f; return b; })); $('eBot').scrollLeft = x;
}

// ---------- Bloques: fracturas y prótesis ----------
const TOOLS = { fx: [['frag', 'Fractura', 'M8 3v6l3 2-4 2 4 2v6M16 3v7l-3 2 4 1.500-3 2V21']], pr: [['corte', 'Corte', 'M4 20L20 4M7 4h6v6M10 14l7 7'], ['mov', 'Movilidad', 'M12 4v9l6 5M12 4a9 9 0 109 9M21 9v4h-4']] };
const btn = (a, k, t, d) => `<button id="z-${k}" data-${a}="${k}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg>${t}</button>`;
function bandeja() {
  const b = S.bloque; $('blq').hidden = false; for (const k of ['fx', 'pr']) $('q-' + k).setAttribute('aria-pressed', k === b);
  if ($('band').dataset.b !== b + !!S.etiq) { $('band').dataset.b = b + !!S.etiq; $('band').innerHTML = (S.etiq ? TOOLS[b].map(([k, t, d]) => btn('h', k, t, d)).join('') : '') + PIEZAS.BLOQUES[b].map(k => btn('z', k, PIEZAS.TIPOS[k].corto, PIEZAS.TIPOS[k].ico)).join('') + '<hr>'; $('herr').scrollLeft = 0; }
  for (const x of $('band').querySelectorAll('[data-h]')) x.setAttribute('aria-pressed', x.dataset.h === mpr.h3);
}
function cambiarBloque(b) {
  if (S.bloque === b) return; S.bloque = b; S.piezas = S.guard[b]; mpr.hist.length = 0; mpr.sel = S.piezas.at(-1) || null; mpr.h3 = null;
  if (S.etiq && b === 'pr' && !S.visto) { S.visto = true; ponerTocando('cot'); ponerTocando('vas'); mpr.hist.length = 0; } else if (b === 'fx' && S.frag && !S.piezas.length) mpr.h3 = 'frag';
  seguir(); botones();
}
$('blq').onclick = e => { const k = e.target.closest('button')?.id; if (!k || !mpr) return; if (k === 'q-sal') { cerrarMpr(); botones(); } else if (k === 'q-mat') material(); else cambiarBloque(k.slice(2)); };
$('band').addEventListener('pointerdown', e => { const b = e.target.closest('[data-z]'); if (b && mpr && !e.button) arrastreNuevo(e, b.dataset.z); });
$('band').addEventListener('click', e => { const h = e.target.closest('[data-h]')?.dataset.h, z = e.target.closest('[data-z]')?.dataset.z; if (!mpr) return; if (h) { mpr.sel = null; mpr.h3 = mpr.h3 === h ? null : h; if (h === 'frag') mpr.c = S.frag.O.map((x, i) => Math.floor(x / S.vol.e[i])); botones(); moverMpr(); } else if (z && !e.detail) ponerTocando(z); });
function material() { // lista de lo colocado en cada bloque
  const l = []; for (const [k, t] of [['fx', 'Fracturas'], ['pr', 'Prótesis']]) { const m = new Map(); for (const z of S.guard[k]) m.set(PIEZAS.nombre(z), (m.get(PIEZAS.nombre(z)) || 0) + 1); l.push([t, m.size ? [...m].map(([n, c]) => `${c} × ${n}`).join('\n') : 'Nada colocado']); }
  $('lMat').replaceChildren(...l.map(([a, b]) => { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; d.append(t, v); return d; })); $('dMat').showModal();
}
$('bMat').onclick = () => $('dMat').close();

function dibujarMpr() {
  const V = S.vol, paso = [1, V.n[0], V.n[0] * V.n[1]], mono1 = S.cortes[0].inst.fot === 'MONOCHROME1', dpr = Math.min(2, devicePixelRatio || 1);
  mpr.p.forEach((p, n) => {
    const [w, h] = ajustar(p.cv), x = p.cv.getContext('2d'), q = p.proy(); if (w < 2 || h < 2) return; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    if (p.tres) {
      const cal = mpr.mano ? Math.min(1, Math.sqrt(130000 / (w * h))) : Math.min(dpr, Math.sqrt(700000 / (w * h))), W = Math.round(w * cal), H = Math.round(h * cal), c = p.cam, k = JSON.stringify([W, H, c.R, c.U, c.pan, c.z, S.piezas, S.piezas.indexOf(mpr.sel), S.tres, fragmento()]);
      if (p.key !== k) { p.key = k; if (p.gl.width !== W || p.gl.height !== H) { p.gl.width = W; p.gl.height = H; } p.v3.dibujar({ R: c.R, U: c.U, F: c.F, cen: c.cen, pan: c.pan, esc: 1 / q.s * w / W }, S.piezas, { ...S.tres, sel: mpr.sel, cortes: S.etiq && S.bloque === 'pr' && !S.tres.cabeza ? S.piezas.filter(z => z.t === 'vas').map(z => PIEZAS.reseccion(z, S.tres.alto)) : [], frag: fragmento() }); }
      const E = V.ejes, pac = a => [0, 1, 2].map(i => E[0][i] * a[0] + E[1][i] * a[1] + E[2][i] * a[2]), r = pac(c.R), u = pac(c.U); [r.map(x => -x), r, u, u.map(x => -x)].forEach((v, i) => p.let[i].textContent = letras(v));
      p.info.textContent = S.credito || '';
    } else {
      const nu = V.n[p.u], nw = V.n[p.w], fr = fragmento(), k = [mpr.c[p.k], S.v.wc, S.v.ww, S.v.inv, JSON.stringify(fr)].join();
      if (p.key !== k) {
        p.key = k; const d = p.b ||= new Int16Array(nu * nw), base = mpr.c[p.k] * paso[p.k], su = p.fu ? -paso[p.u] : paso[p.u];
        for (let j = 0, o = 0; j < nw; j++) { let q = base + (p.fw ? nw - 1 - j : j) * paso[p.w] + (p.fu ? nu - 1 : 0) * paso[p.u]; for (let i = 0; i < nu; i++, q += su) d[o++] = V.d[q]; }
        if (fr) { const P = [0, 0, 0]; P[p.k] = (mpr.c[p.k] + .5) * V.e[p.k]; for (let j = 0, o = 0; j < nw; j++) for (let i = 0; i < nu; i++, o++) { P[p.u] = ((p.fu ? nu - 1 - i : i) + .5) * V.e[p.u]; P[p.w] = ((p.fw ? nw - 1 - j : j) + .5) * V.e[p.w]; if (P[0] < 180) d[o] = uh(P); } }
        pintar({ w: nu, h: nw, datos: d, pend: 1, inter: 0 }, p.tmp, S.v.wc, S.v.ww, S.v.inv !== mono1);
      }
      const g = q.g; x.imageSmoothingQuality = 'high'; x.drawImage(p.tmp, g.x, g.y, g.w, g.h);
      for (const z of S.piezas) seccion(x, p, q, z);
      const [X, Y] = aPant(q, centroCruz()), tinte = e => TINTE[mpr.p.findIndex(q => q.k === e)];
      x.lineWidth = 1.5; x.globalAlpha = .7; for (const [c, a, b, a2, b2] of [[tinte(p.u), X, g.y, 0, 1], [tinte(p.w), g.x, Y, 1, 0]]) { x.strokeStyle = c; const L = a2 ? g.w : g.h, m = a2 ? X - g.x : Y - g.y; x.beginPath(); x.moveTo(a, b); x.lineTo(a + a2 * Math.max(0, m - 12), b + b2 * Math.max(0, m - 12)); x.moveTo(a + a2 * Math.min(L, m + 12), b + b2 * Math.min(L, m + 12)); x.lineTo(a + a2 * L, b + b2 * L); x.stroke(); } x.globalAlpha = 1;
      p.info.textContent = n === mpr.pr ? `En la cruz: ${fmt(uh(centroCruz()), 0)}${unidad()}\nCentro ${fmt(S.v.wc, 0)}, ancho ${fmt(S.v.ww, 0)}` : '';
    }
    if (mpr.h3 === 'frag' && fragmento()) { const [a, b, o] = asas(S.frag).map(P => aPant(q, P)), G = n === mpr.pr; x.strokeStyle = '#a9dcea'; x.lineWidth = 2; x.setLineDash([5, 5]); x.beginPath(); x.moveTo(...o); x.lineTo(...b); x.stroke(); x.setLineDash([]); x.strokeStyle = '#fff'; for (const [c, f] of [[a, '#2f7f94cc'], [b, '#ff8f70cc']]) { x.fillStyle = f; x.beginPath(); x.arc(...c, G ? 13 : 5, 0, 7); x.fill(); x.stroke(); } if (G) { x.font = '500 14px "IBM Plex Sans",system-ui,sans-serif'; x.fillStyle = '#fff'; x.shadowColor = '#000'; x.shadowBlur = 4; x.fillText('Mover', a[0] + 18, a[1] + 5); x.fillText('Girar', b[0] + 18, b[1] + 5); x.shadowBlur = 0; } }
    if (mpr.sel) { const a = aPant(q, mpr.sel.p), b = aPant(q, PIEZAS.punta(mpr.sel)), G = n === mpr.pr; x.lineWidth = 2; x.strokeStyle = '#fff'; for (const [c, r, f] of [[a, G ? 11 : 5, '#0006'], [b, G ? 11 : 5, '#ff8f70aa']]) { x.fillStyle = f; x.beginPath(); x.arc(...c, r, 0, 7); x.fill(); x.stroke(); } }
  });
}
const color = (z, a) => { const c = z === mpr.sel ? [1, .5, .38] : PIEZAS.TIPOS[z.t].color; return [...c.map(x => Math.round(x * 255)), a]; };
function seccion(x, p, q, z) { // contorno proyectado (tenue) y sección real en este corte (sólida)
  const [r, g, b] = color(z, 0), pr = PIEZAS.segmentos(z), k = p.k, cota = (mpr.c[k] + .5) * S.vol.e[k];
  x.strokeStyle = `rgba(${r},${g},${b},.3)`; x.lineCap = 'butt'; for (const [a, c, R, no] of pr) { if (no) continue; if (a === c || Math.hypot(...PV.sum(a, c, -1)) < .1) { x.fillStyle = x.strokeStyle; x.beginPath(); x.arc(...aPant(q, a), R * q.s, 0, 7); x.fill(); continue; } x.lineWidth = Math.max(1.5, R * 2 * q.s); x.beginPath(); x.moveTo(...aPant(q, a)); x.lineTo(...aPant(q, c)); x.stroke(); }
  const min = [0, 1, 2].map(i => Math.min(...pr.flatMap(s => [s[0][i] - s[2], s[1][i] - s[2]])) - 6), max = [0, 1, 2].map(i => Math.max(...pr.flatMap(s => [s[0][i] + s[2], s[1][i] + s[2]])) + 6); if (cota < min[k] || cota > max[k]) return;
  const e = Math.max(.35, .8 / q.s), W = Math.ceil((max[p.u] - min[p.u]) / e), H = Math.ceil((max[p.w] - min[p.w]) / e), im = new ImageData(W, H), u = new Uint32Array(im.data.buffer), B = PIEZAS.base(z), partes = PIEZAS.de(z), P = [0, 0, 0], col = (240 << 24 | b << 16 | g << 8 | r) >>> 0; P[k] = cota;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { P[p.u] = p.fu ? max[p.u] - (i + .5) * e : min[p.u] + (i + .5) * e; P[p.w] = p.fw ? max[p.w] - (j + .5) * e : min[p.w] + (j + .5) * e; const d = [P[0] - z.p[0], P[1] - z.p[1], P[2] - z.p[2]]; if (PIEZAS.dentro(partes, [PV.dot(d, B[0]), PV.dot(d, B[1]), PV.dot(d, B[2])])) u[j * W + i] = col; }
  const c = seccion.c ||= document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(im, 0, 0);
  const o = [0, 0, 0]; o[k] = cota; o[p.u] = p.fu ? max[p.u] : min[p.u]; o[p.w] = p.fw ? max[p.w] : min[p.w]; x.drawImage(c, ...aPant(q, o), W * e * q.s, H * e * q.s);
}

// ---------- Abrir archivos ----------
// De una carpeta o un ZIP con DICOM no se abren los JPG y PNG: suelen ser logotipos o miniaturas del CD.
async function abrir(lista, carpeta = false) {
  lista = lista.filter(f => !/(^|\/)(\.|__MACOSX|DICOMDIR$)/i.test(f.name) && !/\.(exe|dll|inf|pdf|html?|js|css|gif|ico|txt|xml|jar|ini)$/i.test(f.name)); if (!lista.length) return aviso('Ahí no hay imágenes DICOM ni JPG.');
  parar(); let cs = [], fotos = [], mal = 0, err = '', t = 0; const cola = [];
  await carga('Leyendo archivos', 0);
  for (const f of lista) {
    try { const m = new Uint8Array(await f.slice(0, 4).arrayBuffer()); if (m[0] === 80 && m[1] === 75 && m[2] === 3) cola.push(...(await DICOM.zip(f)).filter(x => !/(^|\/)(\.|__MACOSX|DICOMDIR$)/i.test(x.name)).map(x => ({ ...x, dentro: true }))); else cola.push({ name: f.name, abrir: () => f, dentro: carpeta }); } catch (e) { mal++; err = e.message; }
  }
  for (let i = 0; i < cola.length; i++) {
    try { const b = await cola[i].abrir(), tipo = DICOM.formato(new Uint8Array(await b.slice(0, 4).arrayBuffer())); if (tipo) { fotos.push({ ...cola[i], b, tipo }); continue; }
      const r = await DICOM.leer(b), c = r ? DICOM.cortes(r, cola[i].name) : []; if (c.length) cs.push(...c); else mal++; } catch (e) { mal++; err = err || ''; console.warn(cola[i].name, e); }
    if (performance.now() - t > 80) { t = performance.now(); await carga(`Leyendo ${i + 1} de ${cola.length}`, i / cola.length); }
  }
  const hayDicom = cs.length > 0;
  for (const [i, x] of fotos.entries()) {
    if (x.dentro && hayDicom) { mal++; continue; }
    await carga(`Abriendo imagen ${i + 1} de ${fotos.length}`, i / fotos.length);
    try { cs.push(await DICOM.foto(x.b, x.name.split('/').pop(), x.tipo)); } catch (e) { mal++; err ||= `No se puede leer la imagen ${x.tipo}. Puede estar dañada.`; console.warn(x.name, e); }
  }
  carga(null);
  if (!cs.length) return aviso(err || 'No se ha encontrado ninguna imagen DICOM ni JPG en lo que has abierto.');
  if (mpr) cerrarMpr(); cache.clear(); ocupado = 0; clave = ''; series = DICOM.agrupar(cs); pintarSeries(); abrirSerie([...series].sort((a, b) => b.cortes.length - a.cortes.length)[0]);
  if (S.foto && !mal) aviso('Un JPG no trae escala. Pulsa Calibrar y traza una línea sobre algo de medida conocida, como una bola de calibración o un implante.');
  if (mal) aviso(mal === 1 ? 'Se ha omitido 1 archivo sin imagen legible.' : `Se han omitido ${mal} archivos sin imagen legible.`);
}
const rotularSeries = () => document.querySelectorAll('#series button span').forEach((t, i) => { const s = series[i]; t.textContent = rotuloSerie(s) + (s.cortes.length > 1 ? ` (${s.cortes.length})` : ''); });
function pintarSeries() {
  $('series').replaceChildren(...series.map(s => { const b = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('span'); c.width = c.height = 88;  b.append(c, t); b.setAttribute('aria-pressed', s === S); b.onclick = () => abrirSerie(s); s.mini = c; return b; })); rotularSeries();
  const mias = series; (async () => {
    for (const s of mias) { if (series !== mias) return; try { const c = s.cortes[s.cortes.length >> 1], f = await cuadro(c), q = document.createElement('canvas'), w = c.ww > 0 ? [c.wc, c.ww] : f.auto || [0, 1]; pintar(f, q, ...w, c.inst.fot === 'MONOCHROME1', Math.max(1, Math.floor(Math.max(f.w, f.h) / 256))); const r = f.w / f.h * (c.sx && c.sy ? c.sx / c.sy : 1), W = r > 1 ? 88 : 88 * r, H = r > 1 ? 88 / r : 88; s.mini.getContext('2d').drawImage(q, (88 - W) / 2, (88 - H) / 2, W, H); } catch { } await pausa(); }
  })();
}
$('bAbrir').onclick = () => $('fArch').click(); $('bCarp').onclick = () => $('fCarp').click();
for (const k of ['fArch', 'fCarp']) $(k).onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) abrir(l, k === 'fCarp'); };
let entra = 0;
addEventListener('dragenter', e => { e.preventDefault(); entra++; $('soltar').hidden = false; }); addEventListener('dragover', e => e.preventDefault()); addEventListener('dragleave', () => { if (--entra <= 0) { entra = 0; $('soltar').hidden = true; } });
addEventListener('drop', async e => {
  e.preventDefault(); entra = 0; $('soltar').hidden = true; const out = [], ent = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean), sueltos = [...e.dataTransfer.files];
  const andar = async x => { if (x.isFile) out.push(await new Promise((a, b) => x.file(a, b))); else { const r = x.createReader(); for (; ;) { const l = await new Promise((a, b) => r.readEntries(a, b)); if (!l.length) break; for (const y of l) await andar(y); } } };
  try { for (const x of ent) await andar(x); } catch { } abrir(out.length ? out : sueltos, ent.some(x => x.isDirectory));
});

// ---------- Etiquetas ----------
function etiquetas() {
  const q = $('fEtq').value.toLowerCase(), out = [], priv = /^0010|^00080050|^00080080|^00080090|^00080020|^00080018|^0020000[DE]/;
  const andar = (ds, niv) => { for (const k of Object.keys(ds).sort()) { if (/^0002/.test(k) && k !== '00020010') continue; const e = ds[k], nom = DICOM.DIC[k]?.[1] || (parseInt(k.slice(0, 4), 16) % 2 ? 'Privada' : 'Sin nombre en el diccionario'); let v = e.items ? `${e.items.length} elementos` : e.v instanceof Uint8Array || e.v == null ? `Datos binarios (${fmt(e.len || 0, 0)} bytes)` : [].concat(e.v).join(', '); if (k === '00020010') v += DICOM.SINTAXIS[v] ? ` (${DICOM.SINTAXIS[v]})` : ''; if (ocultar && (priv.test(k) || S.foto && k === '0008103E')) v = 'Oculto'; const c = `${niv ? 'dentro de secuencia, ' : ''}${k.slice(0, 4)},${k.slice(4)}`; if (!q || (nom + c + v).toLowerCase().includes(q)) out.push([`${nom} (${c})`, v]); if (e.items && out.length < 800) e.items.slice(0, 3).forEach(i => andar(i, niv + 1)); } };
  andar(corte().inst.ds, 0);
  $('lEtq').replaceChildren(...out.slice(0, 800).map(([a, b]) => { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b || 'Vacío'; d.append(t, v); return d; })); if (!out.length) $('lEtq').textContent = 'Ninguna etiqueta coincide.';
}
$('bEtq').onclick = () => { if (S) { parar(); etiquetas(); $('dEtq').showModal(); } }; $('bCerrar').onclick = () => $('dEtq').close(); $('fEtq').oninput = etiquetas;

$('app').addEventListener('pointerdown', () => $('aviso').hidden = true);
const obs = new ResizeObserver(pedir); obs.observe($('vis'));
self.visor = { abrir, get S() { return S; }, get mpr() { return mpr; }, get series() { return series; }, cuadro };
(async () => {
  let c = null; try { c = await CADERA.cargar(x => carga('Cargando la cadera de ejemplo', x)); } catch (e) { console.warn(e); }
  if (series.length) return;
  if (c) { series = [c]; pintarSeries(); await carga(null); abrirSerie(c); aviso('Cadera de ejemplo con una fractura simulada. Redúcela y arrastra las piezas hasta el hueso, o cambia a Prótesis. No apto para diagnóstico ni para planificar cirugías.'); await new Promise(r => setTimeout(r, 1500)); if (series[0] !== c) return; }
  const p = c ? pausa : x => carga('Generando un tórax de ejemplo', x), a = await MANIQUI.tac(p), b = await MANIQUI.rx(p); if (!c) carga(null); if (series.length && series[0] !== c) return;
  series = c ? [c, a, b] : [a, b]; pintarSeries(); if (!c) { abrirSerie(a); aviso('Tórax sintético de ejemplo. Pulsa Abrir para cargar tus archivos o un ZIP. Prototipo no apto para diagnóstico.'); }
})();
}
