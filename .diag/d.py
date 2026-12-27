import pathlib,subprocess,sys  # segunda vuelta
s=pathlib.Path('pruebas/navegador.py').read_text(); i=s.index("    @prueba('Fracturas: reducir"); j=s.index("finally:\n    d.quit()")
pathlib.Path('pruebas/corta.py').write_text(s[:i]+s[j:])
for k in range(8):
    o=subprocess.run([sys.executable,'pruebas/corta.py','safari'],capture_output=True,text=True).stdout
    for l in o.split('\n'):
        if l.startswith(('FALLO','Safari no','la vent')) or 'pruebas bien' in l: print('RONDA',k,l[:900],flush=True)
