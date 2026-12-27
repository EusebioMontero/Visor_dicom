"""Prueba el visor en un navegador real, manejado con WebDriver.

    pip install selenium pydicom
    python3 pruebas/navegador.py safari        (o chrome, firefox; en macOS, antes: sudo safaridriver --enable)

Los DICOM de prueba son los que trae pydicom: no se guarda ninguno en el repositorio.
Los Mac virtuales de GitHub no dibujan todo: los de Apple Silicon no pintan los canvas 2D en Safari y los Intel no tienen WebGL. Se mira
antes con una página ajena al visor, y lo que ese ordenador no puede enseñar sale como «OMITIDA», no como fallo del visor.
Deja las capturas y resultado.json en la carpeta «resultado-<navegador>».
"""
import concurrent.futures, errno, functools, http.server, json, os, pathlib, re, sys, threading, time, traceback, urllib.request, zipfile, zlib

import pydicom, pydicom.data, pydicom.encaps
from selenium import webdriver
from selenium.common.exceptions import SessionNotCreatedException
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
MUESTRAS = pathlib.Path(pydicom.data.__file__).parent / 'test_files'
NAV = sys.argv[1] if len(sys.argv) > 1 else 'safari'
SALIDA = pathlib.Path(f'resultado-{NAV}').resolve()

# Una muestra por formato de los que lista el README, y variantes de color
FORMATOS = {
    'sin comprimir (implícita)': 'MR_small_implicit.dcm', 'sin comprimir (explícita)': 'CT_small.dcm', 'big endian': 'MR_small_bigendian.dcm',
    'deflate': 'image_dfl.dcm', 'RLE': 'MR_small_RLE.dcm', 'JPEG 8 bits color': 'SC_rgb_jpeg_dcmtk.dcm', 'JPEG 12 bits': 'JPGExtended.dcm',
    'JPEG sin pérdida': 'SC_rgb_jpeg_gdcm.dcm', 'JPEG-LS': 'MR_small_jpeg_ls_lossless.dcm', 'JPEG 2000 sin pérdida': 'MR_small_jp2klossless.dcm',
    'JPEG 2000': 'JPEG2000.dcm', 'paleta de color': 'examples_palette.dcm', 'color RGB': 'examples_rgb_color.dcm', 'color YBR': 'examples_ybr_color.dcm',
}
# TAC reales de la colección CMB-MML (Imaging Data Commons, CC BY 4.0). Se descargan solo con TAC_REAL=1
CUBO = 'https://idc-open-data.s3.amazonaws.com/'
TAC = {'pelvis con clavo': ('3812b1fb-1159-4d10-9803-68a02777e775/', 159), 'cadera izquierda': ('7940a7e6-1130-40f2-a143-0a06a34099e0/', 252)}
# Estas cinco guardan la misma resonancia, sin pérdida: los píxeles tienen que coincidir
IGUALES = ['sin comprimir (implícita)', 'big endian', 'RLE', 'JPEG-LS', 'JPEG 2000 sin pérdida']



