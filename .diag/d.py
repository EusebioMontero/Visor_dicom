import sys,pathlib,json,time,threading,http.server,functools,subprocess
src=pathlib.Path('pruebas/navegador.py').read_text().split("SALIDA.mkdir")[0]
sys.argv=['x','safari']; g={'__name__':'x','__file__':str(pathlib.Path('pruebas/navegador.py').resolve())}; exec(compile(src,'n','exec'),g)
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(g['Servidor'],directory=str(g['RAIZ']))); threading.Thread(target=s.serve_forever,daemon=True).start()
g['PUEDE']={'d2':False,'d3':True}
EST="""const q=visor.mpr.p[3],G=q.gl.getContext('webgl2');return {cam:[...q.cam.R,...q.cam.pan].map(x=>+x.toFixed(3)),ev:window.evs,foco:document.hasFocus(),perdido:G.isContextLost(),err:G.getError(),raf:window.nraf,llave:q.key&&q.key.length,vis:document.visibilityState,cuadro:JSON.stringify([q.gl.width,q.gl.height])}"""
for k in range(12):
    d=g['arrancar'](); g['d']=d; js=d.execute_script
    try:
        d.get(f'http://127.0.0.1:{s.server_port}/control'); js(g['CONTROL']); d.get(f'http://127.0.0.1:{s.server_port}/'); g['esperar']('window.visor&&visor.mpr&&visor.series.length===3',60)
        js("window.evs={};window.nraf=0;(function r(){nraf++;requestAnimationFrame(r)})();for(const t of ['pointerdown','pointermove','pointerup','pointercancel','webglcontextlost','webglcontextrestored'])addEventListener(t,e=>{evs[t]=(evs[t]||0)+1;if(t==='pointerdown')evs.en=e.target.className||e.target.tagName},true)")
        P=js('return visor.mpr.p[3].cv'); r=[]; g['huella']('canvas.gl'); d.get_screenshot_as_png(); js('const v=visor.series[0].vol.d;let h=0;for(let i=0;i<v.length;i++)h=(h*31+v[i])|0;return h'); d.get_screenshot_as_png()
        for v in ((-200,60),(-60,100)),((-100,20),(50,60)):
            a=g['huella']('canvas.gl'); e0=js(EST); g['raton'](P,*v); b=g['huella']('canvas.gl'); r.append([a,b,e0,js(EST)]); d.get_screenshot_as_png()
        mal=[x for x in r if x[0][0]==x[1][0]]; print('RONDA',k,'mal' if mal else 'bien',json.dumps(mal) if mal else '',flush=True)
        if mal: time.sleep(2); print('  2 s después',g['huella']('canvas.gl'),json.dumps(js(EST)))
    except Exception as e: print('RONDA',k,'EXC',str(e)[:200],flush=True)
    d.quit(); time.sleep(1)
