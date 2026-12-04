/* =====================================================================
   GOLABII — saffron waterfall (page loader)
   The Join Waitlist parade's flowers falling over the whole screen while the
   page loads behind: roses (crimson, ruby, wine) and purple saffron crocus,
   their petals and crimson threads. A white screen, then a light fall from
   the top, then a dense pour that hides the handoff to the burgundy page.
   The pour thins from the top down and the last flowers drift out over it. Once per visit. A <head> script decides whether
   it runs (adds .gpb-on): not under prefers-reduced-motion, not without
   WebGL2, not twice in one session.
   ===================================================================== */
(() => {
'use strict';
const host = document.getElementById('gpBurst'), root = document.documentElement;
if (!host) return;
if (!root.classList.contains('gpb-on') || document.hidden) { root.classList.remove('gpb-on', 'gpb-lock'); host.remove(); return; }
try { sessionStorage.setItem('gpBurst', '1'); } catch (e) {}
const lifetime = new AbortController();
const coarse = matchMedia('(pointer: coarse)').matches;
const ATLAS_URL = host.getAttribute('data-atlas') || 'assets/saffron-parade/flora.webp';
const FLORA = {"w":1536,"h":1100,"rose":[[0,0,192,192],[194,0,192,192],[388,0,192,192],[582,0,192,192],[776,0,192,192],[970,0,192,192],[1164,0,192,192],[0,194,192,192],[194,194,192,192],[388,194,192,192],[582,194,192,192],[776,194,192,192],[970,194,192,192],[1164,194,192,192]],"crocus":[[0,388,192,192],[194,388,192,192],[388,388,192,192],[582,388,192,192],[776,388,192,192],[970,388,192,192],[1164,388,192,192],[0,582,192,192],[194,582,192,192],[388,582,192,192],[582,582,192,192],[776,582,192,192],[970,582,192,192],[1164,582,192,192]],"rpetal":[[1358,582,142,172],[1206,776,172,150],[0,776,100,172],[102,776,154,172],[858,776,172,168],[1032,776,172,152],[258,776,172,172],[105,950,172,148]],"cpetal":[[432,776,144,172],[578,776,135,172],[715,776,141,172]],"thread":[[1380,776,74,150],[1456,776,44,150],[0,950,52,150],[54,950,49,150]],"flake":[[279,950,96,96],[377,950,96,96],[475,950,96,96],[573,950,96,96],[671,950,96,96],[769,950,96,96]]};
const DEG = Math.PI / 180, FOV = 30 * DEG, TANH = Math.tan(FOV / 2);
let gl = null, cv = null, prog = null, U = null, vao = null, instBuf = null, atlasTex = null, gidxLen = 0;
let ready = false, booting = null, running = false, raf = 0;
let VW = 1, VH = 1, ASP = 1, camD = 10, DPR = 1, sizeK = 1, velK = 1, qual = 1;
const GK = 1;
let fadeP = 1;                       // the last petals fade as they land on the page
const sleep = () => finish();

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
uniform vec3 uPal[18];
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


const MAXP = coarse ? 1900 : 4200, STRIDE = 25;
const IB = new Float32Array(MAXP * STRIDE);
const lin = h => [1, 3, 5].map(i => (parseInt(h.substr(i, 2), 16) / 255) ** 2.2);
// rose tones, dark → mid → light: crimson, wine, ruby, ember, saffron gold
const PAL = new Float32Array([
  '#120104', '#6e0817', '#b82c40', '#0c0103', '#48061a', '#8e2340', '#160106', '#880d22', '#cf4055',
  '#1a0402', '#93290b', '#e98a45', '#241003', '#a8650f', '#f2c674',
  '#2a1602', '#c8900c', '#ffe07a'].flatMap(lin));
const FOG = lin('#060103'), FOG_W = lin('#d98f9c'), fogNow = FOG_W.slice();
const KEY = (() => { const v = [-0.5, 0.74, 0.56], l = Math.hypot(...v); return v.map(a => a / l); })();

function build(img) {
  cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
  host.appendChild(cv);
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
    img.onload = () => {
      if (done || !host.isConnected || host.classList.contains('gpb-skip')) { resolve(false); return; }
      try { build(img); } catch (e) { console.warn('Flower opening skipped:', e); ready = false; }
      resolve(ready);
    };
    img.onerror = () => resolve(false);
    img.src = ATLAS_URL;
  });
  return booting;
}

