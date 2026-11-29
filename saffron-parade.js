/* =====================================================================
   GOLABII — saffron parade
   Hover the Join Waitlist glass (or tap it on a phone) and a parade bursts
   out of it: saffron crocus heads with their crimson threads, roses,
   petals, loose saffron threads and gold leaf, all lit by the glass.
   One WebGL2 canvas over the page, built quietly after the page has
   loaded; it only draws while something is in the air, then sleeps.
   No parade under prefers-reduced-motion or without WebGL2.

   <a class="gp gp--cta" href="waitlist.html" data-saffron-parade="assets/saffron-parade/flora.webp">…</a>
   ===================================================================== */
(() => {
'use strict';
const btn = document.querySelector('[data-saffron-parade]');
if (!btn || !window.WebGL2RenderingContext) return;
const reduceQ = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)').matches;
const ATLAS_URL = btn.getAttribute('data-saffron-parade') || 'assets/saffron-parade/flora.webp';
const DEMO = btn.hasAttribute('data-parade-demo');      // the design page: clicks burst instead of navigating
// atlas cells [x, y, w, h]: rose and crocus heads at 7 tilts x 2 turns, petals, threads, gold leaf
const FLORA = {"w":1536,"h":1100,"rose":[[0,0,192,192],[194,0,192,192],[388,0,192,192],[582,0,192,192],[776,0,192,192],[970,0,192,192],[1164,0,192,192],[0,194,192,192],[194,194,192,192],[388,194,192,192],[582,194,192,192],[776,194,192,192],[970,194,192,192],[1164,194,192,192]],"crocus":[[0,388,192,192],[194,388,192,192],[388,388,192,192],[582,388,192,192],[776,388,192,192],[970,388,192,192],[1164,388,192,192],[0,582,192,192],[194,582,192,192],[388,582,192,192],[582,582,192,192],[776,582,192,192],[970,582,192,192],[1164,582,192,192]],"rpetal":[[1358,582,142,172],[1206,776,172,150],[0,776,100,172],[102,776,154,172],[858,776,172,168],[1032,776,172,152],[258,776,172,172],[105,950,172,148]],"cpetal":[[432,776,144,172],[578,776,135,172],[715,776,141,172]],"thread":[[1380,776,74,150],[1456,776,44,150],[0,950,52,150],[54,950,49,150]],"flake":[[279,950,96,96],[377,950,96,96],[475,950,96,96],[573,950,96,96],[671,950,96,96],[769,950,96,96]]};
const DEG = Math.PI / 180, FOV = 30 * DEG, TANH = Math.tan(FOV / 2);

let gl = null, cv = null, prog = null, U = null, vao = null, instBuf = null, atlasTex = null, gidxLen = 0;
let ready = false, booting = null, running = false, raf = 0;
let VW = 1, VH = 1, ASP = 1, camD = 10, DPR = 1, sizeK = 1, velK = 1, qual = 1;

/* =====================================================================
   SHADERS
   ===================================================================== */
const VS = `#version 300 es
layout(location=0) in vec2 aG;
layout(location=1) in vec3 iPos; layout(location=2) in vec4 iQ; layout(location=3) in vec2 iSize;
layout(location=4) in vec4 iUV; layout(location=5) in vec4 iUV2; layout(location=6) in vec4 iA; layout(location=7) in vec4 iB;
uniform mat4 uPV; uniform vec3 uGlowPos;
out vec2 vUv; out vec2 vUv2; out vec3 vN; out vec3 vW; out vec2 vG; out vec2 vGlow2;
flat out int vType; flat out int vPal;
out float vBlend; out float vAlpha; out float vBias; out float vBright;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  int type = int(iA.x + 0.5);
  vType = type; vPal = int(iA.y + 0.5); vBlend = iA.z; vAlpha = iA.w; vBias = iB.y; vBright = iB.w;
  vec2 g = aG; vG = g;
  vec3 world, n;
  if (type == 2 || type == 3) {               // flower heads: pre-rendered from many angles, rolled
    float c = cos(iB.x), s = sin(iB.x);
    world = iPos + vec3(vec2(c * g.x - s * g.y, s * g.x + c * g.y) * iSize.x, 0.0);
    n = vec3(0.0, 0.0, 1.0);
    vec2 d = uGlowPos.xy - iPos.xy;
    vGlow2 = normalize(vec2(c * d.x + s * d.y, -s * d.x + c * d.y) + 1e-4);
  } else {                                    // petals, threads, gold leaf: real cupped cards in 3D
    float b = iB.z;
    vec3 lp = vec3(g.x * iSize.x, g.y * iSize.y, b * iSize.x * (4.0 * g.x * g.x - 0.33) + 0.14 * b * iSize.y * (4.0 * g.y * g.y - 0.33));
    vec3 ln = normalize(vec3(-b * 8.0 * g.x, -0.14 * b * 8.0 * g.y, 1.0));
    world = iPos + qrot(iQ, lp);
    n = qrot(iQ, ln);
    vGlow2 = vec2(0.0);
  }
  vW = world; vN = n;
  vec2 t = vec2(g.x + 0.5, 0.5 - g.y);
  vUv = mix(iUV.xy, iUV.zw, t); vUv2 = mix(iUV2.xy, iUV2.zw, t);
  gl_Position = uPV * vec4(world, 1.0);
}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform vec3 uCam, uKeyDir, uKeyCol, uAmb, uGlowPos, uGlowCol, uFog;
uniform vec3 uPal[15];
uniform vec4 uBtn;                            // the glass on screen: centre (device px), half length, radius
in vec2 vUv; in vec2 vUv2; in vec3 vN; in vec3 vW; in vec2 vG; in vec2 vGlow2;
flat in int vType; flat in int vPal;
in float vBlend; in float vAlpha; in float vBias; in float vBright;
out vec4 o;
vec3 tri(float l, int p){
  l = pow(clamp(l, 0.0, 1.0), 1.3);
  vec3 d = uPal[p * 3], m = uPal[p * 3 + 1], h = uPal[p * 3 + 2];
  return l < 0.5 ? mix(d, m, l * 2.0) : mix(m, h, l * 2.0 - 1.0);
}
void main(){
  if (vW.z < -0.03) {                         // behind the glass: hidden by it
    vec2 q = abs(gl_FragCoord.xy - uBtn.xy) - vec2(uBtn.z - uBtn.w, 0.0);
    if (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uBtn.w < 0.0) discard;
  }
  bool head = vType == 2 || vType == 3;
  vec4 t = texture(uAtlas, vUv, vBias);
  if (head) t = mix(t, texture(uAtlas, vUv2, vBias), vBlend);
  float a = t.a * vAlpha;
  if (a < 0.003) discard;
  vec3 tc = t.rgb / max(t.a, 1e-4);
  vec3 V = normalize(uCam - vW);
  vec3 Lg = uGlowPos - vW; float dg2 = dot(Lg, Lg); Lg *= inversesqrt(max(dg2, 1e-4));
  float att = 1.0 / (1.0 + dg2 * 0.11);
  vec3 col;
  if (head) {
    vec3 alb = vType == 2 ? tri(tc.r, vPal) : pow(tc, vec3(2.2)) * vec3(0.84, 0.76, 0.92);
    float side = clamp(dot(vG * 2.0, vGlow2) * 0.5 + 0.5, 0.0, 1.0);
    col = alb * (uAmb * 2.0 + uKeyCol * 1.15 + uGlowCol * att * (0.2 + 0.9 * side * side)) * vBright;
    col += alb * uGlowCol * att * smoothstep(0.5, 1.0, length(vG * 2.0)) * side * 0.7;
  } else {
    vec3 N = normalize(vN);
    if (dot(N, V) < 0.0) N = -N;
    vec3 alb;
    if (vType == 0) { alb = tri(tc.r, vPal); if (!gl_FrontFacing) alb = alb * 1.3 + vec3(0.010, 0.002, 0.004); }
    else if (vType == 5) alb = vec3(0.98, 0.62, 0.20);
    else { alb = pow(tc, vec3(2.2)); if (vType == 1) alb *= gl_FrontFacing ? vec3(0.8, 0.72, 0.9) : vec3(0.95, 0.86, 1.05); }
    float ndl = dot(N, uKeyDir), ndg = dot(N, Lg);
    float tr = vType == 5 ? 0.0 : (vType == 4 ? 0.3 : 0.45);
    vec3 dif = uKeyCol * (max(ndl, 0.0) + tr * 0.55 * max(-ndl, 0.0)) + uGlowCol * att * (max(ndg, 0.0) + tr * max(-ndg, 0.0));
    if (vType == 5) {                         // crinkled gold leaf: facets catch the light
      float ang = tc.r * 6.2831 + vG.x * 2.0;
      vec3 T = normalize(cross(N, vec3(0.3, 1.0, 0.1))), B = cross(N, T);
      vec3 Nf = normalize(N + 0.6 * (T * cos(ang) + B * sin(ang)));
      float s1 = pow(max(dot(Nf, normalize(uKeyDir + V)), 0.0), 70.0);
      float s2 = pow(max(dot(Nf, normalize(Lg + V)), 0.0), 48.0);
      col = alb * (uAmb * 1.5 + 0.3 * dif) + alb * uKeyCol * s1 * 7.0 + alb * uGlowCol * att * s2 * 5.0 + vec3(1.0, 0.93, 0.8) * s1 * 2.2;
    } else {
      col = alb * (uAmb + dif) * vBright;
      col += uKeyCol * pow(max(dot(N, normalize(uKeyDir + V)), 0.0), 28.0) * 0.07;
    }
  }
  col = mix(col, uFog, smoothstep(-1.5, -10.0, vW.z) * 0.6);
  col = col / (1.0 + col * 0.16);
  o = vec4(pow(max(col, vec3(0.0)), vec3(1.0 / 2.2)) * a, a);
}`;

/* =====================================================================
   SET-UP (first use)
   ===================================================================== */
const MAXP = coarse ? 650 : 1200, STRIDE = 25;
const IB = new Float32Array(MAXP * STRIDE);
const lin = h => [1, 3, 5].map(i => (parseInt(h.substr(i, 2), 16) / 255) ** 2.2);
// rose tones, dark → mid → light: crimson, wine, ruby, ember, saffron gold
const PAL = new Float32Array([
  '#120104', '#6e0817', '#b82c40', '#0c0103', '#48061a', '#8e2340', '#160106', '#880d22', '#cf4055',
  '#1a0402', '#93290b', '#e98a45', '#241003', '#a8650f', '#f2c674'].flatMap(lin));
const FOG = lin('#060103');
const KEY = (() => { const v = [-0.5, 0.74, 0.56], l = Math.hypot(...v); return v.map(a => a / l); })();

function build(img) {
  cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:150;pointer-events:none;display:none';
  document.body.appendChild(cv);
  gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no WebGL2');
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  prog = p; U = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const info = gl.getActiveUniform(p, i); U[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
  // a small grid per card so petals can cup
  const GN = coarse ? 5 : 8, grid = [], gidx = [];
  for (let j = 0; j <= GN; j++) for (let i = 0; i <= GN; i++) grid.push(i / GN - 0.5, j / GN - 0.5);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const a = j * (GN + 1) + i; gidx.push(a, a + 1, a + GN + 2, a, a + GN + 2, a + GN + 1); }
  gidxLen = gidx.length;
  vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const gb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  instBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferData(gl.ARRAY_BUFFER, IB.byteLength, gl.DYNAMIC_DRAW);
  [[1, 3, 0], [2, 4, 3], [3, 2, 7], [4, 4, 9], [5, 4, 13], [6, 4, 17], [7, 4, 21]].forEach(([loc, size, off]) => {
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, off * 4); gl.vertexAttribDivisor(loc, 1);
  });
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(gidx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  atlasTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; sleep(); });
  ready = true;
}
function boot() {
  if (booting) return booting;
  booting = new Promise(resolve => {
    const img = new Image(); img.decoding = 'async';
    img.onload = () => { try { build(img); } catch (e) { console.warn('Saffron parade is off:', e); ready = false; } resolve(ready); };
    img.onerror = () => resolve(false);
    img.src = ATLAS_URL;
  });
  return booting;
}

