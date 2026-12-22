{
const $ = i => document.getElementById(i), lim = (x, a, b) => Math.max(a, Math.min(b, x)), pausa = () => new Promise(r => setTimeout(r));
const fmt = (x, d = 1) => x.toLocaleString('es-ES', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const { str } = DICOM;
let series = [], S = null, herr = 'corte', ocultar = false, cine = 0, mpr = null, toque = null, turno = 0;

// ---------- Herramientas ----------
const ICO = {
  corte: 'M4 8l8-4 8 4-8 4zM4 12l8 4 8-4M4 16l8 4 8-4', vent: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M12 8h7M12 12h9M12 16h7', mover: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  dist: 'M4 20L20 4M3 15l6 6M15 3l6 6', ang: 'M20 19H4L16 5M10 19a7 7 0 00-2-5', roi: 'M12 6c5 0 9 2.700 9 6s-4 6-9 6-9-2.700-9-6 4-6 9-6zM12 11v2M11 12h2', sonda: 'M12 3v6M12 15v6M3 12h6M15 12h6',
  mpr: 'M3 3h18v18H3zM3 13h18M12 13v8', inv: 'M4 4h16v16H4zM4 20L20 4v16z', rot: 'M20 12a8 8 0 11-3-6l3 2M20 3v5h-5', esp: 'M12 3v18M9 7l-6 10h6zM15 7l6 10h-6z', borra: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', reini: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', anon: 'M4 12s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6zM4 4l16 16'
};
const HERR = [['corte', 'Cortes'], ['vent', 'Ventana'], ['mover', 'Mover'], ['dist', 'Distancia'], ['ang', 'Ángulo'], ['roi', 'Región'], ['sonda', 'Valor']];
const ACC = [['mpr', '3 planos'], ['inv', 'Invertir'], ['rot', 'Girar'], ['esp', 'Espejo'], ['borra', 'Borrar'], ['reini', 'Encajar'], ['anon', 'Ocultar']];
const boton = ([k, t]) => `<button id="h-${k}" data-k="${k}"><svg viewBox="0 0 24 24"><path d="${ICO[k]}"/></svg>${t}</button>`;
$('herr').innerHTML = HERR.map(boton).join('') + '<hr>' + ACC.map(boton).join('');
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
  ctx.setTransform(d, 0, 0, d, 0, 0); medidas(m, c, f); textos(c, f, m);
}

const dist = (c, a, b) => Math.hypot((a[0] - b[0]) * (c.sx || 1), (a[1] - b[1]) * (c.sy || 1));
const mm = (c, x) => fmt(x) + (c.sx ? ' mm' + (c.det ? ' (detector)' : '') : ' px');
const valor = (f, x, y) => { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= f.w || y >= f.h) return null; const i = y * f.w + x; return f.rgba ? [...f.rgba.slice(i * 4, i * 4 + 3)].join(', ') : f.datos[i] * f.pend + f.inter; };
function region(o, c, f) {
  const [a, b] = o.p, k = a + '|' + b; if (o.k === k && o.f === f) return o.e;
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
    if (o.t === 'roi') rotulo(X, Y - 20, region(o, c, f));
    if (o.t === 'ang' && P.length === 4) { const g = i => Math.atan2((o.p[i + 1][1] - o.p[i][1]) * (c.sy || 1), (o.p[i + 1][0] - o.p[i][0]) * (c.sx || 1)); let a = Math.abs(g(0) - g(2)) * 180 / Math.PI % 180; if (a > 90) a = 180 - a; rotulo(X, Y, [fmt(a) + '°']); }
    else if (o.t === 'ang') rotulo(X, Y, ['Traza la segunda línea']);
  }
  if (toque) { const v = valor(f, ...toque), q = pt(m, ...toque); if (v != null) { ctx.beginPath(); ctx.moveTo(q[0] - 12, q[1]); ctx.lineTo(q[0] + 12, q[1]); ctx.moveTo(q[0], q[1] - 12); ctx.lineTo(q[0], q[1] + 12); ctx.stroke(); rotulo(q[0] - 30, q[1] - 74, [(typeof v === 'number' ? fmt(v, 1) : v) + unidad()]); } }
}
const letras = v => { const o = [[Math.abs(v[0]), v[0] > 0 ? 'L' : 'R'], [Math.abs(v[1]), v[1] > 0 ? 'P' : 'A'], [Math.abs(v[2]), v[2] > 0 ? 'H' : 'F']].sort((a, b) => b[0] - a[0]); return o[0][1] + (o[1][0] > .35 ? o[1][1] : ''); };
const VEC = { L: [1, 0, 0], R: [-1, 0, 0], P: [0, 1, 0], A: [0, -1, 0], H: [0, 0, 1], F: [0, 0, -1] };
function textos(c, f, m) {
  const fe = S.fecha.replace(/(\d{4})(\d\d)(\d\d)/, '$3/$2/$1'), v = S.v;
  $('tSI').textContent = (ocultar ? '' : (S.paciente || 'Sin nombre') + '\n') + S.desc;
  $('tSD').textContent = [S.mod, ocultar ? '' : fe].filter(Boolean).join('\n');
  $('tII').textContent = f.rgba ? `Zoom ${fmt(v.z * 100, 0)} %` : `Centro ${fmt(v.wc, 0)}\nAncho ${fmt(v.ww, 0)}`;
  $('tID').textContent = [c.z != null ? `Posición ${fmt(c.z)} mm` : '', c.grosor ? `Grosor ${fmt(c.grosor, 2)} mm` : '', !c.z && c.z !== 0 ? `${c.cols} × ${c.rows}` : ''].filter(Boolean).join('\n');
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
  $('desl').hidden = !varios; $('rCorte').max = s.cortes.length - 1; botones(); ir(s.i);
  document.querySelectorAll('#series button').forEach((b, i) => b.setAttribute('aria-pressed', series[i] === s));
}
const parar = () => { clearTimeout(cine); cine = 0; $('pCine').setAttribute('d', 'M8 5l11 7-11 7z'); $('bCine').setAttribute('aria-label', 'Reproducir'); };
$('bCine').onclick = () => {
  if (cine) return parar(); $('pCine').setAttribute('d', 'M8 5v14M16 5v14'); $('bCine').setAttribute('aria-label', 'Pausar');
  const s = S, paso = async () => { if (S !== s || !cine) return; const t = performance.now(); await cuadro(s.cortes[(s.i + 1) % s.cortes.length]).catch(() => { }); if (!cine) return; ir((s.i + 1) % s.cortes.length); cine = setTimeout(paso, Math.max(0, 66 - (performance.now() - t))); };
  cine = setTimeout(paso);
};
$('rCorte').oninput = e => { parar(); if (mpr) { mpr.c[mpr.ejeK] = +e.target.value; moverMpr(); } else ir(+e.target.value); };