const cap = { cx: 0, cy: 0, L: 1.2, H: 0.4 };
let aimC = 1, aimS = 0, sceneScale = 1;
function measure() {
  // Keep the original density on very large displays using the same particle budget.
  sceneScale = Math.min(1, Math.sqrt((coarse ? 850000 : 2100000) / (innerWidth * innerHeight)),
    (coarse ? 1000 : 1100) / innerHeight);
  VW = innerWidth * sceneScale; VH = innerHeight * sceneScale; ASP = VW / VH;
  camD = (VH / 100 / 2) / TANH;
  const m = Math.min(VW, VH);
  sizeK = Math.min(1.18, Math.max(0.74, m / 820)); velK = Math.min(1.3, Math.max(0.66, m / 760));
}
function sizeCanvas() {
  DPR = Math.min(window.devicePixelRatio || 1, coarse ? 1.6 : 2,
    Math.sqrt((coarse ? 1300000 : 2300000) / (VW * VH))) * Math.sqrt(qual);
  const w = Math.round(VW * DPR), h = Math.round(VH * DPR);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}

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
  sz = F32(), age = F32(), life = F32(), gg = F32(), kk = F32(), fa = F32(), ff = F32(), fp = F32(), fx = F32(), fz = F32(), bend = F32(), bri = F32(), fin = F32();
const ty = new Uint8Array(MAXP), pal = new Uint8Array(MAXP), phi = new Uint8Array(MAXP), cel = new Uint8Array(MAXP);
const ALL = [px, py, pz, vx, vy, vz, qx, qy, qz, qw, wx, wy, wz, bw, th, thv, thb, rl, rlv, rlb, sz, age, life, gg, kk, fa, ff, fp, fx, fz, bend, bri, fin, ty, pal, phi, cel];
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
// roses and crocus in balance, no yellow or gold: rose petal, crocus petal, rose, crocus, thread, (gold leaf)
const MIXW = [0.29, 0.16, 0.26, 0.15, 0.14, 0];
const ROSE_PAL = [0.38, 0.24, 0.38];                  // crimson, wine, ruby
const cf = () => (MAXP / 1500) * Math.max(0.90, qual);
// one flower falling in from above the top edge; calmer turning than the button's parade
function pourOne(yTop, fadeIn) {
  const t = pickW(MIXW), z = Ur(-7.5, 4.2), hh = (camD - z) * TANH, hw = hh * ASP;
  const j = NP; spawn(t, Ur(-1.06, 1.06) * hw, yTop === undefined ? hh + Ur(0.15, 1.3) : (1 - 2 * yTop) * hh, z, Ur(-0.5, 0.5), 0, Ur(-0.3, 0.3));
  if (j === NP) return;
  const head = t === 2 || t === 3, term = (head ? Ur(8.5, 12) : Ur(6.5, 10.5)) * Math.min(1.3, Math.max(0.8, VH / 860));
  kk[j] = Ur(1.2, 1.9); gg[j] = kk[j] * term; vy[j] = -term * Ur(0.6, 1.0);
  fin[j] = fadeIn || 0.06; if (fadeIn) age[j] = -Ur(0, 0.12);
  sz[j] *= 1.1;
  if (head) { sz[j] *= 1.12; thv[j] *= 0.55; thb[j] *= 0.55; rlv[j] *= 0.5; rlb[j] *= 0.5; }
  else { wx[j] *= 0.5; wy[j] *= 0.5; wz[j] *= 0.5; bw[j] *= 0.6; fa[j] *= 0.6; }
  if (t === 2 || t === 0) pal[j] = pickW(ROSE_PAL);
}

/* ---------- choreography ---------- */
let simT = 0, flash = 0, rate = 0, acc = 0;
const vortex = 0;
function emit(dt) {
  acc += rate * cf() * dt;
  while (acc >= 1) { acc--; pourOne(); }
  flash *= Math.exp(-dt * 2.0);
}