/* =====================================================================
   THE GLASS ON SCREEN
   ===================================================================== */
const cap = { cx: 0, cy: 0, L: 1.6, H: 0.5, bx: 0, by: 0, bw: 1, bh: 1 };
let aimC = 1, aimS = 0;
function measure() {
  VW = innerWidth; VH = innerHeight; ASP = VW / VH;
  camD = (VH / 100 / 2) / TANH;
  const m = Math.min(VW, VH);
  sizeK = Math.min(1.18, Math.max(0.74, m / 820)); velK = Math.min(1.25, Math.max(0.62, m / 820));
  const r = btn.getBoundingClientRect();
  cap.cx = (r.left + r.width / 2 - VW / 2) / 100; cap.cy = -(r.top + r.height / 2 - VH / 2) / 100;
  cap.L = Math.max(0.4, r.width / 100); cap.H = Math.max(0.2, r.height / 100);
  cap.bx = r.left + r.width / 2; cap.by = r.top + r.height / 2; cap.bw = r.width / 2; cap.bh = r.height / 2;
  // near an edge (the top bar), bursts turn to face the middle of the page instead of flying off-screen
  const hh = camD * TANH, far = Math.hypot(cap.cx / (hh * ASP), cap.cy / hh);
  const rot = far < 0.45 ? 0 : Math.atan2(-cap.cy, -cap.cx) - Math.PI / 2;
  aimC = Math.cos(rot); aimS = Math.sin(rot);
}
function sizeCanvas() {
  DPR = Math.min(window.devicePixelRatio || 1, coarse ? 1.6 : 2) * (qual < 0.7 ? 0.85 : 1);
  const w = Math.round(VW * DPR), h = Math.round(VH * DPR);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}

