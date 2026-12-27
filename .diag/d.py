import subprocess,time,json,threading,http.server,functools,pathlib,base64,shutil,zipfile
from PIL import Image
import pydicom.data
M=pathlib.Path(pydicom.data.__file__).parent/'test_files'; D=pathlib.Path.home()/'Downloads'; E=D/'estudio'; E.mkdir(exist_ok=True)
for n in ('CT_small.dcm','MR_small.dcm'): shutil.copy(M/n,E/n)
with zipfile.ZipFile(D/'estudio.zip','w',zipfile.ZIP_DEFLATED) as z:
    for n in ('CT_small.dcm','MR_small.dcm','MR_small_RLE.dcm'): z.write(M/n,'DICOM/'+n)
Image.linear_gradient('L').resize((500,400)).save(D/'radio.jpg')
R=pathlib.Path('.').resolve(); inf=[]; gl={}
JS="""<script>let env=0;setInterval(()=>{if(!window.visor)return;const p=i=>{const r=document.getElementById(i).getBoundingClientRect();return [screenX+r.x+r.width/2,screenY+outerHeight-innerHeight+r.y+r.height/2]};
fetch('/inf',{method:'POST',body:JSON.stringify({a:p('bAbrir'),c:p('bCarp'),ancho:innerWidth,listo:document.getElementById('carga').hidden&&visor.series.length,series:visor.series.map(s=>s.mod+' '+s.desc+' '+s.cortes.length),pinta:!!(visor.S&&visor.S.actual),errores:window.errs})});
if(!env&&visor.series.length===3&&visor.mpr&&visor.mpr.p[3]){env=1;setTimeout(()=>{const g=visor.mpr.p[3].gl.getContext('webgl2'),w=g.drawingBufferWidth,h=g.drawingBufferHeight,b=new Uint8Array(w*h*4);g.readPixels(0,0,w,h,6408,5121,b);fetch('/gl?'+w+','+h,{method:'POST',body:b})},2500)}},600);window.errs=[];addEventListener('error',e=>errs.push(e.message))</script>"""
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_POST(self):
        b=self.rfile.read(int(self.headers['Content-Length']))
        if self.path.startswith('/gl'): gl['t']=tuple(map(int,self.path.split('?')[1].split(','))); gl['b']=b
        else: inf.append(json.loads(b))
        self.send_response(204); self.end_headers()
    def do_GET(self):
        if self.path!='/': return super().do_GET()
        b=(R/'index.html').read_text().replace('</body>',JS+'</body>').encode(); self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(R))); threading.Thread(target=s.serve_forever,daemon=True).start()
def osa(t,l='AppleScript'):
    try: r=subprocess.run(['osascript','-l',l,'-e',t],capture_output=True,text=True,timeout=40); return (r.stdout+r.stderr).strip()
    except Exception as e: return str(e)[:100]
def clic(p): return osa(f"ObjC.import('CoreGraphics');const p={{x:{p[0]},y:{p[1]}}};for(const t of [5,1,2]){{$.CGEventPost(0,$.CGEventCreateMouseEvent(null,t,p,0));delay(.15)}}",'JavaScript')
tecla=lambda t:osa('tell application "System Events" to '+t)
subprocess.run(['open','-a','Safari',f'http://127.0.0.1:{s.server_port}/'])
t=time.time()
while time.time()-t<60 and not (inf and inf[-1]['listo']==3): time.sleep(.5)
time.sleep(4); out={'inicio':inf[-1] if inf else None}; fotos=[]
def foto(n): subprocess.run(['screencapture','-x',n+'.png']); fotos.append(n+'.png')
foto('0')
for k,b,ruta in (('zip','a',D/'estudio.zip'),('carpeta','c',E),('jpg','a',D/'radio.jpg')):
    r=[clic(inf[-1][b])]; time.sleep(2.5); r.append(tecla('keystroke "g" using {command down, shift down}')); time.sleep(1.5); r.append(tecla(f'keystroke "{ruta}"')); time.sleep(1.5); r.append(tecla('key code 36')); time.sleep(1.5); foto(k+'1'); r.append(tecla('key code 36')); time.sleep(3); foto(k+'2'); out[k]={'teclas':[x for x in r if x],**inf[-1]}
    if k=='carpeta' and 'CT' not in str(inf[-1]['series']) or k=='carpeta': r=tecla('key code 53') if tecla('tell process "Safari" to count of sheets of window 1')!='0' else ''
if gl: Image.frombytes('RGBA',gl['t'],gl['b']).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert('RGB').save('gl.png'); fotos.insert(0,'gl.png')
hoja=Image.new('RGB',(1080,1080))
for i,f in enumerate(fotos[:9]): im=Image.open(f).convert('RGB'); im.thumbnail((360,360)); hoja.paste(im,(360*(i%3),360*(i//3)))
hoja.save('h.jpg',quality=48)
print('::notice title=diag::'+json.dumps(out,ensure_ascii=False).replace('%','%25'))
b=base64.b64encode(pathlib.Path('h.jpg').read_bytes()).decode(); print(len(b)); pathlib.Path('trozos.json').write_text(json.dumps([b[i:i+4000] for i in range(0,len(b),4000)]))