/* ---------- pointer wind ---------- */
const ptr = { x: 0, y: 0, vx: 0, vy: 0, t: 0, on: false };
addEventListener('pointermove', e => {
  if (!running) return;
  const x = (e.clientX * sceneScale - VW / 2) / 100, y = -(e.clientY * sceneScale - VH / 2) / 100, now = performance.now() / 1000, dt = Math.max(0.008, now - ptr.t);
  if (ptr.on && dt < 0.2) { ptr.vx += ((x - ptr.x) / dt - ptr.vx) * 0.45; ptr.vy += ((y - ptr.y) / dt - ptr.vy) * 0.45; }
  ptr.x = x; ptr.y = y; ptr.t = now; ptr.on = true;
}, { passive: true, signal: lifetime.signal });

function step(dt) {
  const t = simT, D = camD, headDrag = Math.exp(-1.4 * dt), petalDrag = Math.exp(-1.6 * dt);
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
    vx[i] += (ux * tk - k * vx[i]) * dt; vy[i] += (uy * tk - gg[i] * GK - k * vy[i]) * dt; vz[i] += (uz * tk - k * vz[i]) * dt;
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
      thv[i] = thb[i] + (thv[i] - thb[i]) * headDrag; rlv[i] = rlb[i] + (rlv[i] - rlb[i]) * headDrag;
    } else {
      let w1 = wx[i], w2 = wy[i], w3 = wz[i]; const wm = Math.hypot(w1, w2, w3) + 1e-6, s = (bw[i] + (wm - bw[i]) * petalDrag) / wm;
      w1 *= s; w2 *= s; w3 *= s; wx[i] = w1; wy[i] = w2; wz[i] = w3;
      const h = 0.5 * dt, a = qx[i], b = qy[i], c = qz[i], d = qw[i];
      const na = a + h * (w1 * d + w2 * c - w3 * b), nb = b + h * (w2 * d + w3 * a - w1 * c), nc = c + h * (w3 * d + w1 * b - w2 * a), nd = d + h * (-w1 * a - w2 * b - w3 * c);
      const l = 1 / Math.hypot(na, nb, nc, nd); qx[i] = na * l; qy[i] = nb * l; qz[i] = nc * l; qw[i] = nd * l;
    }
    const dv = D - pz[i], hh = dv * TANH;
    if (age[i] > life[i] || py[i] < -hh - 1.4 || Math.abs(px[i]) > hh * ASP + 4 || dv < 0.9 || pz[i] < -30) { kill(i); i--; }
  }
}

const keys = new Float64Array(MAXP);
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const persp = (f, a, n, fa) => { const t = 1 / Math.tan(f / 2), nf = 1 / (n - fa); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0]); };
function fillInstances() {
  let visible = 0;
  for (let i = 0; i < NP; i++) {
    const halfHeight = (camD - pz[i]) * TANH;
    if (Math.abs(py[i]) > halfHeight + 2 * sz[i] || age[i] <= 0) continue;
    keys[visible++] = Math.floor((pz[i] + 300) * 1000) * MAXP + i;
  }
  const ks = keys.subarray(0, visible); ks.sort();                     // far to near
  const D = camD, DOFK = 26 * sizeK;
  let o = 0;
  for (let j = 0; j < visible; j++) {
    const i = ks[j] % MAXP, t = ty[i], dv = D - pz[i], s = 100 * D / dv;
    const coc = DOFK * Math.abs(pz[i]) / dv * (pz[i] > 0 ? 1 : 0.55);      // depth of field
    const mb = Math.hypot(vx[i], vy[i]) * s * 0.0055;                       // and a touch of motion blur
    const blur = Math.sqrt(coc * coc + mb * mb);
    let alpha = Math.max(0, Math.min(1, age[i] / fin[i])) * Math.min(1, (life[i] - age[i]) / 0.9) * Math.min(1, (dv - 0.9) / 1.8) / (1 + blur * 0.016);
    alpha *= fadeP;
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
  return visible;
}
function render() {
  gl.viewport(0, 0, cv.width, cv.height);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (!NP) return;
  const visible = fillInstances();
  if (!visible) return;
  const PV = mul(persp(FOV, ASP, 0.4, 80), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -camD, 1]));
  const glowI = 2.3 + 1.2 * flash, s = cv.width / VW;
  gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, IB, 0, visible * STRIDE);
  gl.uniformMatrix4fv(U.uPV, false, PV); gl.uniform3f(U.uCam, 0, 0, camD);
  gl.uniform3f(U.uKeyDir, ...KEY); gl.uniform3f(U.uKeyCol, 0.50, 0.43, 0.40); gl.uniform3f(U.uAmb, 0.030, 0.008, 0.012);
  gl.uniform3f(U.uGlowPos, 0, camD * TANH * 0.62, 1.4); gl.uniform3f(U.uGlowCol, glowI, 0.52 * glowI, 0.20 * glowI);
  gl.uniform3f(U.uFog, ...fogNow); gl.uniform3fv(U.uPal, PAL);
  gl.uniform4f(U.uBtn, -1e5, -1e5, 1, 1);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(U.uAtlas, 0);
  gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, gidxLen, gl.UNSIGNED_SHORT, 0, visible);
  gl.bindVertexArray(null);
}

