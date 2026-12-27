import base64,sys
b=base64.b64encode(open(sys.argv[1],'rb').read()).decode(); n=[b[i:i+4000] for i in range(0,len(b),4000)]; print(len(n))
for i,c in enumerate(n[:10]): print(f'::notice title=foto {sys.argv[1][0]} {i}::{c}')