/* =====================================================================
   PARTICLES  (0 rose petal, 1 crocus petal, 2 rose head, 3 crocus head, 4 saffron thread, 5 gold leaf)
   ===================================================================== */
const TY = [
  { sz: [0.30, 0.52], g: 4.4, k: 3.1, sp: [6, 20], sb: [1.4, 4.5], fa: [0.6, 1.3], life: [10, 15], pk: 1.0, tb: 1.0 },
  { sz: [0.34, 0.56], g: 4.2, k: 2.9, sp: [6, 18], sb: [1.4, 4.5], fa: [0.6, 1.2], life: [10, 15], pk: 1.0, tb: 1.0 },
  { sz: [0.58, 0.92], g: 7.6, k: 1.45, sp: [2, 6], sb: [0.6, 1.8], fa: [0, 0], life: [7, 11], pk: 0.55, tb: 0.45 },
  { sz: [0.74, 1.10], g: 7.0, k: 1.55, sp: [2, 6], sb: [0.6, 1.8], fa: [0, 0], life: [7, 11], pk: 0.55, tb: 0.45 },
  { sz: [0.30, 0.46], g: 3.6, k: 3.6, sp: [8, 24], sb: [3, 8], fa: [0.3, 0.7], life: [9, 13], pk: 1.1, tb: 1.1 },
  { sz: [0.12, 0.26], g: 2.0, k: 3.4, sp: [8, 26], sb: [3, 9], fa: [0.9, 1.8], life: [11, 16], pk: 1.15, tb: 1.2 }];
