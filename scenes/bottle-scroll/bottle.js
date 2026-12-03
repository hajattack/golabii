/* Golabii floral bottle, scroll scene.
   The home page drives it: parent.postMessage({ type: 'golabii-bottle', p, active }) where p runs 0 (cropped at the left edge)
   to 1 (whole bottle in the middle), and active says whether the section is on screen. Opened on its own it plays back and forth.
   Placement comes from placement.js, the same file the home page uses for the words. */
import * as CORE from '../secret-pour/three.core.min.js';
import { WebGLRenderer, PMREMGenerator } from '../secret-pour/three.module.min.js';

const T = { ...CORE, WebGLRenderer, PMREMGenerator };
const canvas = document.getElementById('c');
const alone = window.parent === window;
if (alone) document.documentElement.classList.add('alone');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 700 || (matchMedia('(pointer: coarse)').matches && Math.max(innerWidth, innerHeight) < 1100);
const PLACE = window.GOLABII_BOTTLE_PLACEMENT;
const MODEL = small
  ? { json: 'models/geometry.json', base: 'models/base-2k.jpg', mr: 'models/orm-1k.jpg', nrm: 'models/normal-2k.jpg' }
  : { json: 'models/geometry.json', base: 'models/base-4k.jpg', mr: 'models/orm-2k.jpg', nrm: 'models/normal-4k.jpg' };