function botones() {
  for (const b of $('herr').querySelectorAll('button')) {
    const k = b.dataset.k, h = HERR.some(x => x[0] === k);
    if (h) { b.setAttribute('aria-pressed', k === herr); b.disabled = mpr ? !['corte', 'vent'].includes(k) : (k === 'corte' && S.cortes.length < 2) || (k === 'vent' && S.color); }
    else { b.classList.toggle('on', !!{ mpr, inv: S.v.inv, anon: ocultar, esp: S.v.esp }[k]); b.disabled = k === 'mpr' ? !S.mpr : !!mpr && ['rot', 'esp', 'borra', 'reini'].includes(k); }
  }
  const p = presets(); $('pres').hidden = !p.length;
  $('pres').replaceChildren(...p.map(([t, c, w]) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', Math.abs(S.v.wc - c) < .5 && Math.abs(S.v.ww - w) < .5); b.onclick = () => { S.v.wc = c; S.v.ww = w; botones(); pedir(); }; return b; }));
}
$('herr').onclick = e => {
  const k = e.target.closest('button')?.dataset.k; if (!k || !S) return; const v = S.v;
  if (HERR.some(x => x[0] === k)) { herr = k; toque = null; }
  else if (k === 'mpr') mpr ? cerrarMpr() : abrirMpr();
  else if (k === 'inv') v.inv = !v.inv; else if (k === 'rot') v.rot = (v.rot + (v.esp ? 270 : 90)) % 360; else if (k === 'esp') v.esp = !v.esp;
  else if (k === 'borra') { if (corte().ms.length) corte().ms.pop(); else aviso('No hay medidas en esta imagen.'); }
  else if (k === 'reini') Object.assign(v, { z: 1, x: 0, y: 0, rot: 0, esp: false }); else if (k === 'anon') ocultar = !ocultar;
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
  if (['dist', 'ang', 'roi'].includes(t)) {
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
  else if (g.o) g.o.p[g.k] = pt(matriz().inverse(), ...p); else if (g.t === 'sonda') toque = pt(matriz().inverse(), ...p);
  pedir();
};
cv.onpointerup = cv.onpointercancel = e => {
  if (!ded.delete(e.pointerId)) return; if (ded.size) { return; }
  if (g?.nueva) { const m = matriz(), a = pt(m, ...g.o.p[g.k]), b = pt(m, ...g.o.p[g.k - 1]); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 6) { if (g.o.p.length === 4) g.o.p.length = 2; else corte().ms.splice(corte().ms.indexOf(g.o), 1); } }
  mano = false; if (g?.t === 'vent') botones(); g = null; pedir();
};
let rueda = 0;
cv.addEventListener('wheel', e => { e.preventDefault(); if (!S?.actual) return; if (e.ctrlKey || e.metaKey || S.cortes.length < 2) { zoomEn(...loc(e, cv), Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015))); return pedir(); } rueda += e.deltaMode ? e.deltaY * 30 : e.deltaY; if (Math.abs(rueda) >= 30) { parar(); ir(S.i + Math.sign(rueda) * Math.max(1, Math.floor(Math.abs(rueda) / 100))); rueda = 0; } }, { passive: false });
addEventListener('keydown', e => {
  if (!S || $('dEtq').open || /INPUT/.test(e.target.tagName)) return; const d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, PageUp: -10, PageDown: 10 }[e.key];
  if (d && !mpr) { e.preventDefault(); parar(); ir(S.i + d); } else if (e.key === 'i') $('h-inv').click(); else if (e.key === 'Delete' || e.key === 'Backspace') { if (!mpr) $('h-borra').click(); } else if (e.key === ' ' && !/BUTTON/.test(e.target.tagName) && !mpr && S.cortes.length > 1) { e.preventDefault(); $('bCine').click(); }
});