def png():  # degradado de grises de 300 x 200
    t = lambda k, b: len(b).to_bytes(4, 'big') + k + b + zlib.crc32(k + b).to_bytes(4, 'big')
    return b'\x89PNG\r\n\x1a\n' + t(b'IHDR', (300).to_bytes(4, 'big') + (200).to_bytes(4, 'big') + b'\x08\0\0\0\0') + t(b'IDAT', zlib.compress(b''.join(b'\0' + bytes((x * 200 // 300 + y // 5) for x in range(300)) for y in range(200)))) + t(b'IEND', b'')


def jpg(girada=False):  # la segunda, con la marca EXIF que ponen los móviles al girar la foto
    b = next(pydicom.encaps.generate_frames(pydicom.dcmread(MUESTRAS / 'SC_rgb_jpeg_dcmtk.dcm').PixelData, number_of_frames=1))
    exif = b'Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0'
    return b[:2] + b'\xff\xe1' + (len(exif) + 2).to_bytes(2, 'big') + exif + b[2:] if girada else b


SUELTOS = {}
FOTOS = {'/foto.png': png, '/foto.jpg': jpg, '/girada.jpg': lambda: jpg(True)}
ESPIA = b"""<script>window.errores=[];addEventListener('error',e=>errores.push(e.message||'recurso: '+(e.target.src||e.target.href)),true);
addEventListener('unhandledrejection',e=>errores.push('promesa: '+(e.reason&&e.reason.message||e.reason)));
window.eventos={};window.cuadros=0;(function r(){cuadros++;requestAnimationFrame(r)})();
for(const t of ['pointerdown','pointermove','pointerup','pointercancel','webglcontextlost','webglcontextrestored'])addEventListener(t,e=>{const k=t+' '+(e.target.id||e.target.className||e.target.tagName);eventos[k]=(eventos[k]||0)+1},true);
{const w=console.warn;console.warn=(...a)=>{errores.push('aviso: '+a.map(x=>x&&x.message||x).join(' '));w(...a)}}</script>"""


class Servidor(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        ruta = self.path.split('?')[0]
        if ruta == '/':
            datos, tipo = (RAIZ / 'index.html').read_bytes().replace(b'<meta charset="utf-8">', b'<meta charset="utf-8">' + ESPIA, 1), 'text/html; charset=utf-8'
        elif ruta == '/control':
            datos, tipo = b'<!DOCTYPE html><title>control</title><body style="height:90vh">', 'text/html'
        elif ruta.startswith('/muestras/'):
            datos, tipo = (MUESTRAS / os.path.basename(ruta)).read_bytes(), 'application/octet-stream'
        elif ruta.startswith('/suelto/'):
            datos, tipo = SUELTOS[os.path.basename(ruta)], 'application/octet-stream'
        elif ruta in FOTOS:
            datos, tipo = FOTOS[ruta](), 'application/octet-stream'
        elif ruta == '/tac.zip':
            datos, tipo = (SALIDA / 'tac.zip').read_bytes(), 'application/zip'
        else:
            return super().do_GET()
        self.send_response(200); self.send_header('Content-Type', tipo); self.send_header('Content-Length', str(len(datos))); self.end_headers()
        falta, fin = memoryview(datos), time.time() + 60  # a trozos: macOS se queda sin búfer (ENOBUFS) con un TAC entero de una vez
        while falta:
            try: falta = falta[self.connection.send(falta[:65536]):]
            except OSError as e:
                if e.errno != errno.ENOBUFS or time.time() > fin: raise
                time.sleep(.02)


def arrancar():
    if NAV == 'safari':
        for i in range(3):  # el primer arranque de Safari en un Mac recién creado puede pasar de los 30 s que espera safaridriver
            try: d = webdriver.Safari(); break
            except SessionNotCreatedException:
                if i == 2: raise
                print('Safari no ha arrancado a tiempo: se reintenta', flush=True); time.sleep(5)
    elif NAV == 'firefox': d = webdriver.Firefox()
    else:
        o = webdriver.ChromeOptions()
        if os.environ.get('CHROME_BIN'): o.binary_location = os.environ['CHROME_BIN']
        for a in filter(None, os.environ.get('CHROME_ARGS', '').split()): o.add_argument(a)
        d = webdriver.Chrome(options=o)
    d.set_script_timeout(120); d.set_window_size(1280, 860)
    return d


resultados = []


def prueba(nombre):
    def deco(f):
        t = time.time()
        try: detalle, ok = f() or '', True
        except Omitida as e: detalle, ok = str(e), None
        except Exception as e: detalle, ok = f'{type(e).__name__}: {str(e).splitlines()[0] if str(e) else ""}', False; traceback.print_exc()
        try: err = d.execute_script('const e=window.errores||[];window.errores=[];return e')
        except Exception as e: err = [str(e)]
        if not PUEDE['d3']: err = [x for x in err if x != 'aviso: null']  # el que deja el visor al no haber WebGL
        if err: ok = False
        resultados.append({'prueba': nombre, 'ok': ok, 'detalle': detalle, 'errores': err})
        print({True: 'OK   ', None: 'OMITIDA'}.get(ok, 'FALLO'), nombre, '|', detalle, '|', err or '', f'({time.time() - t:.1f} s)', flush=True)
        try: (SALIDA / f'{len(resultados):02d}.png').write_bytes(d.get_screenshot_as_png())
        except Exception as e: print('sin captura:', e)
        return f
    return deco


def js(s, *a): return d.execute_script(s, *a)


def ajs(s, *a):
    r = d.execute_async_script('const fin=arguments[arguments.length-1],a=arguments;(async()=>{' + s + '})().then(v=>fin({v}),e=>fin({e:String(e&&e.message||e)}))', *a)
    if 'e' in r: raise AssertionError(r['e'])
    return r.get('v')


def ver_dicom():  # las constantes globales de la página no se ven desde WebDriver en Firefox
    js("const s=document.createElement('script');s.textContent='window.DICOM=DICOM';document.head.append(s)")


def esperar(cond, seg=60, que=''):
    fin = time.time() + seg
    while time.time() < fin:
        if js('return !!(' + cond + ')'): return
        time.sleep(.1)
    raise AssertionError('no llega: ' + (que or cond))


# Huella de lo que se ve en un canvas. El 3D se lee de WebGL, que conserva el búfer
HUELLA = """const c=typeof arguments[0]==='string'?document.querySelector(arguments[0]):arguments[0];let p,w=c.width,h=c.height;
if(c.className==='gl'){const g=c.getContext('webgl2');if(g.isContextLost())throw new Error('contexto WebGL perdido');w=g.drawingBufferWidth;h=g.drawingBufferHeight;p=new Uint8Array(w*h*4);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,p)}
else p=c.getContext('2d').getImageData(0,0,w,h).data;
let k=0,n=0;for(let i=0;i<p.length;i+=4){const v=p[i]+p[i+1]+p[i+2];if(v>150)n++;k=(k*31+v)|0}return [k,Math.round(n/w/h*100)]"""
CONTROL = """const o={};try{const c=document.createElement('canvas');c.width=c.height=300;document.body.append(c);const x=c.getContext('2d');x.fillStyle='#f80';x.fillRect(0,0,300,300);o.d2=x.getImageData(9,9,1,1).data[0]===255}catch(e){o.d2=false}
const g=document.createElement('canvas').getContext('webgl2');o.d3=!!g&&!g.isContextLost();return o"""


# Para entender un fallo: si llegaron los eventos del ratón, si cambió la cámara y en qué estado está el dibujo
ESTADO = """const q=window.visor&&visor.mpr&&visor.mpr.p[3],g=q&&q.gl.getContext('webgl2');return {eventos:window.eventos,foco:document.hasFocus(),visible:document.visibilityState,cuadros:window.cuadros,
camara:q&&[...q.cam.R,...q.cam.pan,q.cam.z].map(x=>+x.toFixed(3)),perdido:g&&g.isContextLost(),error:g&&g.getError(),ventana:[innerWidth,innerHeight]}"""


class Omitida(Exception): pass


def huella(sel):
    if sel == 'canvas.gl': con_3d()
    elif not PUEDE['d2']: return None
    time.sleep(.5); return js(HUELLA, sel)


def bajar(url):
    for i in range(5):
        try: return urllib.request.urlopen(url, timeout=20).read()
        except OSError:
            if i == 4: raise
            time.sleep(1 + i)


def con_3d():
    if not PUEDE['d3']: raise Omitida('este ordenador no tiene WebGL')


def se_ve(sel, minimo=3):
    h = huella(sel); assert h is None or h[1] >= minimo, f'{sel} vacío: {h}'


def cambia(sel, hacer, que):
    a = huella(sel); hacer(); b = huella(sel)
    if a is None: raise Omitida('este ordenador no pinta canvas 2D en Safari')
    assert a[0] != b[0], f'no cambia nada al {que}: {a}, ' + json.dumps(js(ESTADO))
    return b


def raton(el, desde, hasta, boton=0):
    a = ActionChains(d, duration=60); q = a.w3c_actions.pointer_action
    q.move_to(el, *desde); q.pointer_down(button=boton)
    for i in range(1, 6): q.move_to(el, *[round(desde[k] + (hasta[k] - desde[k]) * i / 5) for k in (0, 1)])
    q.pointer_up(button=boton); a.perform()


def pulsar(sel): d.find_element(By.CSS_SELECTOR, sel).click(); time.sleep(.2)


def texto(i): return js('return document.getElementById(arguments[0]).textContent', i)


def abrir_por_entrada(rutas):
    if NAV == 'safari':  # safaridriver no da permiso para leer los archivos que elige: se le ponen a la entrada desde la página
        for r in rutas: SUELTOS[r.name] = r.read_bytes()
        return ajs("""const t=new DataTransfer();for(const n of a[0])t.items.add(new File([await (await fetch('/suelto/'+n)).blob()],n));fArch.files=t.files;fArch.dispatchEvent(new Event('change'))""", [r.name for r in rutas])
    e = d.find_element(By.ID, 'fArch'); js('arguments[0].hidden=false', e)
    e.send_keys('\n'.join(map(str, rutas))); js('arguments[0].hidden=true', e)


SALIDA.mkdir(exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Servidor, directory=str(RAIZ)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
d = arrancar(); cap = d.capabilities; version = f"{cap['browserName']} {cap['browserVersion']} ({cap.get('platformName')})"; print(version)
d.get(f'http://127.0.0.1:{srv.server_port}/control'); PUEDE = js(CONTROL); print('el ordenador dibuja:', PUEDE)
# Safari descarta el botón izquierdo de WebDriver mientras su ventana no tiene el foco, y se lo da el derecho: se pulsa antes de abrir el visor
js("window.clics=0;addEventListener('pointerdown',e=>clics+=e.button===0);addEventListener('contextmenu',e=>e.preventDefault())")
for _ in range(15):
    ActionChains(d).context_click(d.find_element(By.TAG_NAME, 'body')).pause(.2).click().perform()
    if js('return clics>0&&document.hasFocus()'): break
    time.sleep(.3)
else: print('la ventana sigue sin foco', flush=True)
try:
    @prueba('Arranque con la cadera de ejemplo en 3D')
    def _():
        d.get(f'http://127.0.0.1:{srv.server_port}/')
        esperar('window.visor&&visor.mpr&&document.getElementById("carga").hidden', 90)
        esperar('visor.series.length===3', 60)
        n = js('return visor.mpr.p.length'); assert n == (4 if PUEDE['d3'] else 3), f'{n} paneles'
        for i in range(3): se_ve(js('return visor.mpr.p[arguments[0]].cv', i))
        if not PUEDE['d3']: assert 'no permite la vista 3D' in texto('aviso'); return 'sin WebGL en este ordenador: muestra los tres planos y lo avisa'
        se_ve('canvas.gl')
        return js("const g=document.createElement('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)")

    @prueba('Valores exactos de la cadera')
    def _():
        h = js("const v=visor.series[0].vol.d;let h=0;for(let i=0;i<v.length;i++)h=(h*31+v[i])|0;return h")
        assert h == -1144309903, f'huella {h}'
        return str(h)

    def P3(): con_3d(); return js('return visor.mpr.p[3].cv')

    @prueba('3D: girar con el ratón')
    def _(): cambia('canvas.gl', lambda: raton(P3(), (-200, 60), (-60, 100)), 'arrastrar')

    @prueba('3D: mover con el botón derecho')
    def _(): cambia('canvas.gl', lambda: raton(P3(), (-200, 60), (-150, 90), 2), 'arrastrar')

    @prueba('3D: zoom con la rueda')
    def _():
        con_3d(); z = js('return visor.mpr.p[3].cam.z'); ActionChains(d).scroll_from_origin(webdriver.common.action_chains.ScrollOrigin.from_element(P3()), 0, -200).perform(); time.sleep(.4)
        y = js('return visor.mpr.p[3].cam.z'); assert y > z, f'zoom {z} -> {y}'

    @prueba('3D: recuperarse si el navegador pierde el contexto gráfico')
    def _():
        con_3d(); a = huella('canvas.gl')
        ajs("const g=document.querySelector('canvas.gl').getContext('webgl2'),x=g.getExtension('WEBGL_lose_context'),t=ms=>new Promise(r=>setTimeout(r,ms));x.loseContext();await t(300);x.restoreContext();await t(1500)")
        b = huella('canvas.gl'); assert abs(a[1] - b[1]) <= 1, f'{a} -> {b}'

    @prueba('Fracturas: reducir y colocar un tornillo')
    def _():
        pulsar('#e-reduce'); assert 'Reducida' in texto('eEst'), texto('eEst')
        pulsar('#z-can'); assert js('return visor.S.piezas.length') == 1; return texto('eTxt') + ': ' + texto('eEst')

    @prueba('Fracturas: arrastrar una pieza hasta el hueso')
    def _():
        con_3d(); js("[...document.querySelectorAll('#pres .ver')].find(b=>b.textContent==='Frente').click()"); b, c = d.find_element(By.ID, 'z-cor'), P3(); n = js('return visor.S.piezas.length')
        r = js('const a=arguments[0].getBoundingClientRect(),b=arguments[1].getBoundingClientRect();return [b.x+b.width*.5-a.x-a.width/2,b.y+b.height*.35-a.y-a.height/2]', b, c)
        raton(b, (0, 0), r); time.sleep(.3); m = js('return visor.S.piezas.length'); assert m == n + 1, f'{n} piezas -> {m}'
        assert js('return document.getElementById("fant").hidden'); return texto('eEst')

    @prueba('Prótesis: cotilo, vástago y movilidad')
    def _():
        pulsar('#q-pr'); assert js('return visor.S.piezas.length') == 2; pulsar('#z-mov'); t = texto('eEst'); assert 'Flexión' in t, t; return t

    @prueba('Ventana de material')
    def _():
        pulsar('#q-mat'); assert js('return dMat.open'); t = texto('lMat'); pulsar('#bMat'); assert not js('return dMat.open'); return t.replace('\n', ', ')

    @prueba('Ampliar un plano')
    def _(): con_3d(); js('visor.mpr.p[0].amp.click()'); time.sleep(.3); assert js('return visor.mpr.pr') == 0; js('visor.mpr.p[3].amp.click()')

    @prueba('Salir y volver a entrar en 3D')
    def _():
        for _ in range(4):
            pulsar('#q-sal'); se_ve('#cv'); pulsar('#h-mpr'); esperar('visor.mpr'); assert js('return visor.mpr.p.length') == (4 if PUEDE['d3'] else 3)
            if PUEDE['d3']: se_ve('canvas.gl')
        pulsar('#q-sal')

    CV = d.find_element(By.ID, 'cv')

    @prueba('Cortes: rueda, flechas y barra')
    def _():
        i = js('return visor.S.i'); ActionChains(d).scroll_from_origin(webdriver.common.action_chains.ScrollOrigin.from_element(CV), 0, 120).perform(); time.sleep(.3)
        j = js('return visor.S.i'); assert j > i, f'rueda: {i} -> {j}'
        ActionChains(d).send_keys(Keys.ARROW_DOWN).perform(); time.sleep(.3); k = js('return visor.S.i'); assert k == j + 1, f'flecha: {j} -> {k}'
        r = d.find_element(By.ID, 'rCorte'); raton(r, (0, 0), (150, 0)); time.sleep(.3); m = js('return visor.S.i'); assert m > k, f'barra: {k} -> {m}'
        return texto('oCorte')

    @prueba('Ventana con el botón derecho')
    def _(): a = texto('tII'); raton(CV, (0, 0), (90, 40), 2); time.sleep(.3); b = texto('tII'); assert a != b; return b.replace('\n', ', ')

    @prueba('Mover con el botón central')
    def _(): raton(CV, (0, 0), (40, 30), 1); v = js('return [visor.S.v.x,visor.S.v.y]'); assert v[0] > 20, str(v)

    @prueba('Medir una distancia')
    def _():
        pulsar('#h-reini'); pulsar('#h-dist'); m = lambda: raton(CV, (-100, 0), (100, 40)); cambia('#cv', m, 'medir') if PUEDE['d2'] else m()
        p = js('return visor.S.cortes[visor.S.i].ms[0].p'); assert abs(p[1][0] - p[0][0]) > 10; pulsar('#h-corte')

    @prueba('Reproducir')
    def _(): i = js('return visor.S.i'); pulsar('#bCine'); time.sleep(1); pulsar('#bCine'); j = js('return visor.S.i'); assert i != j; return f'{(j - i) % 214} cortes en 1 s'

    @prueba('Zoom con Ctrl + rueda')
    def _():
        z = js('return visor.S.v.z'); js("arguments[0].dispatchEvent(new WheelEvent('wheel',{deltaY:-50,ctrlKey:true,clientX:600,clientY:400,bubbles:true,cancelable:true}))", CV); assert js('return visor.S.v.z') > z

    if js("return 'GestureEvent' in window"):
        PELLIZCO = "const e=(t,s)=>{const x=new Event(t,{bubbles:true,cancelable:true});Object.assign(x,{scale:s,clientX:600,clientY:300});return !arguments[0].dispatchEvent(x)};const r=e('gesturestart',1);e('gesturechange',1.2);e('gesturechange',1.5);e('gestureend',1.5);return r"

        @prueba('Pellizco del panel táctil (evento simulado)')
        def _():
            pulsar('#h-reini'); z = js('return visor.S.v.z'); paro = js(PELLIZCO, CV); y = js('return visor.S.v.z')
            assert paro, 'Safari ampliaría la página entera'; assert abs(y / z - 1.5) < .01, f'zoom {z} -> {y}'; pulsar('#h-reini')

        @prueba('Pellizco del panel táctil en 3D (evento simulado)')
        def _():
            con_3d(); pulsar('#h-mpr'); esperar('visor.mpr'); z = js('return visor.mpr.p[3].cam.z'); paro = js(PELLIZCO, P3()); y = js('return visor.mpr.p[3].cam.z'); pulsar('#q-sal')
            assert paro, 'Safari ampliaría la página entera'; assert abs(y / z - 1.5) < .01, f'zoom {z} -> {y}'

    huellas = {}; ver_dicom()
    for nombre, fich in FORMATOS.items():
        @prueba('Formato: ' + nombre)
        def _():
            r = ajs("""const b=await (await fetch('/muestras/'+a[0])).blob(),i=await DICOM.leer(b),c=DICOM.cortes(i,a[0])[0],r=await DICOM.decodificar(c),x=r.datos||r.rgba;
              let h=0,s=0,m=Infinity,M=-Infinity;for(const v of x){h=(h*31+v)|0;s+=v;if(v<m)m=v;if(v>M)M=v}return {h,n:x.length,media:+(s/x.length).toFixed(2),m,M,w:r.w,alto:r.h}""", fich)
            assert r['M'] > r['m'], 'imagen plana'; huellas[nombre] = r['h']; return json.dumps(r)

    @prueba('Mismos píxeles en los formatos sin pérdida')
    def _(): v = {n: huellas.get(n) for n in IGUALES}; assert len(set(v.values())) == 1, str(v)

    @prueba('Abrir archivos con el botón')
    def _():
        abrir_por_entrada([MUESTRAS / 'CT_small.dcm', MUESTRAS / 'MR_small.dcm']); esperar('visor.series.length===2&&visor.S.actual', 30); se_ve('#cv')
        return ', '.join(js('return visor.series.map(s=>s.mod+" "+s.desc)'))

    @prueba('Abrir un ZIP')
    def _():
        z = SALIDA / 'estudio.zip'
        with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as f:
            for n in ('CT_small.dcm', 'MR_small_RLE.dcm', 'MR_small_jpeg_ls_lossless.dcm'): f.write(MUESTRAS / n, 'DICOM/' + n)
        js('visor.series[0].marca=1'); abrir_por_entrada([z]); esperar('!visor.series[0].marca&&visor.S.actual', 30); se_ve('#cv'); z.unlink(); return js('return visor.series.length+" series"')

    @prueba('Etiquetas y buscador')
    def _():
        pulsar('#bEtq'); assert js('return dEtq.open'); n = js('return lEtq.children.length'); d.find_element(By.ID, 'fEtq').send_keys('modalidad'); time.sleep(.3)
        m = js('return lEtq.children.length'); assert 0 < m < n, f'{n} -> {m}'; pulsar('#bCerrar'); return f'{n} etiquetas, {m} al buscar'

    @prueba('Soltar archivos arrastrados (evento simulado)')
    def _():
        ajs("""const f=new File([await (await fetch('/muestras/CT_small.dcm')).blob()],'CT_small.dcm'),t=new DataTransfer();t.items.add(f);visor.series[0].marca=1;
          const e=n=>document.body.dispatchEvent(new DragEvent(n,{dataTransfer:t,bubbles:true,cancelable:true}));e('dragenter');e('dragover');e('drop')""")
        esperar('!visor.series[0].marca&&visor.S.actual', 20)

    @prueba('Radiografía en JPG y PNG, con giro EXIF')
    def _():
        h = ajs("""const o={};for(const n of ['foto.png','foto.jpg','girada.jpg']){visor.series[0].marca=1;await visor.abrir([new File([await (await fetch('/'+n)).blob()],n)]);
          for(let i=0;i<100&&(visor.series[0].marca||!visor.S.actual);i++)await new Promise(r=>setTimeout(r,50));const f=visor.S.actual;let h=0;for(const v of f.datos)h=(h*31+v)|0;o[n]=[f.w,f.h,h]}return o""")
        assert h['foto.png'][:2] == [300, 200] and h['foto.jpg'][2] != h['girada.jpg'][2], str(h); return json.dumps(h)

    @prueba('JPG: un fallo pasajero al leer el canvas no lo pierde')
    def _():
        n = ajs("""const P=CanvasRenderingContext2D.prototype,g=P.getImageData;let n=0;P.getImageData=function(...q){if(n++<2)throw new DOMException('simulado','InvalidStateError');return g.apply(this,q)};
          try{const f=await DICOM.foto(await (await fetch('/foto.png')).blob(),'x','PNG');return [n,f.cols,f.rows]}finally{P.getImageData=g}"""); assert n == [3, 300, 200], str(n)

    @prueba('Calibrar la radiografía y medir')
    def _():
        pulsar('#h-cal'); raton(CV, (-60, 0), (60, 0)); esperar('dCal.open', 5); e = d.find_element(By.ID, 'fCal'); e.clear(); e.send_keys('50'); pulsar('#foCal .pri'); assert not js('return dCal.open')
        raton(CV, (-60, 60), (60, 60)); m = js('const c=visor.S.cortes[0],m=c.ms.at(-1),p=m.p;return [m.t,Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1])*c.sx]'); assert m[0] == 'dist' and abs(m[1] - 50) < .5, str(m); return f'{m[1]:.1f} mm'

    for nombre, (pref, cortes) in TAC.items() if os.environ.get('TAC_REAL') else ():
        @prueba('TAC real: ' + nombre)
        def _():
            claves = re.findall(r'<Key>([^<]+)</Key>', bajar(f'{CUBO}?list-type=2&prefix={pref}').decode()); assert len(claves) == cortes, f'{len(claves)} archivos'
            with concurrent.futures.ThreadPoolExecutor(16) as ex: datos = list(ex.map(lambda k: bajar(CUBO + k), claves))
            with zipfile.ZipFile(SALIDA / 'tac.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=1) as f:
                for k, b in zip(claves, datos): f.writestr(k, b)
            ajs("visor.series[0].marca=1;await visor.abrir([new File([await (await fetch('/tac.zip')).blob()],'tac.zip')])"); (SALIDA / 'tac.zip').unlink()
            esperar('!visor.series[0].marca&&visor.S.actual', 30); n = js('return visor.S.cortes.length'); assert n == cortes, f'{n} cortes'; se_ve('#cv')
            pulsar('#h-mpr'); esperar('visor.mpr&&document.getElementById("carga").hidden', 90)
            if PUEDE['d3']: se_ve('canvas.gl'); cambia('canvas.gl', lambda: raton(P3(), (-60, 40), (60, 70)), 'girar')
            for i in range(3): se_ve(js('return visor.mpr.p[arguments[0]].cv', i))
            return js("const v=visor.S.vol;let h=0;for(let i=0;i<v.d.length;i++)h=(h*31+v.d[i])|0;return v.n.join(' × ')+', huella '+h")

    if os.environ.get('URL_PUBLICADA'):
        @prueba('Página publicada')
        def _():
            d.get(os.environ['URL_PUBLICADA']); esperar('window.visor&&visor.mpr&&document.getElementById("carga").hidden', 90); se_ve('canvas.gl') if PUEDE['d3'] else se_ve(js('return visor.mpr.p[0].cv'))
            return d.current_url
finally:
    d.quit()

mal, omitidas = [r for r in resultados if r['ok'] is False], [r for r in resultados if r['ok'] is None]
(SALIDA / 'resultado.json').write_text(json.dumps({'navegador': version, 'resultados': resultados}, ensure_ascii=False, indent=1))
print(f'{version}: {len(resultados) - len(mal) - len(omitidas)} pruebas bien, {len(mal)} mal, {len(omitidas)} omitidas')
if os.environ.get('GITHUB_ACTIONS'):
    for nivel, l in (('error', mal), ('warning', omitidas), ('notice', [r for r in resultados if r['ok']])):
        if l: print(f'::{nivel} title={version}::' + '%0A'.join(f"{r['prueba']}: {r['detalle']} {r['errores'] or ''}".replace('%', '%25').replace('\n', ' ') for r in l))
sys.exit(bool(mal))