const GROUP = [FLORA.rpetal, FLORA.cpetal, FLORA.rose, FLORA.crocus, FLORA.thread, FLORA.flake];
const AW = FLORA.w, AH = FLORA.h;
const F32 = () => new Float32Array(MAXP);
const px = F32(), py = F32(), pz = F32(), vx = F32(), vy = F32(), vz = F32(), qx = F32(), qy = F32(), qz = F32(), qw = F32(),
  wx = F32(), wy = F32(), wz = F32(), bw = F32(), th = F32(), thv = F32(), thb = F32(), rl = F32(), rlv = F32(), rlb = F32(),
  sz = F32(), age = F32(), life = F32(), gg = F32(), kk = F32(), fa = F32(), ff = F32(), fp = F32(), fx = F32(), fz = F32(), bend = F32(), bri = F32();
const ty = new Uint8Array(MAXP), pal = new Uint8Array(MAXP), phi = new Uint8Array(MAXP), cel = new Uint8Array(MAXP);
const ALL = [px, py, pz, vx, vy, vz, qx, qy, qz, qw, wx, wy, wz, bw, th, thv, thb, rl, rlv, rlb, sz, age, life, gg, kk, fa, ff, fp, fx, fz, bend, bri, ty, pal, phi, cel];
let NP = 0, seed = 1129;
const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const Ur = (a, b) => a + (b - a) * R();
const gauss = () => (R() + R() + R() - 1.5) * 1.4;
const pickW = w => { let r = R(), s = 0; for (let i = 0; i < w.length; i++) { s += w[i]; if (r < s) return i; } return 0; };

function spawn(t, x, y, z, ux, uy, uz) {
  if (NP >= MAXP) return;
  const i = NP++, C = TY[t];
  ty[i] = t; px[i] = x; py[i] = y; pz[i] = z; vx[i] = ux; vy[i] = uy; vz[i] = uz; age[i] = 0;
  life[i] = Ur(C.life[0], C.life[1]); gg[i] = C.g * Ur(0.85, 1.15); kk[i] = C.k * Ur(0.85, 1.15);
  sz[i] = Ur(C.sz[0], C.sz[1]) * sizeK; bri[i] = Ur(0.84, 1.14);
  const g = GROUP[t]; cel[i] = Math.floor(R() * g.length) % g.length;
  if (t === 2 || t === 3) {
    th[i] = R() * Math.PI; const sg = R() < 0.5 ? -1 : 1;
    thb[i] = sg * Ur(0.5, 1.5); thv[i] = sg * Ur(2, 5); rl[i] = R() * 6.283;
    const sr = R() < 0.5 ? -1 : 1; rlb[i] = sr * Ur(0.7, 2.4); rlv[i] = sr * Ur(3, 9);
    phi[i] = R() < 0.5 ? 0 : 1; pal[i] = pickW([0.42, 0.30, 0.28]);
  } else {
    let a = gauss(), b = gauss(), c = gauss(), d = gauss(); const l = Math.hypot(a, b, c, d) || 1;
    qx[i] = a / l; qy[i] = b / l; qz[i] = c / l; qw[i] = d / l;
    const e = gauss(), f = gauss(), h = gauss(), m = Math.hypot(e, f, h) || 1, sp = Ur(C.sp[0], C.sp[1]);
    wx[i] = e / m * sp; wy[i] = f / m * sp; wz[i] = h / m * sp; bw[i] = Ur(C.sb[0], C.sb[1]);
    fa[i] = Ur(C.fa[0], C.fa[1]); ff[i] = Ur(2.0, 4.4); fp[i] = R() * 6.283; const ang = R() * 6.283; fx[i] = Math.cos(ang); fz[i] = Math.sin(ang) * 0.6;
    bend[i] = t === 0 ? Ur(0.08, 0.2) : t === 1 ? Ur(0.1, 0.18) : t === 5 ? Ur(0.02, 0.07) : 0;
    pal[i] = t === 0 ? pickW([0.30, 0.27, 0.23, 0.13, 0.07]) : 0;
  }
}
function launch(t, x, y, z, ux, uy, uz) { spawn(t, x, y, z, ux * aimC - uy * aimS, ux * aimS + uy * aimC, uz); }
function kill(i) { NP--; if (i < NP) for (const a of ALL) a[i] = a[NP]; }

