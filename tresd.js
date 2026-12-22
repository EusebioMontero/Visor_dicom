// Vista 3D: trazado de rayos sobre el volumen (WebGL2, proyección paralela) con las piezas dibujadas como malla.
const VISTA3D = cv => {
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); if (!gl) return null;
  const DIST = 600, prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;precision highp sampler2D;\n' + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, u }; };
  let P, M;
  try {
    M = prog(`layout(location=0) in vec3 a;layout(location=1) in vec3 n;uniform vec3 o,X,Y,Z,R,U,F,cen;uniform vec2 pan,med;out vec3 vn;
void main(){vec3 w=o+X*a.x+Y*a.y+Z*a.z-cen;vn=X*n.x+Y*n.y+Z*n.z;gl_Position=vec4((vec2(dot(w,R),dot(w,U))+pan)/med,dot(w,F)/${DIST}.,1);}`,
      `in vec3 vn;uniform vec3 R,U,F,col;out vec4 c;void main(){vec3 n=normalize(vn);if(dot(n,F)>0.)n=-n;vec3 l=normalize(-F+U*.6-R*.5);float d=max(0.,dot(n,l)),s=pow(max(0.,dot(reflect(-l,n),-F)),24.);c=vec4(col*(.28+.75*d)+s*.5,1);}`);
    P = prog(`void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`, `
uniform sampler3D V,W;uniform sampler2D C,D;uniform vec3 tam,R,U,F,cen,paso;uniform vec2 res,pan;uniform float esc,iso,opaco,corte;uniform vec4 vis;uniform int nc;uniform float fr;uniform vec3 fO,fN,fT;uniform mat3 fR;uniform vec3 cp[2],cn[2],co[2],cm[2];out vec4 sal;
float linea(vec3 p){return dot(p-fO,fN)+1.5*sin(p.x*.45+p.y*.2)+1.3*sin(p.z*.5+p.y*.4);}
vec3 inv(vec3 p){return (p-fO-fT)*fR+fO;}
bool frag(vec3 p,float m){return p.x<tam.x*.5&&linea(p)>m&&texture(W,p/tam).r>.5;}
float val(vec3 p){vec3 q=p/tam;float h=texture(V,q).r;if(fr>.5){if(frag(p,-.6))h=-1000.;vec3 z=inv(p);if(all(greaterThan(z,vec3(0)))&&all(lessThan(z,tam))&&vis.x>.5&&frag(z,.6))return max(h,texture(V,z/tam).r);}if(nc>0&&texture(W,q).r>.5)for(int i=0;i<nc;i++){vec3 w=p-cp[i];if(dot(w,cn[i])>0.&&dot(p-co[i],cm[i])>4.&&dot(w,w)<4900.)return -2000.;}if(corte>.5)h-=2500.*(1.-smoothstep(.3,.7,dot(texture(W,q),vis)));return h;}
void main(){vec2 q=(gl_FragCoord.xy-res*.5)*esc-pan;vec3 o=cen+R*q.x+U*q.y-F*${DIST}.,f=F+vec3(1e-6);
vec3 a=-o/f,b=(tam-o)/f,mn=min(a,b),mx=max(a,b);float t0=max(max(mn.x,mn.y),mn.z),t1=min(min(mx.x,mx.y),mx.z);
vec2 uv=gl_FragCoord.xy/res;float d=texture(D,uv).r;vec3 pc=texture(C,uv).rgb;bool hay=d<1.;float tp=d*${2 * DIST}.;
vec3 fondo=mix(vec3(.035,.06,.08),vec3(.11,.17,.21),uv.y);vec3 col=vec3(0);float al=0.;
if(t1>t0){float fin=hay?min(t1,tp):t1,h=max(.8,min(paso.x,min(paso.y,paso.z))*.75),t=t0+h*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5),ant=-3000.;
for(int i=0;i<1100;i++){if(t>fin||al>.97)break;float x=val(o+F*t);
if(x>iso&&ant<=iso){float lo=t-h,hi=t;for(int k=0;k<5;k++){float m=(lo+hi)*.5;if(val(o+F*m)>iso)hi=m;else lo=m;}
vec3 p=o+F*hi,e=paso*1.1;vec3 g=vec3(val(p+vec3(e.x,0,0))-val(p-vec3(e.x,0,0)),val(p+vec3(0,e.y,0))-val(p-vec3(0,e.y,0)),val(p+vec3(0,0,e.z))-val(p-vec3(0,0,e.z)))/e;
vec3 n=-g/max(length(g),1e-3);float nv=abs(dot(n,F));if(dot(n,F)>0.)n=-n;vec3 l=normalize(-F+U*.6-R*.5);
float df=max(0.,dot(n,l)),sp=pow(max(0.,dot(reflect(-l,n),-F)),18.);float w=texture(W,p/tam).r;bool mov=fr>.5&&frag(inv(p),.3);
vec3 bc=mix(vec3(.93,.88,.78),vec3(.98,.80,.62),w);if(mov)bc=vec3(.66,.84,.9);vec3 s=bc*(.2+.85*df)+sp*.14;s*=mix(1.,.62,clamp((hi-t0)/(t1-t0),0.,1.));
float k=opaco>.5?1.:mix(.1,.8,pow(1.-nv,1.8));col+=(1.-al)*k*s;al+=(1.-al)*k;}
ant=x;t+=h;}}
vec3 bajo=hay?pc:fondo;vec3 r=col+(1.-al)*bajo;if(hay&&al>.5)r=mix(r,pc,.22);sal=vec4(pow(r,vec3(.9)),1);}`);
  } catch (e) { console.warn(e); return null; }
  const tex = (tipo, fil) => { const t = gl.createTexture(); gl.bindTexture(tipo, t); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(tipo, k, gl.CLAMP_TO_EDGE); gl.texParameteri(tipo, gl.TEXTURE_MIN_FILTER, fil); gl.texParameteri(tipo, gl.TEXTURE_MAG_FILTER, fil); return t; };
  const tC = tex(gl.TEXTURE_2D, gl.NEAREST), tD = tex(gl.TEXTURE_2D, gl.NEAREST), fb = gl.createFramebuffer(), bufs = new Map(), vacio = gl.createVertexArray(); let tV, tW, vol, w = 0, h = 0;
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  function volumen(V, etiq) {
    if (vol === V) return; vol = V; if (tV) { gl.deleteTexture(tV); gl.deleteTexture(tW); }
    const [x, y, z] = V.n, n = x * y, f = new Float32Array(n); tV = tex(gl.TEXTURE_3D, gl.LINEAR); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R16F, x, y, z);
    for (let k = 0; k < z; k++) { f.set(V.d.subarray(k * n, k * n + n)); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, k, x, y, 1, gl.RED, gl.FLOAT, f); }
    tW = tex(gl.TEXTURE_3D, gl.LINEAR); // peso de cada hueso: rojo fémur, verde pelvis, azul sacro
    if (etiq) { gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, x, y, z); const b = new Uint8Array(n * 4); for (let k = 0; k < z; k++) { b.fill(0); for (let i = 0; i < n; i++) { const l = etiq[k * n + i] & 7; b[i * 4 + (l > 3 ? 0 : l === 3 ? 2 : 1)] = 255; } gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, k, x, y, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); } }
    else gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
  // cam: {R,U,F,cen,pan:[mm],esc: mm por píxel del canvas}
  function dibujar(cam, piezas, o) {
    if (!vol) return; const W = cv.width, H = cv.height;
    if (W !== w || H !== h) { w = W; h = H; gl.bindTexture(gl.TEXTURE_2D, tC); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindTexture(gl.TEXTURE_2D, tD); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, W, H, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tC, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tD, 0); }
    gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(M.p);
    const c3 = (p, k, x) => gl.uniform3fv(p.u[k], x); for (const k of ['R', 'U', 'F', 'cen']) c3(M, k, cam[k]); gl.uniform2fv(M.u.pan, cam.pan); gl.uniform2f(M.u.med, W * cam.esc / 2, H * cam.esc / 2);
    for (const p of piezas) {
      const k = p.t + p.L; let b = bufs.get(k);
      if (!b) { const m = PIEZAS.malla(p); b = { a: gl.createVertexArray(), n: m.length / 6 }; gl.bindVertexArray(b.a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m, gl.STATIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); } bufs.set(k, b); }
      const B = PIEZAS.base(p); c3(M, 'o', p.p); c3(M, 'X', B[0]); c3(M, 'Y', B[1]); c3(M, 'Z', B[2]); c3(M, 'col', p === o.sel ? [1, .5, .38] : PIEZAS.TIPOS[p.t].color); gl.bindVertexArray(b.a); gl.drawArrays(gl.TRIANGLES, 0, b.n);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); gl.useProgram(P.p); gl.bindVertexArray(vacio);
    [[gl.TEXTURE_3D, tV, 'V'], [gl.TEXTURE_3D, tW, 'W'], [gl.TEXTURE_2D, tC, 'C'], [gl.TEXTURE_2D, tD, 'D']].forEach(([t, x, k], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(t, x); gl.uniform1i(P.u[k], i); }); gl.activeTexture(gl.TEXTURE0);
    for (const k of ['R', 'U', 'F', 'cen']) c3(P, k, cam[k]); c3(P, 'tam', vol.n.map((n, i) => n * vol.e[i])); c3(P, 'paso', vol.e); gl.uniform2f(P.u.res, W, H); gl.uniform2fv(P.u.pan, cam.pan);
    gl.uniform1f(P.u.esc, cam.esc); gl.uniform1f(P.u.iso, o.iso); gl.uniform1f(P.u.opaco, o.opaco ? 1 : 0); gl.uniform1f(P.u.corte, o.vis.every(x => x) ? 0 : 1); gl.uniform1f(P.u.fr, o.frag ? 1 : 0); if (o.frag) { const f = o.frag; c3(P, 'fO', f.O); c3(P, 'fN', f.n); c3(P, 'fT', f.t); gl.uniformMatrix3fv(P.u.fR, false, [0, 1, 2].flatMap(j => [0, 1, 2].map(i => f.R[i][j]))); } const C = (o.cortes || []).slice(0, 2); gl.uniform1i(P.u.nc, C.length); if (C.length) for (const [k, x] of [['cp', 'p'], ['cn', 'n'], ['co', 'o'], ['cm', 'm']]) gl.uniform3fv(P.u[k], C.flatMap(c => c[x])); gl.uniform4f(P.u.vis, ...o.vis.map(x => x ? 1 : 0), 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { volumen, dibujar, DIST };
};