// ---------- Reconstrucción en tres planos ----------
const PLANOS = [['Axial', [1, 0, 0], [0, 1, 0]], ['Coronal', [1, 0, 0], [0, 0, -1]], ['Sagital', [0, 1, 0], [0, 0, -1]]], TINTE = ['#7fd0ff', '#ffd27f', '#9be39b'];
async function abrirMpr() {
  parar(); const s = S, c0 = s.cortes[0], n = s.cortes.length; 
  if (!s.vol) {
    const tope = Math.min(innerWidth, innerHeight) < 700 ? 256 : 512; let r = Math.max(1, Math.ceil(Math.max(c0.cols, c0.rows) / tope)); while (Math.floor(c0.cols / r) * Math.floor(c0.rows / r) * n * 2 > 220e6) r++;
    const nx = Math.floor(c0.cols / r), ny = Math.floor(c0.rows / r);
    try {
      const d = new Int16Array(nx * ny * n);
      for (let k = 0; k < n; k++) {
        const f = await cuadro(s.cortes[k]); let o = k * nx * ny;
        for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let a = 0; for (let j = 0; j < r; j++) for (let i = 0, p = (y * r + j) * f.w + x * r; i < r; i++) a += f.datos[p + i]; d[o++] = lim(a / (r * r) * f.pend + f.inter, -32768, 32767); }
        if (k % 6 === 0) await carga('Preparando los tres planos', k / n);
      }
      s.vol = { d, n: [nx, ny, n], e: [c0.sx * r, c0.sy * r, s.dz], ejes: [c0.iop.slice(0, 3), c0.iop.slice(3), DICOM.cruz(c0.iop)] };
    } catch (e) { carga(null); return aviso(`No se han podido preparar los tres planos. ${e.message || ''}`); }
    carga(null); if (S !== s) return;
  }
  const V = s.vol, usado = [0, 1, 2].map(() => -1), M = [0, 1, 2].map(i => V.ejes[i].map(Math.abs)); // eje del volumen que mejor sigue a cada eje del paciente
  const orden = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(p => [p, M[p[0]][0] + M[p[1]][1] + M[p[2]][2]]).sort((a, b) => b[1] - a[1])[0][0];
  mpr = { c: V.n.map((x, i) => i === 2 ? s.i : x >> 1), ejeK: 2, p: PLANOS.map(([t, a, b]) => { const ia = a.findIndex(x => x), ib = b.findIndex(x => x), u = orden[ia], w = orden[ib]; return { t, u, w, k: 3 - u - w, fu: V.ejes[u][ia] * a[ia] < 0, fw: V.ejes[w][ib] * b[ib] < 0, tmp: document.createElement('canvas'), cv: null, l: [letras(a.map(x => -x)), letras(a), letras(b.map(x => -x)), letras(b)] }; }) };
  $('tres').replaceChildren(...mpr.p.map((p, i) => {
    const d = document.createElement('div'), c = document.createElement('canvas'); p.cv = c; c.setAttribute('aria-label', p.t); d.append(c);
    const T = document.createElement('div'); T.className = 'txt si'; T.style.color = TINTE[i]; T.textContent = p.t; d.append(T); if (!i) { p.info = document.createElement('div'); p.info.className = 'txt ii'; d.append(p.info); }
    ['o', 'e', 'n', 's'].forEach((k, j) => { const o = document.createElement('div'); o.className = 'or ' + k; o.textContent = p.l[j]; d.append(o); });
    let ini = null; const cruzar = e => { const [x, y] = loc(e, c), g = p.g; let a = (x - g.x) / g.w, b = (y - g.y) / g.h; if (p.fu) a = 1 - a; if (p.fw) b = 1 - b; mpr.c[p.u] = lim(Math.floor(a * V.n[p.u]), 0, V.n[p.u] - 1); mpr.c[p.w] = lim(Math.floor(b * V.n[p.w]), 0, V.n[p.w] - 1); moverMpr(); };
    c.oncontextmenu = e => e.preventDefault();
    c.onpointerdown = e => { if (ini) return; try { c.setPointerCapture(e.pointerId); } catch { } ini = { id: e.pointerId, p: loc(e, c), v: { ...S.v }, w: herr === 'vent' || e.button === 2 }; if (!ini.w) cruzar(e); };
    c.onpointermove = e => { if (ini?.id !== e.pointerId) return; if (ini.w) { const q = loc(e, c); ventana(q[0] - ini.p[0], q[1] - ini.p[1], ini.v); pedir(); } else cruzar(e); };
    c.onpointerup = c.onpointercancel = e => { if (ini?.id === e.pointerId) { if (ini.w) botones(); ini = null; } };
    c.addEventListener('wheel', e => { e.preventDefault(); mpr.c[p.k] = lim(mpr.c[p.k] + Math.sign(e.deltaY), 0, V.n[p.k] - 1); moverMpr(); }, { passive: false });
    return d;
  }));
  if (herr !== 'vent') herr = 'corte'; $('uno').hidden = true; $('tres').hidden = false; $('bCine').disabled = true; botones(); moverMpr(); if (s.avisos.length) aviso(s.avisos.join(' '));
}
function moverMpr() { S.i = mpr.c[2]; $('rCorte').value = S.i; $('oCorte').textContent = `${S.i + 1} / ${S.cortes.length}`; pedir(); }
function cerrarMpr() { mpr = null; $('uno').hidden = false; $('tres').hidden = true; $('tres').replaceChildren(); $('bCine').disabled = false; if (S) { clave = ''; ir(S.i); } }
function dibujarMpr() {
  const V = S.vol, paso = [1, V.n[0], V.n[0] * V.n[1]], mono1 = S.cortes[0].inst.fot === 'MONOCHROME1';
  mpr.p.forEach((p, n) => {
    const nu = V.n[p.u], nw = V.n[p.w], k = [mpr.c[p.k], S.v.wc, S.v.ww, S.v.inv].join();
    if (p.key !== k) {
      p.key = k; const d = p.b ||= new Int16Array(nu * nw), base = mpr.c[p.k] * paso[p.k], su = p.fu ? -paso[p.u] : paso[p.u];
      for (let j = 0, o = 0; j < nw; j++) { let q = base + (p.fw ? nw - 1 - j : j) * paso[p.w] + (p.fu ? nu - 1 : 0) * paso[p.u]; for (let i = 0; i < nu; i++, q += su) d[o++] = V.d[q]; }
      pintar({ w: nu, h: nw, datos: d, pend: 1, inter: 0 }, p.tmp, S.v.wc, S.v.ww, S.v.inv !== mono1);
    }
    const [w, h, dpr] = ajustar(p.cv), x = p.cv.getContext('2d'), W = nu * V.e[p.u], H = nw * V.e[p.w], z = Math.min(w / W, h / H), g = p.g = { w: W * z, h: H * z }; g.x = (w - g.w) / 2; g.y = (h - g.h) / 2;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(p.tmp, g.x, g.y, g.w, g.h);
    const pu = (mpr.c[p.u] + .5) / nu, pw = (mpr.c[p.w] + .5) / nw, X = g.x + (p.fu ? 1 - pu : pu) * g.w, Y = g.y + (p.fw ? 1 - pw : pw) * g.h, tinte = e => TINTE[mpr.p.findIndex(q => q.k === e)];
    x.lineWidth = 1.5; x.globalAlpha = .85; for (const [c, a, b, a2, b2] of [[tinte(p.u), X, g.y, 0, 1], [tinte(p.w), g.x, Y, 1, 0]]) { x.strokeStyle = c; const L = a2 ? g.w : g.h, m = a2 ? X - g.x : Y - g.y; x.beginPath(); x.moveTo(a, b); x.lineTo(a + a2 * Math.max(0, m - 12), b + b2 * Math.max(0, m - 12)); x.moveTo(a + a2 * Math.min(L, m + 12), b + b2 * Math.min(L, m + 12)); x.lineTo(a + a2 * L, b + b2 * L); x.stroke(); } x.globalAlpha = 1;
    if (p.info) p.info.textContent = `Valor en la cruz: ${fmt(V.d[mpr.c[0] + mpr.c[1] * paso[1] + mpr.c[2] * paso[2]], 0)}${unidad()}\nCentro ${fmt(S.v.wc, 0)}, ancho ${fmt(S.v.ww, 0)}`;
  });
}