const MIXB = [0.40, 0.15, 0.08, 0.06, 0.18, 0.13];   // bursts
const MIXT = [0.44, 0.17, 0.07, 0.05, 0.15, 0.12];   // thrown handfuls
const MIXR = [0.52, 0.20, 0.03, 0.02, 0.12, 0.11];   // ticker-tape rain
const cf = () => (MAXP / 1500) * qual;
function pop(n) {
  n = Math.round(n * cf());
  for (let j = 0; j < n; j++) {
    const t = pickW(MIXB); const dx = R() * 2 - 1, dy = (R() * 2 - 1) * 0.8 + 0.75, dz = (R() * 2 - 1) * 0.9 + 0.25, l = Math.hypot(dx, dy, dz);
    const sp = (t === 2 || t === 3 ? Ur(5, 11) : Ur(6, 16)) * velK;
    launch(t, cap.cx + (R() - 0.5) * cap.L * 0.8, cap.cy + (R() - 0.5) * cap.H * 0.5, Ur(-0.4, -0.15), dx / l * sp * 1.25, dy / l * sp, dz / l * sp);
  }
}
function cannon(side, n) {
  n = Math.round(n * cf()); const ox = cap.cx + side * (cap.L * 0.5 - cap.H * 0.35);
  for (let j = 0; j < n; j++) {
    const t = pickW(MIXB), ang = (side < 0 ? 122 : 58) * DEG + gauss() * 0.36;
    const sp = (t === 2 || t === 3 ? Ur(7, 15) : Ur(7, 24)) * velK;
    launch(t, ox + (R() - 0.5) * 0.5, cap.cy + (R() - 0.3) * cap.H * 0.5, Ur(-0.3, 0.05), Math.cos(ang) * sp, Math.sin(ang) * sp, sp * Ur(-0.25, 0.55));
  }
}
function handful(n) {
  n = Math.round(n * cf()); const x0 = cap.cx + (R() - 0.5) * cap.L * 0.9, base = (90 - (x0 - cap.cx) / cap.L * 60) * DEG;
  for (let j = 0; j < n; j++) {
    const t = pickW(MIXT), ang = base + gauss() * 0.3, sp = Ur(5.5, 12) * velK * (t === 2 || t === 3 ? 0.85 : 1);
    launch(t, x0 + (R() - 0.5) * 0.4, cap.cy + cap.H * 0.3, Ur(-0.35, 0.05), Math.cos(ang) * sp, Math.sin(ang) * sp, sp * Ur(-0.15, 0.42));
  }
}
function rainOne() {
  const t = pickW(MIXR), z = Ur(-6, 3.5), hh = (camD - z) * TANH, hw = hh * ASP;
  spawn(t, Ur(-1.05, 1.05) * hw, hh + Ur(0.3, 2.2), z, Ur(-0.6, 0.6), -Ur(0.4, 1.8), Ur(-0.3, 0.3));
}

/* ---------- choreography ---------- */
let simT = 0, vortex = 0, flash = 0, hoverAmt = 0, hovering = false;
let nextThrow = 0, nextCannon = 0, cannonSide = 1, rainLeft = 0, rainRate = 0, rainAcc = 0, trickle = 0, burstT = 0;
const timeline = [];
const at = (d, fn) => timeline.push({ t: simT + d, fn });
function flashBtn(ms) { flash = Math.max(flash, 1); btn.classList.add('is-burst'); clearTimeout(burstT); burstT = setTimeout(() => btn.classList.remove('is-burst'), ms); }
function parade() {
  flashBtn(650);
  at(0.03, () => pop(150)); at(0.12, () => cannon(-1, 105)); at(0.22, () => cannon(1, 105));
  at(0.40, () => { rainLeft += 120 * cf(); rainRate = 90; });
  nextThrow = simT + 0.6; nextCannon = simT + 1.6;
}
function encore() {
  flashBtn(800); pop(220);
  at(0.05, () => cannon(-1, 150)); at(0.11, () => cannon(1, 150)); at(0.3, () => { rainLeft += 110 * cf(); rainRate = 150; });
}
function emit(dt) {
  for (let i = timeline.length - 1; i >= 0; i--) if (timeline[i].t <= simT) { const f = timeline[i].fn; timeline.splice(i, 1); f(); }
  if (hovering) {
    if (simT >= nextThrow) { handful(10 + Math.floor(R() * 8)); nextThrow = simT + Ur(0.2, 0.36); }
    if (simT >= nextCannon) { cannon(cannonSide, 34); cannonSide = -cannonSide; nextCannon = simT + Ur(1.3, 1.8); }
    trickle += dt * 5 * cf(); while (trickle > 1) { trickle--; rainOne(); }
  }
  if (rainLeft > 0) { rainAcc += Math.min(rainLeft, rainRate * dt); while (rainAcc >= 1) { rainAcc--; rainLeft--; rainOne(); } }
  vortex += ((hovering ? 1 : 0) - vortex) * (1 - Math.exp(-dt * (hovering ? 2.2 : 0.6)));
  hoverAmt += ((hovering ? 1 : 0) - hoverAmt) * (1 - Math.exp(-dt * 6));
  flash *= Math.exp(-dt * 4.2);
}

