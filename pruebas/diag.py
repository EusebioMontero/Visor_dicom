import base64, os, subprocess, sys, time, json, runpy, pathlib, threading, http.server, functools
from selenium import webdriver
from selenium.webdriver.common.by import By
src=pathlib.Path('pruebas/navegador.py').read_text().split("SALIDA.mkdir")[0]
sys.argv=['x','safari']; g={'__name__':'x','__file__':str(pathlib.Path('pruebas/navegador.py').resolve())}; exec(compile(src,'n','exec'),g)
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(g['Servidor'],directory=str(g['RAIZ']))); threading.Thread(target=srv.serve_forever,daemon=True).start()
d=g['arrancar'](); g['d']=d; out=[]
def P(n,f):
    try: r=f()
    except Exception as e: r='EXC '+str(e)[:300]
    out.append(n+': '+(r if isinstance(r,str) else json.dumps(r))); print(out[-1],flush=True)
fotos=[]
def foto(n):
    try:
        pathlib.Path(n+'.png').write_bytes(d.get_screenshot_as_png()); subprocess.run(['sips','-s','format','jpeg','-s','formatOptions','45','--resampleWidth','700',n+'.png','--out',n+'.jpg'],capture_output=True); fotos.append(n)
    except Exception as e: out.append('foto '+str(e)[:200])
js=d.execute_script
d.get(f'http://127.0.0.1:{srv.server_port}/')
P('espera',lambda:g['esperar']('window.visor&&visor.mpr&&visor.series.length===3',60)); time.sleep(3); foto('a')
P('ventana',lambda:js('return [document.visibilityState,document.hasFocus(),innerWidth,innerHeight,devicePixelRatio,errores]'))
P('canvas',lambda:js("return [...document.querySelectorAll('canvas')].map(c=>{const r=c.getBoundingClientRect();let e='';try{const t=document.createElement('canvas');t.width=200;t.height=150;const x=t.getContext('2d');x.drawImage(c,0,0,200,150);e='dibuja ';const p=x.getImageData(0,0,200,150).data;let n=0;for(let i=0;i<p.length;i+=4)if(p[i]+p[i+1]+p[i+2]>60)n++;e+=n}catch(q){e+=q.name+' '+q.message}return [c.id||c.className||c.getAttribute('aria-label'),c.width,c.height,Math.round(r.width),Math.round(r.height),e]})"))
P('huella cv',lambda:js(g['HUELLA'],'canvas.gl'))
P('huella elemento',lambda:js(g['HUELLA'],js('return visor.mpr.p[0].cv')))
d.find_element(By.ID,'q-sal').click(); time.sleep(1); foto('b')
P('huella cv 2d',lambda:js(g['HUELLA'],'#cv'))
js("window.reg=[];for(const t of ['input','change'])document.addEventListener(t,e=>{if(e.target.type==='file'){const f=[...e.target.files];reg.push(t+' '+f.map(x=>x.name+':'+x.size));f.forEach(x=>x.arrayBuffer().then(b=>reg.push('leido '+b.byteLength),q=>reg.push('ERR '+q.name+' '+q.message)))}},true)")
M=g['MUESTRAS']
for n,r in (('uno',[M/'CT_small.dcm']),('dos',[M/'CT_small.dcm',M/'MR_small.dcm'])):
    P('abrir '+n,lambda:g['abrir_por_entrada'](r)); time.sleep(3); P('registro',lambda:js('const r=reg;reg=[];return [r,errores,visor.series.length,document.getElementById("aviso").textContent,document.getElementById("fArch").files.length]'))
foto('c')
d.quit(); esc=lambda s:s.replace('%','%25').replace('\n','%0A')
print('::notice title=diag::'+esc('\n'.join(out)))
for n in fotos:
    b=base64.b64encode(pathlib.Path(n+'.jpg').read_bytes()).decode(); print(n,len(b)); print(f'::notice title=foto {n}::{b}')
