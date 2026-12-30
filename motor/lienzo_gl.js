// El dibujo de la cancha en la placa de video. Haxball dibuja con Canvas 2D: cada línea, disco y nombre es una orden aparte
// que Chromium traduce. Este objeto se hace pasar por ese Canvas 2D (entiende las órdenes que usa Haxball) pero junta todo
// lo del cuadro y se lo manda a la placa en UNA sola orden de WebGL 2. Así el código de Haxball no se toca: se ve lo mismo.
// Entiende también lo que dibuja la capa de River Haxball (recortes, textos, imágenes giradas, luces que se suman). El mismo
// archivo va en app-cero/motor y en app-haxball/motor (tests/test_motor.js mira que sean iguales).
// Se mete adentro de la página del juego como texto, así que no puede usar nada de afuera de la función.
function lienzoGL(lienzo, op) {
  "use strict";
  const gl = lienzo.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, desynchronized: !!op.directo,
    powerPreference: "high-performance", preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: !op.forzar });
  if (!gl) return null;
  const N = 28, MAX = 6000, datos = new Float32Array(MAX * N), LADO = 2048;
  let cant = 0, pedido = false, vivo = true;
  // ---------- los programas ----------
  const VS = `#version 300 es
layout(location=0) in vec4 caja; layout(location=1) in vec4 p0; layout(location=2) in vec4 p1; layout(location=3) in vec4 color; layout(location=4) in vec4 que; layout(location=5) in vec4 rec; layout(location=6) in vec4 mas;
uniform vec2 tam; out highp vec2 p; flat out highp vec4 a,b; flat out vec4 col; flat out highp vec4 q,r,m;
void main(){ vec2 e=vec2(gl_VertexID&1,gl_VertexID>>1); p=mix(caja.xy,caja.zw,e); a=p0;b=p1;col=color;q=que;r=rec;m=mas; vec2 c=p/tam*2.-1.; gl_Position=vec4(c.x,-c.y,0,1); }`;
  const FS = `#version 300 es
precision highp float; in highp vec2 p; flat in highp vec4 a,b; flat in vec4 col; flat in highp vec4 q,r,m; out vec4 sale;
uniform sampler2D atlas,t1,t2,t3,g0,g1,g2,g3,g4,g5,g6,g7,g8;
float cajaR(vec2 v,vec2 h,float r){ vec2 k=abs(v)-h+r; return r>0. ? length(max(k,0.))+min(max(k.x,k.y),0.)-r : max(k.x,k.y); }
vec4 grande(int n,vec2 uv){ return n==5?texture(g0,uv):n==6?texture(g1,uv):n==7?texture(g2,uv):n==8?texture(g3,uv):n==9?texture(g4,uv):n==10?texture(g5,uv):n==11?texture(g6,uv):n==12?texture(g7,uv):texture(g8,uv); }
void pinta(vec4 x){ if(r.z>0.) x*=clamp(.5-cajaR(p-r.xy,r.zw,m.x),0.,1.); if(m.y>0.) x.a=0.; sale=x; }
void main(){
  int t=int(q.x); float d; vec4 c=col;
  if(t==7){ pinta(texture(atlas,b.xy+(p-a.xy)*b.zw)*q.z); return; }
  if(t==8){ vec2 u=a.xy*p.x+a.zw*p.y+b.xy; vec2 ux=dFdx(col.xy+col.zw*u),uy=dFdy(col.xy+col.zw*u); if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) discard; vec2 uv=col.xy+col.zw*u; int n=int(q.w);
    pinta((n==1?textureGrad(atlas,uv,ux,uy):grande(n,uv))*q.z); return; }
  if(t==0) d=cajaR(p-a.xy,a.zw,q.y);
  else if(t==1) d=abs(cajaR(p-a.xy,a.zw,b.x))-q.y*.5;
  else if(t==2) d=length(p-a.xy)-a.z;
  else if(t==3) d=abs(length(p-a.xy)-a.z)-q.y*.5;
  else if(t==9){ vec2 u=a.zw-a.xy; vec2 v=p-a.xy; d=length(v-u*clamp(dot(v,u)/max(dot(u,u),1e-6),0.,1.))-q.y*.5; }
  else if(t==4){ vec2 u=a.zw-a.xy; float l=length(u); u/=max(l,1e-4); vec2 v=p-(a.xy+a.zw)*.5; d=max(abs(dot(v,u))-l*.5,abs(v.x*u.y-v.y*u.x)-q.y*.5); }
  else if(t==5){ vec2 v=p-a.xy; float x=dot(v,b.xy),y=abs(v.x*b.y-v.y*b.x); d=max(abs(length(v)-a.z)-q.y*.5,y*b.z-x*b.w); }
  else { vec2 A=a.xy,B=a.zw,C=b.xy,n; d=-1e5; float s=sign((B.x-A.x)*(C.y-A.y)-(B.y-A.y)*(C.x-A.x));
    n=normalize(B-A); d=max(d,s*dot(p-A,vec2(n.y,-n.x))); n=normalize(C-B); d=max(d,s*dot(p-B,vec2(n.y,-n.x))); n=normalize(A-C); d=max(d,s*dot(p-C,vec2(n.y,-n.x))); }
  float cob=clamp(.5-d,0.,1.);
  if(q.w>0.){ int m=int(q.w); vec2 uv=(p-b.xy)*b.zw; vec4 x;
    if(m==1){ vec2 r=clamp(uv,vec2(0),vec2(1)); x=texture(atlas,(col.xy*2048.+.5+r*(col.zw-1.))/2048.); }
    else x=m==2?texture(t1,uv):m==3?texture(t2,uv):texture(t3,uv);
    pinta(x*cob*q.z); return; }
  if(cob<=0.) discard;
  pinta(vec4(c.rgb,1.)*(c.a*cob*q.z));
}`;
  let prog, bufer, uTam, texAtlas, baldosas;
  function armar() {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); return x; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    bufer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufer); gl.bufferData(gl.ARRAY_BUFFER, datos.byteLength, gl.STREAM_DRAW);
    for (let i = 0; i < 7; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, N * 4, i * 16); gl.vertexAttribDivisor(i, 1); }
    uTam = gl.getUniformLocation(prog, "tam");
    ["atlas", "t1", "t2", "t3", "g0", "g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(prog, n), i));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    texAtlas = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texAtlas); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, LADO, LADO); filtros(gl.LINEAR, gl.CLAMP_TO_EDGE);
    vaciarAtlas(); baldosas = new Map(); grandes = []; copia = null;
  }
  const filtros = (min, borde) => { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, borde], [gl.TEXTURE_WRAP_T, borde]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  // ---------- las imágenes chicas (camisetas, nombres, carteles) van todas juntas en una sola textura ----------
  let lugares, estX, estY, estAlto;
  function vaciarAtlas() { lugares = new WeakMap(); estX = estY = estAlto = 0; }
  const cambios = op.cambios;  // WeakMap: lienzo → número que sube cada vez que Haxball lo vuelve a pintar
  function lugar(img) {
    const v = cambios.get(img)?.n || 0; let l = lugares.get(img);
    if (l && l.v === v) return l;
    if (!l) {
      const w = img.width, h = img.height; if (!w || !h || w > LADO || h > LADO) return null;
      if (estX + w + 2 > LADO) { estX = 0; estY += estAlto + 2; estAlto = 0; }
      if (estY + h + 2 > LADO) { mandar(); vaciarAtlas(); }  // no entra más: se vacía y se vuelve a llenar con lo que se use
      l = { x: estX, y: estY, w, h }; estX += w + 2; estAlto = Math.max(estAlto, h); lugares.set(img, l);
      if (!cambios.has(img)) cambios.set(img, { n: v });
    } else mandar(); // lo que ya estaba en la cola usa el dibujo de antes
    l.v = v; gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, l.x, l.y, gl.RGBA, gl.UNSIGNED_BYTE, img);
    return l;
  }
  function baldosa(img) {  // el pasto y los cementos, que se repiten
    let k = baldosas.get(img); if (k) return k;
    if (baldosas.size >= 3) return 0;
    k = baldosas.size + 2; gl.activeTexture(gl.TEXTURE0 + k - 1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); filtros(gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); baldosas.set(img, k); return k;
  }
  // las grandes (tribunas, carteles) van cada una en su textura. Hay ocho lugares: si no alcanzan, sale la que hace más que no se usa
  let grandes = [], usos = 0, copia = null; const MAXIMO = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  function grande(img) {
    const v = cambios.get(img)?.n || 0; let g = grandes.find((x) => x.img === img); usos++;
    if (g && g.v === v) { g.uso = usos; return g; }
    if (!img.width || !img.height || img.width > MAXIMO || img.height > MAXIMO) return null;
    mandar(); // lo que está en la cola usa lo que había en ese lugar
    if (!g) { if (grandes.length < 8) { g = { k: grandes.length, tex: gl.createTexture() }; grandes.push(g); } else g = grandes.reduce((a, b) => (a.uso < b.uso ? a : b)); g.img = img; if (!cambios.has(img)) cambios.set(img, { n: v }); }
    g.v = v; g.uso = usos; gl.activeTexture(gl.TEXTURE4 + g.k); gl.bindTexture(gl.TEXTURE_2D, g.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); filtros(gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE); return g;
  }
  // un pedazo de lo que ya está dibujado (el festejo del goleador agranda su propio disco)
  function copiar(sx, sy, sw, sh) {
    mandar(); const x = Math.max(0, Math.floor(sx)), y = Math.max(0, Math.floor(lienzo.height - sy - sh)), w = Math.min(lienzo.width - x, Math.ceil(sw)), h = Math.min(lienzo.height - y, Math.ceil(sh)); if (!(w > 0 && h > 0)) return null;
    if (!copia) copia = gl.createTexture(); gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, copia); gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, x, y, w, h, 0); filtros(gl.LINEAR, gl.CLAMP_TO_EDGE);
    return { k: 8, u: (sx - x) / w, v: (lienzo.height - sy - y) / h, du: sw / w, dv: -sh / h };
  }
  // los textos se escriben una vez en un lienzo chico, al tamaño justo de la pantalla, y después son una imagen más
  const letras = new Map(); document.fonts?.addEventListener?.("loadingdone", () => letras.clear()); // si la letra llegó tarde, se escriben de nuevo
  function texto(t, k) {
    const cual = `${ctx.font}|${ctx.fillStyle}|${ctx.textBaseline}|${k}|${t}`; let l = letras.get(cual); if (l) return l;
    prueba.font = ctx.font; const alto = (parseFloat(/([\d.]+)px/.exec(prueba.font)?.[1]) || 10), ancho = prueba.measureText(t).width, c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil((ancho + 6) * k)); c.height = Math.max(1, Math.ceil(alto * 1.7 * k)); const g = c.getContext("2d"); g.scale(k, k); g.font = ctx.font; g.fillStyle = ctx.fillStyle; g.textBaseline = ctx.textBaseline; g.textAlign = "left";
    const base = ctx.textBaseline === "middle" ? alto * 0.85 : ctx.textBaseline === "top" ? alto * 0.2 : alto * 1.25; g.fillText(t, 3, base);
    l = { c, ancho, base, w: c.width / k, h: c.height / k }; if (letras.size > 150) letras.clear(); letras.set(cual, l); return l;
  }
  // ---------- los colores: el mismo texto se traduce una sola vez ----------
  const colores = new Map(), prueba = document.createElement("canvas").getContext("2d");
  function color(s) {
    let c = colores.get(s); if (c) return c;
    let m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(s);
    if (!m) { prueba.fillStyle = "#000"; prueba.fillStyle = s; const x = prueba.fillStyle; m = x[0] === "#" ? [0, parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16), 1] : /(\d+), (\d+), (\d+), ([\d.]+)/.exec(x) || [0, 0, 0, 0, 1]; }
    c = [m[1] / 255, m[2] / 255, m[3] / 255, Math.min(1, m[4] == null ? 1 : +m[4])];
    if (colores.size > 4000) colores.clear(); colores.set(s, c); return c;
  }
  // ---------- la cola del cuadro ----------
  function poner(x0, y0, x1, y1, a, b, c, d, e, f, g, h, col, tipo, ancho, alfa, tex) {
    if (rh) { const l = rx - rw - 1, r = rx + rw + 1, t = ry - rh - 1, b = ry + rh + 1; if (tipo !== 7) { if (x0 < l) x0 = l; if (y0 < t) y0 = t; if (x1 > r) x1 = r; if (y1 > b) y1 = b; } if (x1 <= x0 || y1 <= y0) return; }
    if (x1 < 0 || y1 < 0 || x0 > lienzo.width || y0 > lienzo.height) return; // afuera de la pantalla
    if (cant >= MAX) mandar();
    if (!pedido) { pedido = true; queueMicrotask(final); }
    let i = cant++ * N; const D = datos;
    D[i++] = x0; D[i++] = y0; D[i++] = x1; D[i++] = y1; D[i++] = a; D[i++] = b; D[i++] = c; D[i++] = d; D[i++] = e; D[i++] = f; D[i++] = g; D[i++] = h;
    D[i++] = col[0]; D[i++] = col[1]; D[i++] = col[2]; D[i++] = col[3]; D[i++] = tipo; D[i++] = ancho; D[i++] = alfa; D[i++] = tex; D[i++] = rx; D[i++] = ry; D[i++] = rw; D[i++] = rh; D[i++] = rr; D[i] = ctx.globalCompositeOperation === "lighter" ? 1 : 0;
  }
  function mandar() {
    if (!cant) return;
    if (vivo) {
      gl.viewport(0, 0, lienzo.width, lienzo.height); gl.uniform2f(uTam, lienzo.width, lienzo.height);
      gl.bufferData(gl.ARRAY_BUFFER, datos.byteLength, gl.STREAM_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, datos, 0, cant * N);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cant);
    }
    ctx.ultimos = cant; cant = 0;
  }
  // una marca al final de cada cuadro: mientras la placa no llegó a ella, todavía está dibujando
  let marca = null;
  function final() { pedido = false; mandar(); if (!vivo) return; if (marca) gl.deleteSync(marca); marca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
  function ocupada() { if (!marca || !vivo) return false; if (gl.getSyncParameter(marca, gl.SYNC_STATUS) !== gl.SIGNALED) return true; gl.deleteSync(marca); marca = null; return false; }
  // cuánto tarda la placa en terminar lo que se le manda: si se junta cola, este número sube aunque los FPS sean altos
  let ficha = null, tFicha = 0;
  function demora() {
    if (!vivo) return null; const t = performance.now();
    if (!ficha) { if (t - tFicha > 60) { ficha = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); tFicha = t; } return null; }
    if (gl.getSyncParameter(ficha, gl.SYNC_STATUS) !== gl.SIGNALED) return null;
    gl.deleteSync(ficha); ficha = null; return t - tFicha;
  }
  // ---------- lo que Haxball ve: un Canvas 2D ----------
  let A = 1, B = 0, C = 0, D = 1, E = 0, F = 0, esc = 1; // la transformación de ahora
  let rx = 0, ry = 0, rw = 0, rh = 0, rr = 0, hueco = null; // el recorte: un rectángulo de puntas redondas (o un círculo)
  const pila = []; let alto = 0;
  // el camino: [qué, 6 números]
  const K = { linea: 1, arco: 2, caja: 3, tri: 4 }, TOPE = 4096, cam = new Float64Array(7 * TOPE); let nc = 0, cx = 0, cy = 0, redondo = 0, rx0 = 0, ry0 = 0, rx1 = 0, ry1 = 0, radio = 0;
  const X = (x, y) => A * x + C * y + E, Y = (x, y) => B * x + D * y + F;
  function paso(q, a, b, c, d, e, f) { if (nc >= TOPE) return; let i = nc++ * 7; cam[i++] = q; cam[i++] = a; cam[i++] = b; cam[i++] = c; cam[i++] = d; cam[i++] = e; cam[i] = f; }
  const BLANCO = [1, 1, 1, 1], DOSPI = Math.PI * 2, colTex = [0, 0, 0, 0];
  // relleno con imagen: devuelve el número de textura y deja en T* cómo se pasa de la pantalla a la imagen
  let Tx = 0, Ty = 0, Tu = 0, Tv = 0, Tc = BLANCO;
  function relleno(f) {
    if (typeof f === "string") { Tc = color(f); return 0; }
    const foto = f && !f.img && op.cambiar ? op.cambiar(f) : null, p = foto ? { img: foto } : f && (f.img ? f : op.patrones.get(f)); if (!p) { Tc = BLANCO; return -1; }
    Tx = E; Ty = F; Tu = 1 / (A * p.img.width); Tv = 1 / (D * p.img.height);
    if (p.repite) { const k = baldosa(p.img); return k || -1; }
    const l = lugar(p.img); if (!l) return -1;
    colTex[0] = l.x / LADO; colTex[1] = l.y / LADO; colTex[2] = l.w; colTex[3] = l.h; Tc = colTex; return 1;
  }
  const ctx = {
    canvas: lienzo, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, globalAlpha: 1, imageSmoothingEnabled: true, mozImageSmoothingEnabled: true, raya: null, ultimos: 0, esGL: true, font: "10px sans-serif", textAlign: "start", textBaseline: "alphabetic", lineCap: "butt", lineJoin: "miter", globalCompositeOperation: "source-over", imageSmoothingQuality: "low",
    save() { const s = pila[alto] || (pila[alto] = {}); alto++; s.A = A; s.B = B; s.C = C; s.D = D; s.E = E; s.F = F; s.e = esc; s.fs = ctx.fillStyle; s.ss = ctx.strokeStyle; s.lw = ctx.lineWidth; s.ga = ctx.globalAlpha; s.r = ctx.raya; s.f = ctx.font; s.ta = ctx.textAlign; s.tb = ctx.textBaseline; s.lc = ctx.lineCap; s.gc = ctx.globalCompositeOperation; s.rx = rx; s.ry = ry; s.rw = rw; s.rh = rh; s.rr = rr; s.h = hueco; },
    restore() { if (!alto) return; const s = pila[--alto]; A = s.A; B = s.B; C = s.C; D = s.D; E = s.E; F = s.F; esc = s.e; ctx.fillStyle = s.fs; ctx.strokeStyle = s.ss; ctx.lineWidth = s.lw; ctx.globalAlpha = s.ga; ctx.raya = s.r; ctx.font = s.f; ctx.textAlign = s.ta; ctx.textBaseline = s.tb; ctx.lineCap = s.lc; ctx.globalCompositeOperation = s.gc; rx = s.rx; ry = s.ry; rw = s.rw; rh = s.rh; rr = s.rr; hueco = s.h; },
    resetTransform() { A = D = esc = 1; B = C = E = F = 0; },
    translate(x, y) { E += A * x + C * y; F += B * x + D * y; },
    scale(x, y) { A *= x; B *= x; C *= y; D *= y; esc = Math.sqrt(Math.abs(A * D - B * C)); },
    rotate(t) { const c = Math.cos(t), s = Math.sin(t), a = A, b = B; A = a * c + C * s; B = b * c + D * s; C = C * c - a * s; D = D * c - b * s; },
    setLineDash(l) { ctx.raya = l && l.length ? l : null; },
    createPattern: (img, rep) => ({ img, repite: rep !== "no-repeat" }),
    beginPath() { nc = 0; redondo = 0; },
    moveTo(x, y) { cx = X(x, y); cy = Y(x, y); },
    lineTo(x, y) { const u = X(x, y), v = Y(x, y); if (!redondo) paso(K.linea, cx, cy, u, v, 0, 0); cx = u; cy = v; },
    arc(x, y, r, a0, a1, alReves) {
      let v = a1 - a0; if (alReves) { a0 = a1; v = -v; }
      v = Math.abs(a1 - a0) >= DOSPI - 1e-9 ? DOSPI : ((v % DOSPI) + DOSPI) % DOSPI;
      // girado o espejado, los ángulos también cambian
      if (v < DOSPI && (B || C || A < 0 || D < 0)) { const t = A * D - B * C < 0 ? a0 + v : a0, c = Math.cos(t), s = Math.sin(t); a0 = Math.atan2(B * c + D * s, A * c + C * s); }
      paso(K.arco, X(x, y), Y(x, y), r * esc, a0, v, 0);
    },
    // Haxball sólo usa arcTo para hacer el rectángulo de puntas redondas: se juntan sus cuatro esquinas
    arcTo(x1, y1, x2, y2, r) { const u = X(x1, y1), v = Y(x1, y1); if (!redondo) { rx0 = rx1 = u; ry0 = ry1 = v; } redondo++; rx0 = Math.min(rx0, u); rx1 = Math.max(rx1, u); ry0 = Math.min(ry0, v); ry1 = Math.max(ry1, v); radio = r * esc; },
    rect(x, y, w, h) { const a = X(x, y), b = Y(x, y), c = X(x + w, y + h), d = Y(x + w, y + h); paso(K.caja, (a + c) / 2, (b + d) / 2, Math.abs(c - a) / 2, Math.abs(d - b) / 2, 0, 0); },
    roundRect(x, y, w, h, r) { ctx.rect(x, y, w, h); cam[(nc - 1) * 7 + 5] = Math.min((Array.isArray(r) ? r[0] : r) * esc, cam[(nc - 1) * 7 + 3], cam[(nc - 1) * 7 + 4]); },
    ellipse(x, y, r1, r2, giro, a0, a1, v) { ctx.arc(x, y, (r1 + r2) / 2, a0, a1, v); },
    // recorta con lo último del camino. Un recorte adentro de otro se queda con la parte que comparten (si son rectángulos)
    clip(como) {
      if (!nc) return; const i = (nc - 1) * 7, q = cam[i];
      if (como === "evenodd" && nc === 2) { hueco = [cam[i + 1] - cam[i + 3], cam[i + 2] - cam[i + 4], cam[i + 1] + cam[i + 3], cam[i + 2] + cam[i + 4]]; return; }
      let x = cam[i + 1], y = cam[i + 2], w = cam[i + 3], h, r; if (q === K.arco) { h = r = w; } else if (q === K.caja) { h = cam[i + 4]; r = cam[i + 5]; } else return;
      if (rh && !rr && !r) { const x0 = Math.max(x - w, rx - rw), x1 = Math.min(x + w, rx + rw), y0 = Math.max(y - h, ry - rh), y1 = Math.min(y + h, ry + rh); x = (x0 + x1) / 2; y = (y0 + y1) / 2; w = Math.max(0.01, (x1 - x0) / 2); h = Math.max(0.01, (y1 - y0) / 2); }
      rx = x; ry = y; rw = w; rh = h; rr = r;
    },
    strokeRect(x, y, w, h) { nc = 0; ctx.rect(x, y, w, h); ctx.stroke(); nc = 0; },
    measureText(t) { prueba.font = ctx.font; return prueba.measureText(t); },
    fillText(t, x, y) {
      t = String(t); if (!t || typeof ctx.fillStyle !== "string") return; const l = texto(t, Math.max(0.25, Math.round(esc * 8) / 8)), al = ctx.textAlign;
      const dx = al === "center" ? l.ancho / 2 : al === "right" || al === "end" ? l.ancho : 0; ctx.drawImage(l.c, x - dx - 3, y - l.base, l.w, l.h);
    },
    createRadialGradient: (...a) => prueba.createRadialGradient(...a), createLinearGradient: (...a) => prueba.createLinearGradient(...a),
    getContextAttributes: () => gl.getContextAttributes(),
    closePath() {
      if (redondo) { paso(K.caja, (rx0 + rx1) / 2, (ry0 + ry1) / 2, (rx1 - rx0) / 2, (ry1 - ry0) / 2, Math.min(radio, (rx1 - rx0) / 2, (ry1 - ry0) / 2), 0); redondo = 0; }
      else if (nc === 2 && cam[0] === K.linea && cam[7] === K.linea) { const c = cam[10], d = cam[11]; nc = 1; cam[0] = K.tri; cam[5] = c; cam[6] = d; }
    },
    fill() {
      if (!nc) return; const t = relleno(ctx.fillStyle), al = ctx.globalAlpha; if (t < 0) return;
      for (let i = 0; i < nc * 7; i += 7) {
        const q = cam[i], a = cam[i + 1], b = cam[i + 2], c = cam[i + 3], d = cam[i + 4], e = cam[i + 5], f = cam[i + 6];
        if (q === K.arco) poner(a - c - 1, b - c - 1, a + c + 1, b + c + 1, a, b, c, 0, Tx, Ty, Tu, Tv, Tc, 2, 0, al, t);
        else if (q === K.caja) poner(a - c - 1, b - d - 1, a + c + 1, b + d + 1, a, b, c, d, Tx, Ty, Tu, Tv, Tc, 0, e, al, t);
        else if (q === K.tri && !t) poner(Math.min(a, c, e) - 1, Math.min(b, d, f) - 1, Math.max(a, c, e) + 1, Math.max(b, d, f) + 1, a, b, c, d, e, f, 0, 0, Tc, 6, 0, al, 0);
      }
    },
    stroke() {
      if (!nc || typeof ctx.strokeStyle !== "string") return;
      const col = color(ctx.strokeStyle), w = ctx.lineWidth * esc, al = ctx.globalAlpha, m = w / 2 + 1;
      for (let i = 0; i < nc * 7; i += 7) {
        const q = cam[i], a = cam[i + 1], b = cam[i + 2], c = cam[i + 3], d = cam[i + 4], e = cam[i + 5];
        if (q === K.linea) {
          if (!ctx.raya) { poner(Math.min(a, c) - m, Math.min(b, d) - m, Math.max(a, c) + m, Math.max(b, d) + m, a, b, c, d, 0, 0, 0, 0, col, ctx.lineCap === "round" ? 9 : 4, w, al, 0); continue; }
          const L = Math.hypot(c - a, d - b), ux = (c - a) / L, uy = (d - b) / L, si = ctx.raya[0] * esc, no = (ctx.raya[1] ?? ctx.raya[0]) * esc; if (!(si + no > 0.5)) continue;
          for (let s = 0; s < L; s += si + no) { const h = Math.min(L, s + si), x0 = a + ux * s, y0 = b + uy * s, x1 = a + ux * h, y1 = b + uy * h;
            poner(Math.min(x0, x1) - m, Math.min(y0, y1) - m, Math.max(x0, x1) + m, Math.max(y0, y1) + m, x0, y0, x1, y1, 0, 0, 0, 0, col, 4, w, al, 0); }
        } else if (q === K.arco) {
          if (e >= DOSPI - 1e-6) { poner(a - c - m, b - c - m, a + c + m, b + c + m, a, b, c, 0, 0, 0, 0, 0, col, 3, w, al, 0); continue; }
          const med = d + e / 2, mit = e / 2, r = c + m;
          // la caja más chica que lo contiene: las curvas de los mapas suelen ser enormes y casi rectas
          let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const ver = (t) => { const x = a + c * Math.cos(t), y = b + c * Math.sin(t); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
          ver(d); ver(d + e); for (let k = Math.ceil(d / (Math.PI / 2)); k * Math.PI / 2 < d + e; k++) ver(k * Math.PI / 2);
          poner(x0 - m, y0 - m, x1 + m, y1 + m, a, b, c, 0, Math.cos(med), Math.sin(med), Math.cos(mit), Math.sin(mit), col, 5, w, al, 0);
        } else if (q === K.caja) poner(a - c - m, b - d - m, a + c + m, b + d + m, a, b, c, d, e, 0, 0, 0, col, 1, w, al, 0);
      }
    },
    fillRect(x, y, w, h) {
      if (hueco) { // todo menos el medio: cuatro franjas
        const [hx0, hy0, hx1, hy1] = hueco, g = hueco, a = Math.min(X(x, y), X(x + w, y + h)), b = Math.min(Y(x, y), Y(x + w, y + h)), c = Math.max(X(x, y), X(x + w, y + h)), d = Math.max(Y(x, y), Y(x + w, y + h)), M = [A, B, C, D, E, F]; hueco = null; A = D = 1; B = C = E = F = 0;
        if (hy0 > b) ctx.fillRect(a, b, c - a, hy0 - b); if (hy1 < d) ctx.fillRect(a, hy1, c - a, d - hy1); const t = Math.max(b, hy0), u = Math.min(d, hy1); if (u > t) { if (hx0 > a) ctx.fillRect(a, t, hx0 - a, u - t); if (hx1 < c) ctx.fillRect(hx1, t, c - hx1, u - t); }
        [A, B, C, D, E, F] = M; hueco = g; return;
      }
      if (typeof ctx.fillStyle !== "string") return; const a = X(x, y), b = Y(x, y), c = X(x + w, y + h), d = Y(x + w, y + h);
      poner(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), (a + c) / 2, (b + d) / 2, Math.abs(c - a) / 2 + 1, Math.abs(d - b) / 2 + 1, 0, 0, 0, 0, color(ctx.fillStyle), 0, 0, ctx.globalAlpha, 0);
    },
    clearRect() {},
    drawImage(img, ...r) {
      let sx = 0, sy = 0, sw = img.width, sh = img.height, x, y, w = sw, h = sh;
      if (r.length === 2) [x, y] = r; else if (r.length === 4) [x, y, w, h] = r; else [sx, sy, sw, sh, x, y, w, h] = r;
      if (!(w && h) || ctx.globalAlpha <= 0) return;
      const x0 = X(x, y), y0 = Y(x, y), x1 = X(x + w, y + h), y1 = Y(x + w, y + h), chica = img !== lienzo && img.width <= 200 && img.height <= 200 || (img !== lienzo && img.height <= 100 && img.width <= 800);
      if (chica && !B && !C && x1 > x0 && y1 > y0) {
        const l = lugar(img); if (!l) return; let a = x0, b = y0, c = x1, d = y1;
        if (rh) { a = Math.max(a, rx - rw - 1); b = Math.max(b, ry - rh - 1); c = Math.min(c, rx + rw + 1); d = Math.min(d, ry + rh + 1); }
        return poner(a, b, c, d, x0, y0, 0, 0, (l.x + sx) / LADO, (l.y + sy) / LADO, sw / (x1 - x0) / LADO, sh / (y1 - y0) / LADO, BLANCO, 7, 0, ctx.globalAlpha, 0);
      }
      // girada, espejada o grande: de cada punto de la pantalla se vuelve al punto de la imagen
      const a = A * w, b = B * w, c = C * h, d = D * h, det = a * d - b * c; if (!det) return;
      let u, v, du, dv, tex;
      if (img === lienzo) { const g = copiar(sx, sy, sw, sh); if (!g) return; ({ u, v, du, dv } = g); tex = 5 + g.k; }
      else if (chica) { const l = lugar(img); if (!l) return; u = (l.x + sx + 0.5) / LADO; v = (l.y + sy + 0.5) / LADO; du = (sw - 1) / LADO; dv = (sh - 1) / LADO; tex = 1; }
      else { const xs = [x0, x0 + a, x0 + c, x1], ys = [y0, y0 + b, y0 + d, y1]; if (Math.max(...xs) < 0 || Math.min(...xs) > lienzo.width || Math.max(...ys) < 0 || Math.min(...ys) > lienzo.height) return;
        const g = grande(img); if (!g) return; u = sx / img.width; v = sy / img.height; du = sw / img.width; dv = sh / img.height; tex = 5 + g.k; }
      colTex[0] = u; colTex[1] = v; colTex[2] = du; colTex[3] = dv;
      const ia = d / det, ib = -b / det, ic = -c / det, id = a / det;
      poner(Math.min(x0, x0 + a, x0 + c, x1), Math.min(y0, y0 + b, y0 + d, y1), Math.max(x0, x0 + a, x0 + c, x1), Math.max(y0, y0 + b, y0 + d, y1), ia, ib, ic, id, -(ia * x0 + ic * y0), -(ib * x0 + id * y0), 0, 0, colTex, 8, 0, ctx.globalAlpha, tex);
    },
    getTransform: () => new DOMMatrix([A, B, C, D, E, F]),
    terminar: mandar, ocupada, demora, gl,
  };
  lienzo.addEventListener("webglcontextlost", (e) => { e.preventDefault(); vivo = false; });
  lienzo.addEventListener("webglcontextrestored", () => { try { armar(); vivo = true; } catch { /* sigue sin placa */ } });
  try { armar(); } catch (e) { console.warn("Cero: la placa no pudo con el dibujo nuevo", e); return null; }
  return ctx;
}
if (typeof module !== "undefined") module.exports = { lienzoGL };