// ---------- Abrir archivos ----------
async function abrir(lista) {
  lista = lista.filter(f => !/(^|\/)(\.|__MACOSX|DICOMDIR$)/i.test(f.name) && !/\.(exe|dll|inf|pdf|html?|js|css|jpe?g|png|gif|ico|txt|xml|jar|ini)$/i.test(f.name)); if (!lista.length) return aviso('Ahí no hay archivos DICOM.');
  parar(); let cs = [], mal = 0, err = '', t = 0; const cola = [];
  await carga('Leyendo archivos', 0);
  for (const f of lista) {
    try { const m = new Uint8Array(await f.slice(0, 4).arrayBuffer()); if (m[0] === 80 && m[1] === 75 && m[2] === 3) cola.push(...(await DICOM.zip(f)).filter(x => !/(^|\/)(\.|__MACOSX|DICOMDIR$)/i.test(x.name))); else cola.push({ name: f.name, abrir: () => f }); } catch (e) { mal++; err = e.message; }
  }
  for (let i = 0; i < cola.length; i++) {
    try { const r = await DICOM.leer(await cola[i].abrir()), c = r ? DICOM.cortes(r, cola[i].name) : []; if (c.length) cs.push(...c); else mal++; } catch (e) { mal++; err = err || ''; console.warn(cola[i].name, e); }
    if (performance.now() - t > 80) { t = performance.now(); await carga(`Leyendo ${i + 1} de ${cola.length}`, i / cola.length); }
  }
  carga(null);
  if (!cs.length) return aviso(err || 'No se ha encontrado ninguna imagen DICOM en lo que has abierto.');
  if (mpr) cerrarMpr(); cache.clear(); ocupado = 0; clave = ''; series = DICOM.agrupar(cs); pintarSeries(); abrirSerie([...series].sort((a, b) => b.cortes.length - a.cortes.length)[0]);
  if (mal) aviso(mal === 1 ? 'Se ha omitido 1 archivo sin imagen legible.' : `Se han omitido ${mal} archivos sin imagen legible.`);
}
function pintarSeries() {
  $('series').replaceChildren(...series.map(s => { const b = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('span'); c.width = c.height = 88; t.textContent = s.desc + (s.cortes.length > 1 ? ` (${s.cortes.length})` : ''); b.append(c, t); b.onclick = () => abrirSerie(s); s.mini = c; return b; }));
  const mias = series; (async () => {
    for (const s of mias) { if (series !== mias) return; try { const c = s.cortes[s.cortes.length >> 1], f = await cuadro(c), q = document.createElement('canvas'), w = c.ww > 0 ? [c.wc, c.ww] : f.auto || [0, 1]; pintar(f, q, ...w, c.inst.fot === 'MONOCHROME1', Math.max(1, Math.floor(Math.max(f.w, f.h) / 256))); const r = f.w / f.h * (c.sx && c.sy ? c.sx / c.sy : 1), W = r > 1 ? 88 : 88 * r, H = r > 1 ? 88 / r : 88; s.mini.getContext('2d').drawImage(q, (88 - W) / 2, (88 - H) / 2, W, H); } catch { } await pausa(); }
  })();
}
$('bAbrir').onclick = () => $('fArch').click(); $('bCarp').onclick = () => $('fCarp').click();
for (const k of ['fArch', 'fCarp']) $(k).onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) abrir(l); };
let entra = 0;
addEventListener('dragenter', e => { e.preventDefault(); entra++; $('soltar').hidden = false; }); addEventListener('dragover', e => e.preventDefault()); addEventListener('dragleave', () => { if (--entra <= 0) { entra = 0; $('soltar').hidden = true; } });
addEventListener('drop', async e => {
  e.preventDefault(); entra = 0; $('soltar').hidden = true; const out = [], ent = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean), sueltos = [...e.dataTransfer.files];
  const andar = async x => { if (x.isFile) out.push(await new Promise((a, b) => x.file(a, b))); else { const r = x.createReader(); for (; ;) { const l = await new Promise((a, b) => r.readEntries(a, b)); if (!l.length) break; for (const y of l) await andar(y); } } };
  try { for (const x of ent) await andar(x); } catch { } abrir(out.length ? out : sueltos);
});