/* ---------- pointer wind: sweep through the petals ---------- */
const ptr = { x: 0, y: 0, vx: 0, vy: 0, t: 0, on: false };
addEventListener('pointermove', e => {
  if (!running) return;
  const x = (e.clientX - VW / 2) / 100, y = -(e.clientY - VH / 2) / 100, now = performance.now() / 1000, dt = Math.max(0.008, now - ptr.t);
  if (ptr.on && dt < 0.2) { ptr.vx += ((x - ptr.x) / dt - ptr.vx) * 0.45; ptr.vy += ((y - ptr.y) / dt - ptr.vy) * 0.45; }
  ptr.x = x; ptr.y = y; ptr.t = now; ptr.on = true;
}, { passive: true });

function step(dt) {
  const t = simT, D = camD;
  const pv = Math.min(30, Math.hypot(ptr.vx, ptr.vy)), pact = ptr.on && pv > 0.5, PR = 1.35 * velK;
  ptr.vx *= Math.exp(-dt * 7); ptr.vy *= Math.exp(-dt * 7);
  const cx = cap.cx, cy = cap.cy, vt = vortex, turb = 2.6 * (0.7 + 0.3 * vt);
  for (let i = 0; i < NP; i++) {
    const tp = ty[i], C = TY[tp];
    age[i] += dt;
    const x = px[i], y = py[i], z = pz[i];
    const ux = Math.sin(1.31 * y + 0.71 * t + 1.1 * Math.sin(0.83 * z + 0.4 * t)) + 0.5 * Math.sin(2.13 * z - 0.93 * t + 0.4 * x);
    const uy = Math.sin(1.07 * z + 0.62 * t + 0.9 * Math.sin(0.7 * x)) + 0.5 * Math.sin(1.73 * x + 1.21 * t);
    const uz = Math.sin(0.91 * x - 0.81 * t + 0.8 * Math.sin(0.6 * y)) + 0.5 * Math.sin(2.31 * y + 0.52 * t);
    const tk = turb * C.tb, k = kk[i];
    vx[i] += (ux * tk - k * vx[i]) * dt; vy[i] += (uy * tk - gg[i] - k * vy[i]) * dt; vz[i] += (uz * tk - k * vz[i]) * dt;
    if (pact) {
      const s = D / (D - z), sx = x * s - ptr.x, sy = y * s - ptr.y, d2 = sx * sx + sy * sy;
      if (d2 < PR * PR) {
        const d = Math.sqrt(d2) + 1e-3, f = (1 - d / PR) ** 2, m = f * Math.min(1, dt * 16) * C.pk;
        vx[i] += (ptr.vx * 1.1 - vx[i]) * m + sx / d * pv * 0.5 * m; vy[i] += (ptr.vy * 1.1 - vy[i]) * m + sy / d * pv * 0.5 * m; vz[i] += (R() - 0.4) * pv * m;
        if (tp === 2 || tp === 3) rlv[i] += (R() - 0.5) * pv * m * 3; else { wx[i] += (R() - 0.5) * pv * m * 4; wy[i] += (R() - 0.5) * pv * m * 4; }
      }
    }
    let ex = 0, ey = 0, ez = 0;
    if (vt > 0.01) {                         // the swirl round the glass while it is hovered
      const rx = x - cx, ry = y - cy, r2 = rx * rx + ry * ry, r = Math.sqrt(r2) + 1e-3, f1 = r / (r2 + 2.2) * 3.0;
      ex = -ry / r * f1; ey = rx / r * f1;
      const r2b = ry * ry + z * z, rb = Math.sqrt(r2b) + 1e-3, f2 = rb / (r2b + 2.8) * 1.9 * Math.exp(-rx * rx / 18);
      ey += -z / rb * f2; ez = ry / rb * f2;
      const w = vt * Math.exp(-(r2 + z * z) / 60) * (tp === 2 || tp === 3 ? 0.5 : 1);
      ex *= w; ey *= w; ez *= w;
    }
    let fl = 0;
    if (fa[i] > 0 && tp !== 2 && tp !== 3) { const spd = Math.hypot(vx[i], vy[i], vz[i]); fl = fa[i] * Math.max(0, 1 - spd / 5) * Math.sin(ff[i] * age[i] + fp[i]); }
    px[i] = x + (vx[i] + ex + fx[i] * fl) * dt; py[i] = y + (vy[i] + ey - Math.abs(fl) * 0.15) * dt; pz[i] = z + (vz[i] + ez + fz[i] * fl) * dt;
    if (tp === 2 || tp === 3) {
      let a = th[i] + thv[i] * dt;
      if (a < 0) { a = -a; thv[i] = -thv[i]; thb[i] = -thb[i]; } else if (a > Math.PI) { a = 2 * Math.PI - a; thv[i] = -thv[i]; thb[i] = -thb[i]; }
      th[i] = a; rl[i] += rlv[i] * dt;
      const e = Math.exp(-1.4 * dt); thv[i] = thb[i] + (thv[i] - thb[i]) * e; rlv[i] = rlb[i] + (rlv[i] - rlb[i]) * e;
    } else {
      let w1 = wx[i], w2 = wy[i], w3 = wz[i]; const wm = Math.hypot(w1, w2, w3) + 1e-6, s = (bw[i] + (wm - bw[i]) * Math.exp(-1.6 * dt)) / wm;
      w1 *= s; w2 *= s; w3 *= s; wx[i] = w1; wy[i] = w2; wz[i] = w3;
      const h = 0.5 * dt, a = qx[i], b = qy[i], c = qz[i], d = qw[i];
      const na = a + h * (w1 * d + w2 * c - w3 * b), nb = b + h * (w2 * d + w3 * a - w1 * c), nc = c + h * (w3 * d + w1 * b - w2 * a), nd = d + h * (-w1 * a - w2 * b - w3 * c);
      const l = 1 / Math.hypot(na, nb, nc, nd); qx[i] = na * l; qy[i] = nb * l; qz[i] = nc * l; qw[i] = nd * l;
    }
    const dv = D - pz[i], hh = dv * TANH;
    if (age[i] > life[i] || py[i] < -hh - 1.4 || Math.abs(px[i]) > hh * ASP + 4 || dv < 0.9 || pz[i] < -30) { kill(i); i--; }
  }
}

