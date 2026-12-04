(() => {
  'use strict';

  function create(T, renderer, scene) {
    const room = new T.Group();
    room.name = 'Garnet opera salon';
    room.rotation.y = 0.20;
    scene.add(room);
    scene.background = new T.Color(0x3d1423);
    scene.fog = null;
    renderer.setClearColor(scene.background);

    // The weave is periodic in both directions. Its larger nap changes the dye
    // response, while a separate fine normal catches the softboxes at grazing angles.
    const size = 256;
    const dyeBytes = new Uint8Array(size * size * 4);
    const normalBytes = new Uint8Array(dyeBytes.length);
    let noiseState = 9364;
    function random() {
      noiseState = (Math.imul(noiseState, 1664525) + 1013904223) >>> 0;
      return noiseState / 4294967296;
    }
    const tau = Math.PI * 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = tau * x / size;
        const v = tau * y / size;
        const nap = Math.sin(v * 2 + 2.6 * Math.sin(u + v) + Math.cos(2 * u - v));
        const fiber = random() - 0.5;
        const bias = 0.5 * Math.sin(4 * v + 0.6 * Math.cos(2 * u)) + 0.5 * Math.sin(11 * v + Math.sin(3 * u));
        const grain = nap * 6 + bias * 4 + fiber * 14;
        const i = (y * size + x) * 4;
        dyeBytes[i] = 228 + grain;
        dyeBytes[i + 1] = 221 + grain * 1.15;
        dyeBytes[i + 2] = 233 - nap * 3 + grain * 0.75;
        dyeBytes[i + 3] = 255;
        normalBytes[i] = 128 + 10 * fiber + 3.5 * Math.sin(u * 16 + v * 7);
        normalBytes[i + 1] = 128 + 14 * (random() - 0.5) + 5.5 * Math.sin(v * 32 + 0.7 * Math.cos(4 * u));
        normalBytes[i + 2] = 255;
        normalBytes[i + 3] = 255;
      }
    }
    function fabricTexture(bytes, color) {
      const texture = new T.DataTexture(bytes, size, size, T.RGBAFormat);
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.generateMipmaps = true;
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.magFilter = T.LinearFilter;
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      if (color) texture.colorSpace = T.SRGBColorSpace;
      texture.needsUpdate = true;
      return texture;
    }
    const dye = fabricTexture(dyeBytes, true);
    const nap = fabricTexture(normalBytes, false);

    const velvet = new T.MeshPhysicalMaterial({
      color: 0x640e2a, map: dye, normalMap: nap, normalScale: new T.Vector2(0.28, 0.36),
      roughness: 0.84, metalness: 0.055, sheen: 0.86, sheenColor: 0xb65e81,
      sheenRoughness: 0.69, iridescence: 0.075, iridescenceIOR: 1.33,
      iridescenceThicknessRange: [220, 300], clearcoat: 0.095, clearcoatRoughness: 0.48,
      specularIntensity: 0.34, specularColor: 0xffc4bc, envMapIntensity: 0.26
    });
    // Macro colour stays fixed in object space: a mulberry undertone in the
    // receding nap and a cochineal bloom where the light crosses the pile.
    velvet.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>',
        '#include <common>\nvarying vec3 vNapPosition;');
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvNapPosition = position;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
        '#include <common>\nvarying vec3 vNapPosition;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float bias = sin(vNapPosition.x * .46 + vNapPosition.z * .65 +
                         .43 * sin(vNapPosition.z * 1.7 - vNapPosition.x * .75));
        float branch = smoothstep(-.85, .85, bias);
        diffuseColor.rgb *= mix(vec3(.86,.88,1.25), vec3(1.15,1.05,.91), branch);
      `);
    };

    // A single continuous floor, radius and back wall keeps the shadow and the
    // velvet reflections uninterrupted across the horizon.
    const profile = [[24, 0], [8, 0], [2, 0], [-3.20, 0]];
    const bend = 1.15;
    for (let i = 1; i <= 26; i++) {
      const angle = Math.PI * i / 52;
      profile.push([-3.20 - bend * Math.sin(angle), bend * (1 - Math.cos(angle))]);
    }
    profile.push([-4.35, 13]);
    const cvPos = [], cvUv = [], cvIndex = [];
    let distance = 0;
    profile.forEach(([z, y], i) => {
      if (i > 0) distance += Math.hypot(z - profile[i - 1][0], y - profile[i - 1][1]);
      cvPos.push(-23, y, z, 23, y, z);
      cvUv.push(0, distance / 0.95, 46 / 0.95, distance / 0.95);
      const k = i * 2;
      if (i < profile.length - 1) cvIndex.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    });
    function geometry(pos, uv, index) {
      const geom = new T.BufferGeometry();
      geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      if (uv) geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geom.setIndex(index);
      geom.computeVertexNormals();
      return geom;
    }
    const cove = new T.Mesh(geometry(cvPos, cvUv, cvIndex), velvet);
    cove.name = 'Continuous crushed-garnet velvet';
    cove.receiveShadow = true;
    room.add(cove);

    // Overscale opera-box moulding. The metal is chiefly seen edge-on as two
    // quiet lines. Both rails follow the same flattened arch and its straight jambs.
    const molding = new T.MeshStandardMaterial({
      color: 0x75483d, metalness: 0.74, roughness: 0.48, envMapIntensity: 0.61
    });
    const mPos = [], mIndex = [];
    function archivolt(rx, ry, bevel) {
      const points = [];
      const spring = 1.22;
      const foot = 0.51;
      const slices = 120;
      // Position strikes the curved portion of the cove at the bottom of each jamb.
      const zAt = y => y >= bend ? -4.34 : -3.20 - Math.sqrt(Math.max(0, bend * bend - (bend - y) ** 2)) + 0.012;
      for (let k = 0; k < 8; k++) {
        const y = foot + k * (spring - foot) / 8;
        points.push([-rx, y, -1, 0]);
      }
      for (let k = 0; k <= slices; k++) {
        const a = Math.PI - Math.PI * k / slices;
        const nx = Math.cos(a) / rx, ny = Math.sin(a) / ry, len = Math.hypot(nx, ny);
        points.push([rx * Math.cos(a), spring + ry * Math.sin(a), nx / len, ny / len]);
      }
      for (let k = 1; k <= 8; k++) {
        const y = spring - k * (spring - foot) / 8;
        points.push([rx, y, 1, 0]);
      }
      const start = mPos.length / 3;
      points.forEach(([x, y, nx, ny], j) => {
        for (const [d, depth] of [[-1, 0], [-0.49, 0.7], [0.23, 0.91], [1, 0]]) {
          mPos.push(x + d * bevel * nx, y + d * bevel * ny, zAt(y) + 0.004 + depth * bevel);
        }
        if (j < points.length - 1) {
          for (let c = 0; c < 3; c++) {
            const a = start + j * 4 + c;
            mIndex.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
          }
        }
      });
    }
    archivolt(3.10, 2.77, 0.035);
    archivolt(3.03, 2.70, 0.011);
    molding.side = T.DoubleSide;
    const arch = new T.Mesh(geometry(mPos, null, mIndex), molding);
    arch.name = 'Aged bronze archivolt';
    room.add(arch);

    // Two gathered silk wings in a single draw. The folds fan out at the floor
    // and trail away from the exhibit with a little asymmetry, like cut velvet.
    const silk = new T.MeshPhysicalMaterial({
      color: 0x580e27, map: dye, normalMap: nap, normalScale: new T.Vector2(0.32, 0.38),
      roughness: 0.68, metalness: 0.075, sheen: 1, sheenColor: 0xb56a86,
      sheenRoughness: 0.55, specularIntensity: 0.36, envMapIntensity: 0.33,
      side: T.DoubleSide
    });
    const drapePositions = [], drapeUvs = [], drapeIndices = [];
    const across = 154, down = 24;
    for (const hand of [-1, 1]) {
      const start = drapePositions.length / 3;
      for (let j = 0; j <= down; j++) {
        const v = j / down;
        const y = v * 9.2;
        for (let i = 0; i <= across; i++) {
          const u = i / across;
          const pull = 0.50 * Math.exp(-((y - 2.45) ** 2) / 3.0) - 0.37 * v;
          const inner = 3.30 + pull + (hand === 1 ? 0.20 : -0.14);
          const x = hand * (inner + u * 5.5);
          const angle = u * 49.8 + 0.47 * Math.sin(u * 10.8 + 0.31 * y) + 0.35 * y * Math.exp(-u * 3) + hand * 0.48;
          const fold = Math.cos(angle) * 0.17 + Math.cos(2 * angle + 0.37) * 0.035;
          const z = -3.53 + fold + 0.30 * u + 0.08 * Math.exp(-y * 2);
          const hem = (0.035 + 0.029 * Math.cos(angle)) * Math.exp(-2.8 * y);
          drapePositions.push(x, y + hem, z);
          drapeUvs.push(u * 4.9, y * 0.92);
          if (i === across || j === down) continue;
          const a = start + j * (across + 1) + i;
          const b = a + across + 1;
          if (hand > 0) drapeIndices.push(a, a + 1, b, a + 1, b + 1, b);
          else drapeIndices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    const wings = new T.Mesh(geometry(drapePositions, drapeUvs, drapeIndices), silk);
    wings.name = 'Opera silk wings';
    wings.receiveShadow = true;
    room.add(wings);

    // The environment is for the curved glass, too: large warm cards give its
    // silhouette weight, and slim cooler cards describe the opposed shoulders.
    const studio = new T.Scene();
    studio.background = new T.Color(0x35252e);
    const cardGeo = new T.PlaneGeometry(1, 1);
    function softbox(x, y, z, width, height, tint, luminance, angle = 0) {
      const material = new T.MeshBasicMaterial({
        color: new T.Color(tint).multiplyScalar(luminance), side: T.DoubleSide, toneMapped: false
      });
      const card = new T.Mesh(cardGeo, material);
      card.position.set(x, y, z);
      card.scale.set(width, height, 1);
      card.lookAt(0, 0.5, 0);
      card.rotateZ(angle);
      studio.add(card);
    }
    softbox(-3.7, 3.0, 3.2, 1.45, 6.8, 0xffe7d5, 4.8, -0.08);
    softbox(-3.6, 1.7, 1.9, 0.18, 5.4, 0xfff0dc, 5.4, -0.08);
    softbox(4.1, 2.3, 0.65, 0.70, 6.3, 0xffddd9, 3.7, 0.10);
    softbox(2.2, 2.8, -4.0, 2.8, 4.3, 0xffc295, 2.6);
    softbox(-2.1, 0.5, -3.2, 1.5, 3, 0xa791c8, 1.35);
    softbox(0, 5.9, 0.2, 4.3, 2.9, 0xfde3c7, 2.1);
    const generator = new T.PMREMGenerator(renderer);
    const reflection = generator.fromScene(studio, 0.055);
    scene.environment = reflection.texture;
    generator.dispose();
    cardGeo.dispose();
    for (const card of studio.children) card.material.dispose();

    room.add(new T.HemisphereLight(0xffe3d3, 0x773d51, 0.61));
    const fill = new T.DirectionalLight(0xf0d9ee, 0.72);
    fill.position.set(4.5, 2.6, 4.6);
    room.add(fill);
    function spotlight(color, intensity, position, target, angle, softness) {
      const light = new T.SpotLight(color, intensity, 30, angle, softness, 2);
      light.position.fromArray(position);
      light.target.position.fromArray(target);
      room.add(light, light.target);
      return light;
    }
    const key = spotlight(0xffe5cf, 158, [-3.85, 5.7, 3.3], [0.2, 0.75, -0.35], 0.74, 0.93);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.35;
    key.shadow.camera.far = 16;
    key.shadow.bias = -0.00014;
    key.shadow.normalBias = 0.009;
    key.shadow.focus = 0.78;
    spotlight(0xffc399, 100, [2.6, 4.5, -2.4], [0.0, 1.0, 0.15], 0.65, 0.96);
    spotlight(0xf6c2ac, 68, [-3.95, 4.7, -0.45], [-0.85, 2.1, -4.35], 0.62, 1);

    return { group: room, environment: reflection };
  }

  window.GolabiiOperaStage = { create };
})();
