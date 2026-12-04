/* Golabii Lava Bottle v5. The folded meridian tables were baked from the supplied
   bottle.js surfaces and retain their authored normals, fill level and proportions.
   load(THREE) resolves to {group,envelope,update,dispose}.
   Scene coordinates are centered on the bottle axis, with base 0 and cap top 2.4.
   update accepts elapsed seconds. dispose releases only resources owned here. */
(function () {
  'use strict';
  const baseURL = new URL('.', document.currentScript.src);
  const height = 2.4;
  const mm = height / 192.7;
  const profileColumns = 96;
  const profileRows = 121;
  const sliceWords = (profileColumns / 8 + 1) * profileRows * 5;
  const capRings = 24;
  const tableRows = 128;
  const tableColumns = 64;
  const tableOctant = tableColumns / 8;
  const tau = Math.PI * 2;

  function foldedIndex(column, columns) {
    const quarter = columns / 4;
    const index = column % quarter;
    return Math.min(index, quarter - index);
  }
  function grid(THREE, position, normal, columns, rows) {
    const geometry = new THREE.BufferGeometry();
    const index = new Uint16Array(columns * (rows - 1) * 6);
    let i = 0;
    for (let col = 0; col < columns; col++) {
      for (let row = 0; row < rows - 1; row++) {
        const a = col * rows + row, b = a + rows;
        index.set([a, a + 1, b, b, a + 1, b + 1], i);
        i += 6;
      }
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
  function glassSurface(THREE, words, offset) {
    const size = (profileColumns + 1) * profileRows * 3;
    const position = new Float32Array(size), normal = new Float32Array(size);
    for (let col = 0; col <= profileColumns; col++) {
      const a = col % profileColumns, angle = a / profileColumns * tau;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const swap = Math.abs(sin) > Math.abs(cos);
      const meridian = foldedIndex(a, profileColumns);
      for (let row = 0; row < profileRows; row++) {
        const k = (col * profileRows + row) * 3;
        const read = offset + (meridian * profileRows + row) * 5;
        const radius = words[read] * (mm / 128);
        position[k] = radius * cos;
        position[k + 1] = words[read + 1] * (mm / 128);
        position[k + 2] = radius * sin;
        normal[k] = (cos < 0 ? -1 : 1) * words[read + (swap ? 4 : 2)] / 32767;
        normal[k + 1] = words[read + 3] / 32767;
        normal[k + 2] = (sin < 0 ? -1 : 1) * words[read + (swap ? 2 : 4)] / 32767;
      }
    }
    return grid(THREE, position, normal, profileColumns, profileRows);
  }
  function capSurface(THREE, words) {
    const columns = 360, rows = capRings;
    const position = new Float32Array((columns + 1) * rows * 3);
    const normal = new Float32Array(position.length);
    for (let col = 0; col <= columns; col++) {
      const angle = col % columns / columns * tau;
      const rib = (1 - Math.cos(angle * 90)) / 2;
      for (let row = 0; row < rows; row++) {
        const read = sliceWords * 2 + row * 3;
        const k = (col * rows + row) * 3;
        const radius = (words[read] / 512 - words[read + 2] / 4096 * rib) * mm;
        position[k] = radius * Math.cos(angle);
        position[k + 1] = words[read + 1] * (mm / 128);
        position[k + 2] = radius * Math.sin(angle);
      }
    }
    const up = new THREE.Vector3(), across = new THREE.Vector3(), n = new THREE.Vector3();
    const point = (c, r) => ((c + columns) % columns * rows + r) * 3;
    function difference(out, a, b) {return out.set(position[a] - position[b], position[a+1] - position[b+1], position[a+2] - position[b+2]);}
    for (let col = 0; col <= columns; col++) {
      for (let row = 0; row < rows; row++) {
        if (row === rows - 1) n.set(0, 1, 0);
        else {
          difference(up, point(col, row + 1), point(col, Math.max(0, row - 1)));
          difference(across, point(col + 1, row), point(col - 1, row));
          n.crossVectors(up, across).normalize();
        }
        n.toArray(normal, (col * rows + row) * 3);
      }
    }
    return grid(THREE, position, normal, columns, rows);
  }
  function collisionEnvelope(words) {
    const radii = new Float32Array(tableRows * tableColumns);
    const start = sliceWords * 2 + capRings * 3;
    for (let row = 0; row < tableRows; row++) {
      for (let col = 0; col < tableColumns; col++) {
        const index = row * (tableOctant + 1) + foldedIndex(col, tableColumns);
        radii[row * tableColumns + col] = words[start + index] * mm / 512;
      }
    }
    return { base: 0, height, rows: tableRows, columns: tableColumns, radii };
  }
  function moltenSaffron(THREE, cameraLocal, time, octaves) {
return new THREE.ShaderMaterial({
  uniforms: { uCam: { value: cameraLocal }, uGlow: { value: 0.9 }, uPower: { value: 1 }, uTime: time },
  vertexShader: /* glsl */`varying vec3 vObj; varying vec3 vN; void main(){ vObj = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    precision highp float;
    #define OCT ${octaves}
    uniform vec3 uCam; uniform float uGlow; uniform float uPower; uniform float uTime;
    varying vec3 vObj; varying vec3 vN;
    float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < OCT; i++) { s += a * vn(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
    float field(vec3 p, float t){
      vec3 q = p * vec3(0.046, 0.036, 0.046); q.y -= t * 0.036;                    // plates that slowly rise
      vec3 w = vec3(fbm(q + vec3(0.0, 0.0, t * 0.024)), fbm(q + vec3(5.2, 1.3 - t * 0.018, 2.8)), fbm(q + vec3(-3.1, 7.7, 4.4 + t * 0.0144)));
      return clamp((fbm(q + 1.15 * (w - 0.5)) - 0.27) / 0.42, 0.0, 1.0);
    }
    vec3 lava(float t){
      vec3 c = mix(vec3(0.05, 0.0, 0.0), vec3(0.45, 0.012, 0.0), smoothstep(0.0, 0.2, t));
      c = mix(c, vec3(0.95, 0.12, 0.0), smoothstep(0.2, 0.42, t));
      c = mix(c, vec3(1.0, 0.34, 0.02), smoothstep(0.42, 0.62, t));
      c = mix(c, vec3(1.0, 0.68, 0.12), smoothstep(0.62, 0.82, t));
      return mix(c, vec3(1.0, 0.93, 0.55), smoothstep(0.82, 1.0, t));
    }
    void main(){
      vec3 P = vObj / ${mm.toFixed(8)}, D = normalize(vObj - uCam), N = normalize(vN);
      float facing = clamp(-dot(N, D), 0.0, 1.0);
      float n = field(P, uTime);
      float deep = field(P + D * 16.0 + vec3(40.0, 0.0, 17.0), uTime * 1.35 + 30.0);
      float seam = pow(max(1.0 - abs(n - 0.47) * 2.0, 0.0), 12.0) * (0.55 + 0.45 * deep);                            // white-hot cracks between plates
      float crust = 1.0 - smoothstep(0.41, 0.5, n);                                 // cooled plates
      float grain = fbm(P * 0.22);
      float T = mix(0.34 + 0.26 * deep + 0.3 * smoothstep(0.5, 0.95, n), 0.11 + 0.16 * grain, crust) + 0.5 * seam;
      T *= mix(1.12, 0.84, clamp(P.y / 172.1, 0.0, 1.0));                           // hotter toward the base
      T *= mix(0.72, 1.0, facing);                                                  // the edges fall to deep red
      T += 0.03 * sin(uTime * 0.9 + P.y * 0.045);
      T = clamp(T, 0.0, 1.0);
      // Switched off, the drink is a dark amber with the same swirls, lit only by the room.
      vec3 lit = lava(T) * (0.3 + 2.0 * T * T) * uGlow, unlit = lava(0.2 + 0.4 * T) * (0.05 + 0.09 * T) * (0.7 + 0.3 * facing);
      gl_FragColor = vec4(mix(unlit, lit, uPower), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
  }
  function glassMaterial(THREE) {
    const glass = new THREE.MeshPhysicalMaterial({color:0xffffff, roughness:0.035,
      transmission:1, thickness:0.062, ior:1.5, specularIntensity:1,
      envMapIntensity:1.12, attenuationColor:0xffe6d7, attenuationDistance:2.5});
    glass.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBottleY;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvBottleY = position.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vBottleY;')
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          float yMM = vBottleY / ${mm.toFixed(8)};
          float baseGlow = 1.0 - smoothstep(0.5, 7.5, yMM);
          float fresnel = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
          totalEmissiveRadiance += vec3(1.0, 0.32, 0.048) * (0.52 * baseGlow + 0.12 * fresnel * step(yMM, 168.5));`);
    };
    return glass;
  }
  function pearlLacquer(THREE) {
    const material = new THREE.MeshPhysicalMaterial({color:0x9a1830, metalness:0.43,
      roughness:0.27, clearcoat:1, clearcoatRoughness:0.11, envMapIntensity:1.21,
      specularColor:0xffceaa, iridescence:0.28, iridescenceIOR:1.62,
      iridescenceThicknessRange:[275,390], sheen:0.8, sheenColor:0xeaa582,
      sheenRoughness:0.33, emissive:0x270207});
    material.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float grazing = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72,0.16,0.18), smoothstep(0.0,0.4,grazing)*0.44);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86,0.54,0.25), smoothstep(0.24,0.82,grazing)*0.9);`);
    };
    return material;
  }
  function readWordmark() {
    return new Promise((resolve, reject) => {
      const artwork = new Image();
      artwork.onload = () => resolve(artwork);
      artwork.onerror = () => reject(new Error('Could not load the Estrella bottle print'));
      artwork.src = new URL('type/brand.svg', baseURL).href;
    });
  }
  function printedMark(THREE, group, artwork) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = Math.max(1, Math.round(1024 * artwork.naturalHeight / artwork.naturalWidth));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(artwork, 0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#fff2d7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.MeshStandardMaterial({map:texture, transparent:true, depthWrite:false,
      metalness:0.18, roughness:0.42, emissive:0xeac799, emissiveIntensity:0.25, emissiveMap:texture});
    const shape = new THREE.PlaneGeometry(42*mm,42*mm*canvas.height/canvas.width);
    [1,-1].forEach(sign => {
      const decal = new THREE.Mesh(shape,material);
      decal.name = sign === 1 ? 'Estrella screen print, front' : 'Estrella screen print, back';
      decal.position.set(0, 96*mm, sign*(29+0.18)*mm);
      if (sign === -1) decal.rotation.y = Math.PI;
      decal.renderOrder=5; group.add(decal);
    });
    return () => texture.dispose();
  }
  let profilePromise;
  async function readProfile() {
    if (!profilePromise) profilePromise = fetch(new URL('vessel-v5.bin',baseURL)).then(async response => {
      if (!response.ok) throw Error(`Bottle surface request returned ${response.status}`);
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== 33908) throw Error('Unexpected v5 surface length');
      return new Int16Array(bytes);
    }).catch(error => {profilePromise = null; throw error;});
    return profilePromise;
  }
  async function load(THREE) {
    const [data, artwork] = await Promise.all([readProfile(),readWordmark()]);
    const group = new THREE.Group(); group.name = 'Golabii lava bottle v5';
    const cameraLocal = new THREE.Vector3();
    const time = {value:0};
    const compact = window.matchMedia('(pointer:coarse),(max-width:760px)').matches;
    const liquid = new THREE.Mesh(glassSurface(THREE,data,sliceWords),moltenSaffron(THREE,cameraLocal,time,compact ? 3 : 4));
    liquid.name = 'Saffron lava';
    liquid.onBeforeRender = (renderer, scene, camera) => {
      camera.getWorldPosition(cameraLocal); liquid.worldToLocal(cameraLocal);
    };
    const shell = new THREE.Mesh(glassSurface(THREE,data,0),glassMaterial(THREE)); shell.name='French square glass';
    const cap = new THREE.Mesh(capSurface(THREE,data),pearlLacquer(THREE)); cap.name='Knurled pearl lacquer cap';
    cap.receiveShadow=true; cap.castShadow=true;
    group.add(liquid,shell,cap);
    const releaseMark = printedMark(THREE,group,artwork);
    return {group, envelope:collisionEnvelope(data),
      update(elapsedSeconds) {if (Number.isFinite(elapsedSeconds)) time.value = elapsedSeconds;},
      dispose() {
        releaseMark();
        const geometries=new Set(), materials=new Set();
        group.traverse(node=>{if(node.isMesh) {geometries.add(node.geometry);materials.add(node.material);}});
        geometries.forEach(geometry=>geometry.dispose());
        materials.forEach(material=>material.dispose());
        group.removeFromParent();
      }
    };
  }
  window.GolabiiVessel = {load};
}());