/* =====================================================================
   DRAW
   ===================================================================== */
const keys = new Float64Array(MAXP);
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const persp = (f, a, n, fa) => { const t = 1 / Math.tan(f / 2), nf = 1 / (n - fa); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0]); };
function fillInstances() {
  for (let i = 0; i < NP; i++) keys[i] = Math.floor((pz[i] + 300) * 1000) * 4096 + i;
  const ks = keys.subarray(0, NP); ks.sort();                     // far to near
  const D = camD, DOFK = 26 * sizeK;
  let o = 0;
  for (let j = 0; j < NP; j++) {
    const i = ks[j] % 4096, t = ty[i], dv = D - pz[i], s = 100 * D / dv;
    const coc = DOFK * Math.abs(pz[i]) / dv * (pz[i] > 0 ? 1 : 0.55);      // depth of field
    const mb = Math.hypot(vx[i], vy[i]) * s * 0.0055;                       // and a touch of motion blur
    const blur = Math.sqrt(coc * coc + mb * mb);
    let alpha = Math.min(1, age[i] / 0.06) * Math.min(1, (life[i] - age[i]) / 0.9) * Math.min(1, (dv - 0.9) / 1.8) / (1 + blur * 0.016);
    if (pz[i] > 0) {                     // keep the label readable: anything right in front of it turns to a ghost
      const ox = Math.abs(px[i] * s / 100 - cap.cx) - cap.L * 0.42, oy = Math.abs(py[i] * s / 100 - cap.cy) - cap.H * 0.36;
      const m = Math.max(ox, oy);
      if (m < 0.25) alpha *= 0.32 + 0.68 * Math.max(0, m / 0.25);
    }
    IB[o++] = px[i]; IB[o++] = py[i]; IB[o++] = pz[i];
    IB[o++] = qx[i]; IB[o++] = qy[i]; IB[o++] = qz[i]; IB[o++] = qw[i];
    let A, B, bl = 0;
    if (t === 2 || t === 3) {
      const set = GROUP[t], f = th[i] / (Math.PI / 6), i0 = Math.min(5, Math.floor(f));
      bl = f - i0; A = set[i0 * 2 + phi[i]]; B = set[(i0 + 1) * 2 + phi[i]];
      IB[o++] = sz[i]; IB[o++] = sz[i];
    } else { A = B = GROUP[t][cel[i]]; IB[o++] = sz[i] * A[2] / A[3]; IB[o++] = sz[i]; }
    IB[o++] = A[0] / AW; IB[o++] = A[1] / AH; IB[o++] = (A[0] + A[2]) / AW; IB[o++] = (A[1] + A[3]) / AH;
    IB[o++] = B[0] / AW; IB[o++] = B[1] / AH; IB[o++] = (B[0] + B[2]) / AW; IB[o++] = (B[1] + B[3]) / AH;
    IB[o++] = t; IB[o++] = pal[i]; IB[o++] = bl; IB[o++] = alpha;
    IB[o++] = rl[i]; IB[o++] = Math.min(3.2, Math.log2(1 + blur * 0.45)); IB[o++] = bend[i]; IB[o++] = bri[i];
  }
}
function render() {
  gl.viewport(0, 0, cv.width, cv.height);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (!NP) return;
  fillInstances();
  const PV = mul(persp(FOV, ASP, 0.4, 80), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -camD, 1]));
  const glowI = 1.5 + 1.4 * hoverAmt + 2.6 * flash, s = cv.width / VW;
  gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, IB, 0, NP * STRIDE);
  gl.uniformMatrix4fv(U.uPV, false, PV); gl.uniform3f(U.uCam, 0, 0, camD);
  gl.uniform3f(U.uKeyDir, ...KEY); gl.uniform3f(U.uKeyCol, 0.50, 0.43, 0.40); gl.uniform3f(U.uAmb, 0.030, 0.008, 0.012);
  gl.uniform3f(U.uGlowPos, cap.cx - cap.L * 0.33, cap.cy + 0.05, 0.35); gl.uniform3f(U.uGlowCol, glowI, 0.52 * glowI, 0.20 * glowI);
  gl.uniform3f(U.uFog, ...FOG); gl.uniform3fv(U.uPal, PAL);
  gl.uniform4f(U.uBtn, cap.bx * s, (VH - cap.by) * s, cap.bw * s, cap.bh * s);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(U.uAtlas, 0);
  gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, gidxLen, gl.UNSIGNED_SHORT, 0, NP);
  gl.bindVertexArray(null);
}

