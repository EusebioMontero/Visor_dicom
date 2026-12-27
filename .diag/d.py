import subprocess,time,json,threading,http.server,functools,pathlib,base64,sys
from PIL import Image
R=pathlib.Path('.').resolve(); inf={}
VER="""<script>setTimeout(async()=>{const o={};const T=(n,f)=>{try{o[n]=f()}catch(e){o[n]='EXC '+e.name+' '+e.message}};
const lee=(c,w)=>{const t=document.createElement('canvas');t.width=t.height=20;const x=t.getContext('2d',w?{willReadFrequently:true}:{});x.drawImage(c,0,0,20,20);return [...x.getImageData(10,10,1,1).data].join()};
const a=document.querySelector('canvas');for(const w of [false,true]){T('directo '+w,()=>{const t=document.createElement('canvas');t.width=t.height=300;const x=t.getContext('2d',{willReadFrequently:w});x.fillStyle='#f80';x.fillRect(0,0,300,300);return [...x.getImageData(10,10,1,1).data].join()});if(a)T('copia '+w,()=>lee(a,w))}
T('webgl',()=>{const g=document.createElement('canvas').getContext('webgl2');if(!g)return 'no hay';g.clearColor(0,1,0,1);g.clear(16384);const p=new Uint8Array(4);g.readPixels(0,0,1,1,6408,5121,p);const e=g.getExtension('WEBGL_debug_renderer_info');return p.join()+' err '+g.getError()+' perdido '+g.isContextLost()+' '+g.getParameter(e?37446:7937)});
o.raf=await Promise.race([new Promise(r=>requestAnimationFrame(()=>r('si'))),new Promise(r=>setTimeout(()=>r('no'),3000))]);
if(window.visor&&visor.mpr){const g=visor.mpr.p[3].gl.getContext('webgl2');const p=new Uint8Array(4*g.drawingBufferWidth*g.drawingBufferHeight);g.readPixels(0,0,g.drawingBufferWidth,g.drawingBufferHeight,6408,5121,p);let n=0;for(let i=0;i<p.length;i+=4)if(p[i]+p[i+1]+p[i+2]>150)n++;o.visor3d=[g.drawingBufferWidth,g.drawingBufferHeight,n,g.getError(),g.isContextLost()]}
fetch('/inf'+location.pathname,{method:'POST',body:JSON.stringify(o)})},ESPERA)</script>"""
PAG={'texto':'<h1 style="font-size:80px">Hola texto</h1><button>Boton</button>','canvas':'<h1>canvas</h1><canvas id=c width=400 height=300></canvas><script>const x=c.getContext("2d");x.fillStyle="#f80";x.fillRect(0,0,400,300)</script>','visor':None}
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_POST(self): inf[self.path[4:]]=self.rfile.read(int(self.headers['Content-Length'])).decode(); self.send_response(204); self.end_headers()
    def do_GET(self):
        k=self.path.strip('/')
        if k not in PAG: return super().do_GET()
        v=VER.replace('ESPERA','9000' if k=='visor' else '1500'); b=(('<!DOCTYPE html><meta charset=utf-8>'+PAG[k]+v) if PAG[k] else (R/'index.html').read_text().replace('</body>',v+'</body>')).encode()
        self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(R))); threading.Thread(target=s.serve_forever,daemon=True).start()
hoja=Image.new('RGB',(1080,720)); 
for i,k in enumerate(PAG):
    subprocess.run(['open','-a','Safari',f'http://127.0.0.1:{s.server_port}/{k}']); t=time.time()
    if not i: time.sleep(5); subprocess.run(['osascript','-e','tell application "Safari" to activate','-e','tell application "Safari" to set bounds of window 1 to {0,30,1024,740}'])
    while time.time()-t<30 and '/'+k not in inf: time.sleep(.5)
    time.sleep(1.5); subprocess.run(['screencapture','-x',k+'.png']); im=Image.open(k+'.png').convert('RGB'); print(im.size); w=540; im=im.resize((w,int(im.height*w/im.width))); hoja.paste(im.crop((0,0,540,360)),(540*(i%2),360*(i//2)))
hoja.save('h.jpg',quality=45)
print('::notice title=diag::'+json.dumps(inf).replace('%','%25'))
b=base64.b64encode(pathlib.Path('h.jpg').read_bytes()).decode(); print(len(b))
import json as J
pathlib.Path('trozos.json').write_text(J.dumps([b[i:i+4000] for i in range(0,len(b),4000)]))