// ---------- Etiquetas ----------
function etiquetas() {
  const q = $('fEtq').value.toLowerCase(), out = [], priv = /^0010|^00080050|^00080080|^00080090|^00080020|^00080018|^0020000[DE]/;
  const andar = (ds, niv) => { for (const k of Object.keys(ds).sort()) { if (/^0002/.test(k) && k !== '00020010') continue; const e = ds[k], nom = DICOM.DIC[k]?.[1] || (parseInt(k.slice(0, 4), 16) % 2 ? 'Privada' : 'Sin nombre en el diccionario'); let v = e.items ? `${e.items.length} elementos` : e.v instanceof Uint8Array || e.v == null ? `Datos binarios (${fmt(e.len || 0, 0)} bytes)` : [].concat(e.v).join(', '); if (k === '00020010') v += DICOM.SINTAXIS[v] ? ` (${DICOM.SINTAXIS[v]})` : ''; if (ocultar && priv.test(k)) v = 'Oculto'; const c = `${niv ? 'dentro de secuencia, ' : ''}${k.slice(0, 4)},${k.slice(4)}`; if (!q || (nom + c + v).toLowerCase().includes(q)) out.push([`${nom} (${c})`, v]); if (e.items && out.length < 800) e.items.slice(0, 3).forEach(i => andar(i, niv + 1)); } };
  andar(corte().inst.ds, 0);
  $('lEtq').replaceChildren(...out.slice(0, 800).map(([a, b]) => { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b || 'Vacío'; d.append(t, v); return d; })); if (!out.length) $('lEtq').textContent = 'Ninguna etiqueta coincide.';
}
$('bEtq').onclick = () => { if (S) { parar(); etiquetas(); $('dEtq').showModal(); } }; $('bCerrar').onclick = () => $('dEtq').close(); $('fEtq').oninput = etiquetas;

$('app').addEventListener('pointerdown', () => $('aviso').hidden = true);
const obs = new ResizeObserver(pedir); obs.observe($('vis'));
self.visor = { abrir, get S() { return S; }, get mpr() { return mpr; }, get series() { return series; }, cuadro };
(async () => {
  const p = x => carga('Generando un tórax de ejemplo', x), a = await MANIQUI.tac(p), b = await MANIQUI.rx(p); carga(null); if (series.length) return;
  series = [a, b]; pintarSeries(); abrirSerie(a); aviso('Tórax sintético de ejemplo, no es de nadie. Pulsa Abrir para cargar tus archivos o un ZIP. Prototipo no apto para diagnóstico.');
})();
}