/* ---------- run only while something is in the air ---------- */
let last = 0, ftAvg = 16, slowFor = 0, quietFor = 0;
function frame(now) {
  raf = 0;
  const real = now - last; last = now;
  const dt = Math.min(1 / 30, real / 1000);
  ftAvg += (real - ftAvg) * 0.05;
  if (NP > 200 && ftAvg > 27) { slowFor += real; if (slowFor > 1500 && qual > 0.45) { qual *= 0.8; slowFor = 0; sizeCanvas(); } } else slowFor = 0;
  simT += dt;
  measure(); emit(dt); step(dt); render();
  if (!hovering && !NP && !timeline.length && rainLeft <= 0) { quietFor += dt; if (quietFor > 0.6) { sleep(); return; } } else quietFor = 0;
  if (!document.hidden) raf = requestAnimationFrame(frame);
}
function wake() {
  if (!ready || running) return;
  running = true; quietFor = 0; measure(); sizeCanvas(); cv.style.display = 'block';
  last = performance.now(); raf = requestAnimationFrame(frame);
}
function sleep() {
  running = false; if (raf) cancelAnimationFrame(raf); raf = 0;
  if (cv) { cv.style.display = 'none'; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && running && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } });
addEventListener('resize', () => { if (running) { measure(); sizeCanvas(); } });
addEventListener('pagehide', () => { hovering = false; NP = 0; timeline.length = 0; rainLeft = 0; sleep(); });

/* =====================================================================
   INPUT
   ===================================================================== */
function setHover(on) {
  if (reduceQ.matches) return;
  if (on === hovering) return;
  hovering = on;
  if (on) boot().then(ok => { if (ok && hovering) { measure(); parade(); wake(); } });
}
btn.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') setHover(true); });
btn.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') setHover(false); });
btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) setHover(true); });
btn.addEventListener('blur', () => setHover(false));
let touchT = -1e9, touchOff = 0;
btn.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || reduceQ.matches) return;
  touchT = performance.now();
  const was = hovering;
  setHover(true);
  if (was && ready) encore();
  clearTimeout(touchOff); touchOff = setTimeout(() => setHover(false), 3600);
});
btn.addEventListener('click', e => {
  if (DEMO) { e.preventDefault(); if (!reduceQ.matches) boot().then(ok => { if (ok) { if (!hovering) { hovering = true; measure(); parade(); setTimeout(() => setHover(false), 2400); } else encore(); wake(); } }); return; }
  // on a phone, let the burst show for a moment before the waitlist page opens
  const since = performance.now() - touchT;
  if (since < 1500 && ready && !reduceQ.matches && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    const href = btn.href;
    setTimeout(() => { location.href = href; }, Math.max(0, 900 - since));
  }
});

// build it quietly once the page has settled, so the first hover is instant
const idle = window.requestIdleCallback || (f => setTimeout(f, 1200));
addEventListener('load', () => setTimeout(() => { if (!reduceQ.matches) idle(() => boot(), { timeout: 4000 }); }, 2500));

// for the design page and automated checks
window.GolabiiParade = {
  boot, hover: setHover, encore() { if (ready) { measure(); encore(); wake(); } },
  run(sec) { measure(); const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { simT += 1 / 60; emit(1 / 60); step(1 / 60); } if (ready) { sizeCanvas(); cv.style.display = 'block'; render(); } return NP; },
  freeze() { if (raf) cancelAnimationFrame(raf); raf = 0; running = true; }, count: () => NP, ready: () => ready
};
})();