/* ---------- time the backdrop using the actual free-falling particles ---------- */
const COLS = 6, ROWS = 6, cells = new Float32Array(COLS * ROWS);
let last = 0, ftAvg = 16, slowFor = 0, t0 = performance.now(), tB = 0, done = 0;
const WHITE = 0.25, LIGHT = 85, DENSE = 1550, T_RAMP = 0.7, RAMP = 0.35;
const HOLD = 0.10, T_MAX = 4.1, THIN = 0.38, TRAIL = 0.45, STOP = 0.30;
let phase = 0, denseSince = -1, checkedAt = -1, tThin = 0, pageReady = false, posterReady = false;
let lowestCover = 0, meanCover = 0, simE = 0;

function watchHero() {
  const hero = document.querySelector('.scene-host[data-scene="rug"]');
  pageReady = !hero || hero.classList.contains('is-live');
  if (!hero || pageReady) return;
  hero.addEventListener('scene:ready', () => { pageReady = true; }, { once: true, signal: lifetime.signal });
  const poster = hero.querySelector('.scene-poster img');
  if (poster?.decode) poster.decode().then(() => { posterReady = true; }, () => {});
  else if (poster) {
    posterReady = poster.complete && poster.naturalWidth > 0;
    if (!posterReady) poster.addEventListener('load', () => { posterReady = true; }, { once: true, signal: lifetime.signal });
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchHero, { once: true, signal: lifetime.signal });
else watchHero();

// Estimate opacity in both axes. A dense top row alone cannot uncover the page.
function coverage() {
  cells.fill(0);
  const cw = VW / COLS, ch = VH / ROWS, cellArea = cw * ch;
  for (let i = 0; i < NP; i++) {
    const dv = camD - pz[i];
    if (dv < 1 || age[i] <= 0) continue;
    const scale = 100 * camD / dv, r = sz[i] * scale * 0.5;
    const x = VW / 2 + px[i] * scale, y = VH / 2 - py[i] * scale;
    if (x < -r || x > VW + r || y < -r || y > VH + r) continue;
    const head = ty[i] === 2 || ty[i] === 3;
    const weight = (head ? 0.52 : ty[i] === 4 ? 0.075 : 0.19) * Math.min(1, age[i] / fin[i]) / cellArea;
    const left = Math.max(0, Math.floor((x-r)/cw)), right = Math.min(COLS-1, Math.floor((x+r)/cw));
    const top = Math.max(0, Math.floor((y-r)/ch)), bottom = Math.min(ROWS-1, Math.floor((y+r)/ch));
    for (let row = top; row <= bottom; row++) {
      const dy = Math.min(y+r, (row+1)*ch) - Math.max(y-r, row*ch);
      for (let col = left; col <= right; col++) {
        const dx = Math.min(x+r, (col+1)*cw) - Math.max(x-r, col*cw);
        cells[row*COLS+col] += dx * dy * weight;
      }
    }
  }
  lowestCover = 1;
  let total = 0;
  for (const area of cells) {
    const cover = 1 - Math.exp(-area);
    lowestCover = Math.min(lowestCover, cover);
    total += cover;
  }
  meanCover = total / cells.length;
  return lowestCover;
}
function swap(e) {
  phase = 1;
  // The white backing fades in the gaps while the original cascade is still at full strength.
  host.classList.add('gpb-lift');
  root.classList.remove('gpb-lock');
  tThin = e + 0.30;
}
function frame(now) {
  raf = 0;
  const real = now - last; last = now;
  ftAvg += (real - ftAvg) * 0.05;
  if (NP > 400 && ftAvg > 26) { slowFor += real; if (slowFor > 350 && qual > 0.5) { qual *= 0.8; slowFor = 0; sizeCanvas(); } } else slowFor = 0;
  const e = (now - tB) / 1000;                      // wall-clock seconds since the white screen began
  plan(e);
  const sub = Math.min(3, Math.ceil(real / 1000 / (1 / 30) - 0.05)), h = Math.min(0.1, real / 1000) / Math.max(1, sub);
  for (let k = 0; k < Math.max(1, sub); k++) { simT += h; emit(h); step(h); }
  if (phase && e > tThin + 1.3) fadeP = Math.max(0, fadeP - real / 460);
  render();
  if ((phase && rate === 0 && NP === 0) || fadeP <= 0) return finish();
  if (!done) raf = requestAnimationFrame(frame);
}
function plan(e) {
  if (!phase) {
    rate = e < WHITE ? 0 : e < T_RAMP ? LIGHT : LIGHT + (DENSE - LIGHT) * Math.min(1, (e - T_RAMP) / RAMP);
    if (e < T_RAMP + RAMP || e - checkedAt < 0.045) return;
    checkedAt = e;
    coverage();
    if (lowestCover >= 0.78 && meanCover >= 0.945) {
      if (denseSince < 0) denseSince = e;
      if (e - denseSince >= HOLD && (pageReady || (posterReady && e >= 2.0) || e >= T_MAX)) swap(e);
    } else {
      denseSince = -1;
    }
    // Fail open if the device never produces a dense frame. Never play a separate red wipe.
    if (!phase && e >= T_MAX) skip();
    return;
  }
  const k = e - tThin;
  const mix = Math.max(0, Math.min(1, (k + 0.30) / 0.36));
  for (let c = 0; c < 3; c++) fogNow[c] = FOG_W[c] + (FOG[c] - FOG_W[c]) * mix;
  rate = k < 0 ? DENSE : k < THIN ? DENSE + (LIGHT - DENSE) * (k / THIN)
    : k < THIN + TRAIL ? LIGHT : LIGHT * Math.max(0, 1 - (k - THIN - TRAIL) / STOP);
}
function finish() {
  if (done) return; done = 1; running = false; lifetime.abort(); delete window.GolabiiBurst;
  if (raf) cancelAnimationFrame(raf); raf = 0;
  root.classList.remove('gpb-lock');
  host.classList.add('gpb-gone');
  setTimeout(() => { try { const x = gl && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {} host.remove(); root.classList.remove('gpb-on'); }, 420);
  try { dispatchEvent(new Event('golabii:bloomed')); } catch (e) {}
}
function skip() { if (done || host.classList.contains('gpb-skip')) return; host.classList.add('gpb-skip'); root.classList.remove('gpb-lock'); setTimeout(finish, 360); }
function start() {
  measure(); sizeCanvas();
  host.classList.add('gpb-go'); tB = performance.now();   // white first: the flowers come in from above the top edge
  running = true; last = performance.now(); raf = requestAnimationFrame(frame);
}
// the flora has to arrive quickly; if it does not, the backdrop simply fades and the page appears
boot().then(ok => { if (done || host.classList.contains('gpb-skip')) return; if (ok && performance.now() - t0 < 1400) start(); else skip(); });
setTimeout(() => { if (!running && !done) skip(); }, 1500);
host.addEventListener('pointerdown', skip, { signal: lifetime.signal });
addEventListener('keydown', e => { if (e.key === 'Tab') finish(); else if (/^(Escape|Enter| )$/.test(e.key)) skip(); }, { signal: lifetime.signal });
addEventListener('resize', () => { if (running && !done) { measure(); sizeCanvas(); } }, { signal: lifetime.signal });
document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); }, { signal: lifetime.signal });
matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', e => { if (e.matches) finish(); }, { signal: lifetime.signal });
addEventListener('pagehide', finish, { once: true, signal: lifetime.signal });
addEventListener('golabii:opening-expired', finish, { once: true, signal: lifetime.signal });
window.GolabiiBurst = { run(sec, r) { if (r !== undefined) rate = r; for (let i = 0, n = Math.round(sec * 60); i < n; i++) { simT += 1 / 60; emit(1 / 60); step(1 / 60); } render(); }, cov: coverage, rate: () => rate, phase: () => phase, sim(sec) { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { simE += 1 / 60; plan(simE); simT += 1 / 60; emit(1 / 60); step(1 / 60); } render(); return [phase, +coverage().toFixed(3), rate | 0, NP]; }, count: () => NP, stop: finish };
})();