const S = () => PLACE[innerWidth >= innerHeight ? 'wide' : 'tall'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.NeutralToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.VSMShadowMap;
const maxAniso = renderer.capabilities.getMaxAnisotropy();

// ---------- studio: a dim sweep with tall strip softboxes, a top box and a soft key, baked to an environment map
function studio() {
  const env = new T.Scene();
  const room = new T.Mesh(new T.SphereGeometry(12, 64, 32), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP;
      void main(){
        float y = vP.y;
        vec3 floorC = vec3(1.05, 1.03, 1.0);
        vec3 wall = vec3(0.34, 0.33, 0.32);
        vec3 top = vec3(0.62, 0.61, 0.60);
        vec3 c = y < 0.0 ? mix(wall, floorC, smoothstep(-0.02, -0.38, y)) : mix(wall, top, smoothstep(0.15, 0.95, y));
        c *= mix(1.0, 0.42, smoothstep(0.25, 0.95, vP.z) * smoothstep(-0.1, 0.1, y));   // darker behind the camera for contrast on the glass
        gl_FragColor = vec4(c, 1.0);
      }`
  }));
  env.add(room);
  const box = (w, h, k, x, y, z, warm = 1) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k * 0.985, k * 0.955 * warm), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0.4, 0); env.add(m);
  };
  box(1.3, 7.5, 11, -6.2, 1.2, -2.6);      // left rear strip: a long glint down each facet edge
  box(1.3, 7.5, 9, 6.2, 1.2, -2.2);        // right rear strip
  box(5.5, 4.5, 4.2, 0, 8.5, 0.6);         // overhead box for the shoulder and cap
  box(4.2, 5.2, 3.0, -5.2, 2.0, 5.0, 1.02);// soft key, front left
  box(2.6, 4.2, 1.5, 5.6, 1.4, 4.4);       // fill, front right
  const pm = new T.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.0, 0.1, 40).texture;
  pm.dispose();
  return tex;
}

const scene = new T.Scene();
scene.environment = studio();

// everything that travels with the bottle: the bottle, its reflection, its contact shadow, its key light
const rig = new T.Group(); scene.add(rig);
const lean = new T.Group(); rig.add(lean);
const turntable = new T.Group(); lean.add(turntable);
const mirror = new T.Group(); mirror.scale.y = -1; rig.add(mirror);
const mirrorLean = new T.Group(); mirror.add(mirrorLean);
const mirrorTurn = new T.Group(); mirrorLean.add(mirrorTurn);

const key = new T.DirectionalLight(0xfff6ea, 1.25);
key.castShadow = true;
key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1, near: 1, far: 12 });
key.shadow.radius = 10; key.shadow.blurSamples = 20; key.shadow.bias = -0.0005;
scene.add(key, key.target);

const floorShadow = new T.Mesh(new T.PlaneGeometry(12, 8), new T.ShadowMaterial({ color: 0x2a1410, opacity: 0.13, depthWrite: false }));
floorShadow.rotation.x = -Math.PI / 2; floorShadow.receiveShadow = true; floorShadow.renderOrder = 2;
scene.add(floorShadow);
const cs = document.createElement('canvas'); cs.width = cs.height = 256;
{ const g = cs.getContext('2d'); const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(42,20,16,0.58)'); gr.addColorStop(0.40, 'rgba(42,20,16,0.40)'); gr.addColorStop(0.56, 'rgba(42,20,16,0.13)'); gr.addColorStop(1, 'rgba(42,20,16,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
const csTex = new T.CanvasTexture(cs); csTex.colorSpace = T.SRGBColorSpace;
const contact = new T.Mesh(new T.PlaneGeometry(0.92, 0.92), new T.MeshBasicMaterial({ map: csTex, transparent: true, depthWrite: false, toneMapped: false }));
contact.rotation.x = -Math.PI / 2; contact.position.y = 0.0015; contact.renderOrder = 3;
rig.add(contact);


async function fetchAll(m) {
  return Promise.all([m.json, m.base, m.mr, m.nrm].map(async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + ' ' + res.status);
    return res.arrayBuffer();
  }));
}

function b64(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }

function weldNormals(g) {
  const p = g.attributes.position.array, idx = g.index.array, n = p.length / 3;
  const seen = new Map(), rep = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.round(p[3 * i] * 1e5) + ',' + Math.round(p[3 * i + 1] * 1e5) + ',' + Math.round(p[3 * i + 2] * 1e5);
    let r = seen.get(k); if (r === undefined) { r = i; seen.set(k, i); } rep[i] = r;
  }
  const acc = new Float32Array(n * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [idx[t], idx[t + 1], idx[t + 2]]) { const r = rep[v] * 3; acc[r] += nx; acc[r + 1] += ny; acc[r + 2] += nz; }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = rep[i] * 3, l = Math.hypot(acc[r], acc[r + 1], acc[r + 2]) || 1;
    out[3 * i] = acc[r] / l; out[3 * i + 1] = acc[r + 1] / l; out[3 * i + 2] = acc[r + 2] / l;
  }
  g.setAttribute('normal', new T.BufferAttribute(out, 3));
}

function geometryFrom(buf) {
  const d = JSON.parse(new TextDecoder().decode(buf));
  const q = new Int16Array(b64(d.pos.b64)), pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) { const k = i % 3; pos[i] = d.pos.min[k] + (q[i] + 32767) / 65534 * (d.pos.max[k] - d.pos.min[k]); }
  const uq = new Uint16Array(b64(d.uv.b64)), uv = new Float32Array(uq.length);
  for (let i = 0; i < uq.length; i++) uv[i] = uq[i] / 65535;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(new T.BufferAttribute(d.idx.bits === 16 ? new Uint16Array(b64(d.idx.b64)) : new Uint32Array(b64(d.idx.b64)), 1));
  if (d.nrm) {
    const nq = new Int16Array(b64(d.nrm.b64)), n = new Float32Array(nq.length);
    for (let i = 0; i < nq.length; i++) n[i] = nq[i] / 32767;
    g.setAttribute('normal', new T.BufferAttribute(n, 3));
  } else weldNormals(g);
  g.computeBoundingBox();
  return { g, wrapS: d.wrapS === 'repeat' ? T.RepeatWrapping : T.ClampToEdgeWrapping };
}

async function bitmap(buf) {
  const blob = new Blob([buf]);
  try { return await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
  catch (e) { return await createImageBitmap(blob); }
}

function tex(bitmap, srgb, wrapS) {
  if (!bitmap) return null;
  const t = new T.Texture(bitmap);
  t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  t.wrapS = wrapS; t.wrapT = T.ClampToEdgeWrapping; t.anisotropy = maxAniso;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// the floor reflection: same surface, fading out as it goes down into the sweep
function reflectionOf(material) {
  const r = material.clone();
  r.transparent = true; r.depthWrite = false;
  r.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nfloat fr = 1.0 - clamp(-vWY / 0.40, 0.0, 1.0);\ngl_FragColor.a *= 0.17 * fr * fr;');
  };
  r.customProgramCacheKey = () => 'golabii-reflection';
  return r;
}


let bottle = null;
async function loadBottle() {
  const [jb, bb, mb, nb] = await fetchAll(MODEL);
  const [base, mr, nrm] = await Promise.all([bitmap(bb), bitmap(mb), bitmap(nb)]);
  const d = geometryFrom(jb);
  const mrTex = tex(mr, false, d.wrapS);
  const material = new T.MeshStandardMaterial({
    map: tex(base, true, d.wrapS), roughnessMap: mrTex, metalnessMap: mrTex, roughness: 1, metalness: 1,
    normalMap: tex(nrm, false, d.wrapS), normalScale: new T.Vector2(1.0, -1.0), envMapIntensity: 1.0
  });
  const lift = -d.g.boundingBox.min.y;
  const mesh = new T.Mesh(d.g, material); mesh.position.y = lift; mesh.castShadow = true;
  const ghost = new T.Mesh(d.g, reflectionOf(material)); ghost.position.y = lift; ghost.renderOrder = 1;
  turntable.add(mesh); mirrorTurn.add(ghost);
  bottle = mesh;
}

// ---------- camera from a bottle shot
const camera = new T.PerspectiveCamera(22, 1, 0.05, 80);
const tanV = Math.tan(camera.fov * Math.PI / 360);
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function shot(e) {
  const a = S().start, b = S().end;
  const x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e;
  const size = Math.exp(Math.log(a.size) + (Math.log(b.size) - Math.log(a.size)) * e);
  const visH = 1 / size;
  return { dist: visH / 2 / tanV, cy: 0.5 - (0.5 - y) * visH, wx: (x - 0.5) * visH * camera.aspect };
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas); resize();


// ---------- driven by the page
let p = 0, active = true;
addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== 'golabii-bottle') return;
  if (Number.isFinite(e.data.p)) p = clamp(e.data.p, 0, 1);
  const was = active; active = e.data.active !== false;
  if (active && !was) wake();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

let phase = 0, prev = performance.now(), running = false, first = true;
function frame(now) {
  running = false;
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (alone) { const t = now / 1000 % 12; p = clamp(t < 6 ? (t - 1) / 3.5 : (11 - t) / 3.5, 0, 1); }
  const sh = shot(ease(p));
  if (S().spin > 0 && !reduced) phase += dt * Math.PI * 2 / S().spin;
  const angle = -Math.PI / 2 + S().facing * Math.PI / 180 + phase;
  turntable.rotation.y = angle; mirrorTurn.rotation.y = angle;
  rig.position.x = sh.wx;
  key.position.set(sh.wx - 2.4, 4.6, 2.2); key.target.position.set(sh.wx, 0.35, 0);
  camera.position.set(0, sh.cy + Math.sin(0.06) * sh.dist, Math.cos(0.06) * sh.dist);
  camera.lookAt(0, sh.cy, 0);
  renderer.render(scene, camera);
  if (first) {
    first = false;
    try { if (!alone) parent.postMessage({ type: 'golabii-scene-ready' }, location.origin); } catch (e) {}
  }
  if ((active || alone) && !document.hidden) { running = true; requestAnimationFrame(frame); }
}
function wake() { if (!running && bottle) { running = true; prev = performance.now(); requestAnimationFrame(frame); } }
loadBottle().then(() => { running = true; requestAnimationFrame(frame); }).catch((e) => console.error(e));
