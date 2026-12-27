import base64, os, shutil, subprocess, sys, time, json, pathlib, threading, http.server, functools
from selenium.webdriver.common.by import By
src=pathlib.Path('pruebas/navegador.py').read_text().split("SALIDA.mkdir")[0]
sys.argv=['x','safari']; g={'__name__':'x','__file__':str(pathlib.Path('pruebas/navegador.py').resolve())}; exec(compile(src,'n','exec'),g)
informes=[]
JS=b"""<script>setInterval(()=>{const b=document.getElementById('bAbrir');if(!b||!window.visor)return;const r=b.getBoundingClientRect();
fetch('/informe',{method:'POST',body:JSON.stringify({x:screenX+r.x+r.width/2,y:screenY+outerHeight-innerHeight+r.y+r.height/2,dim:[screenX,screenY,outerWidth,outerHeight,innerWidth,innerHeight],foco:document.hasFocus(),listo:document.getElementById('carga').hidden&&visor.series.length,series:visor.series.map(s=>s.desc+' '+s.cortes.length),pinta:!!(visor.S&&visor.S.actual),aviso:document.getElementById('aviso').textContent,errores})})},700)</script>"""
class H(g['Servidor']):
    def do_POST(self):
        informes.append(json.loads(self.rfile.read(int(self.headers['Content-Length'])))); self.send_response(204); self.end_headers()
    def do_GET(self):
        if self.path=='/panel':
            b=(g['RAIZ']/'index.html').read_bytes().replace(b'<meta charset="utf-8">',b'<meta charset="utf-8">'+g['ESPIA']+JS,1); self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
        else: super().do_GET()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(g['RAIZ']))); threading.Thread(target=srv.serve_forever,daemon=True).start()
U=f'http://127.0.0.1:{srv.server_port}/'; out=[]
def P(n,f):
    try: r=f()
    except Exception as e: r='EXC '+str(e)[:300]
    out.append(n+': '+(r if isinstance(r,str) else json.dumps(r,ensure_ascii=False))); print(out[-1],flush=True)
d=g['arrancar'](); g['d']=d; js=d.execute_script
d.get(U); P('espera',lambda:g['esperar']('window.visor&&visor.mpr&&visor.series.length===3',60)); time.sleep(3)
pathlib.Path('a.png').write_bytes(d.get_screenshot_as_png()); subprocess.run(['sips','-s','format','jpeg','-s','formatOptions','40','--resampleWidth','720','a.png','--out','a.jpg'],capture_output=True)
# una entrada de archivo ajena al visor, con el archivo en varios sitios
casa=pathlib.Path.home(); sitios=[g['MUESTRAS']/'CT_small.dcm']
for c in ('Downloads','Documents',''):
    q=casa/c/'CT_prueba.dcm'; shutil.copy(sitios[0],q); sitios.append(q)
for s in sitios:
    js("const o=document.getElementById('ajena');o&&o.remove();const i=document.createElement('input');i.type='file';i.id='ajena';i.style='position:fixed;z-index:9;top:0;left:0';document.body.append(i);window.reg=[];i.onchange=()=>{for(const f of i.files)f.arrayBuffer().then(b=>reg.push('leido '+b.byteLength),q=>reg.push('ERR '+q.name))}")
    P('ajena '+str(s.parent),lambda:d.find_element(By.ID,'ajena').send_keys(str(s))); time.sleep(1.5); P(' ->',lambda:js('return reg'))
d.quit(); time.sleep(2)
# Safari sin WebDriver, con ratón y teclado del sistema y el panel de abrir de macOS
def osa(t,l='AppleScript'):
    r=subprocess.run(['osascript','-l',l,'-e',t],capture_output=True,text=True,timeout=40); return (r.stdout+r.stderr).strip()
def clic(x,y): return osa(f"ObjC.import('CoreGraphics');const p={{x:{x},y:{y}}};for(const t of [5,1,2]){{$.CGEventPost(0,$.CGEventCreateMouseEvent(null,t,p,0));delay(.15)}}",'JavaScript')
P('abrir safari',lambda:subprocess.run(['open','-a','Safari',U+'panel'],capture_output=True,text=True).stderr)
t=time.time()
while time.time()-t<50 and not (informes and informes[-1]['listo']==3): time.sleep(.5)
P('informe',lambda:informes[-1] if informes else 'ninguno'); P('activar',lambda:osa('tell application "Safari" to activate')); time.sleep(1)
if informes:
    P('clic',lambda:clic(informes[-1]['x'],informes[-1]['y'])); time.sleep(2); subprocess.run(['screencapture','-x','p.png'])
    P('hojas',lambda:osa('tell application "System Events" to tell process "Safari" to get {name of windows, count of sheets of window 1}'))
    P('teclas',lambda:osa(f'tell application "System Events"\nkeystroke "g" using {{command down, shift down}}\ndelay 1.5\nkeystroke "{casa}/Downloads/CT_prueba.dcm"\ndelay 1.5\nkey code 36\ndelay 1.5\nkey code 36\nend tell')); time.sleep(5); P('final',lambda:informes[-1])
    if (sys.argv or 1): subprocess.run(['sips','-s','format','jpeg','-s','formatOptions','35','--resampleWidth','700','p.png','--out','p.jpg'],capture_output=True)
print('::notice title=diag::'+'\n'.join(out).replace('%','%25').replace('\n','%0A'))
