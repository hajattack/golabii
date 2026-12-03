/* The opening reuses the waitlist parade's rose, crocus and saffron artwork.
   The packed flowers overlap across the entire viewport at the handoff.
   Their loose outer edges form both the leading shower and the trailing petals. */
(() => {
  'use strict';

  const ENTER_MS = 720;
  const PEAK_MS = 150;
  const POSTER_GRACE_MS = 360;
  const MAX_PEAK_MS = 900;
  const EXIT_MS = 660;
  const STRIDE = 18;
  const TAU = Math.PI * 2;
  const atlasWidth = 1536, atlasHeight = 1100;
  const looseArt = [
    [1358, 582, 142, 172], [1206, 776, 172, 150], [102, 776, 154, 172],
    [432, 776, 144, 172], [578, 776, 135, 172], [715, 776, 141, 172],
    [1380, 776, 74, 150], [1456, 776, 44, 150]
  ];

  function makeField(width, height) {
    let seed = 76123;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const between = (min, max) => min + random() * (max - min);
    const spacing = Math.max(36, Math.min(64, Math.min(width, height) * 0.068),
      Math.sqrt(width * height / 330));
    const rowStart = Math.floor(-0.18 * height / spacing) - 1;
    const rowEnd = Math.ceil(1.18 * height / spacing) + 1;
    const columns = Math.ceil(width / spacing);
    const sprites = [];
    let start = 0, end = 0;

    function add(x, y, size, core, head, order) {
      let cell, next, palette;
      if (head) {
        const rose = random() < 0.66;
        // Use the frontal three-quarter views for the opaque heart of the fall.
        const view = Math.floor(random() * (core ? 4 : 6));
        const row = (rose ? 0 : 388) + (random() < 0.5 ? 0 : 194);
        cell = [194 * view, row, 192, 192];
        next = [194 * (view + 1), row];
        palette = rose ? Math.floor(random() * 3) : -1;
      } else {
        const index = Math.floor(random() * looseArt.length);
        cell = looseArt[index];
        next = cell;
        palette = index < 3 ? Math.floor(random() * 3) : -1;
      }
      const w = size * cell[2] / cell[3];
      const phase = random() * TAU;
      const spin = (random() < 0.5 ? -1 : 1) * (core ? between(0.25, 0.74) : between(1.0, 3.8));
      const drift = spacing * (core ? 0.037 : between(0.14, 0.43));
      const speed = core ? 1 : between(0.91, 1.12);
      const light = between(core ? 0.71 : 0.86, core ? 1.01 : 1.09);
      // Include rotation and wind so the first and last frames are really clear.
      const extent = Math.hypot(w, size) * 0.5 + 2 * drift + 2;
      start = Math.min(start, -(y + extent) / (height * speed));
      end = Math.max(end, (height - y + extent) / (height * speed));
      sprites.push({ order, values: [
        x, y, w, size,
        (cell[0] + 0.5) / atlasWidth, (cell[1] + 0.5) / atlasHeight,
        (cell[2] - 1) / atlasWidth, (cell[3] - 1) / atlasHeight,
        (next[0] + 0.5) / atlasWidth, (next[1] + 0.5) / atlasHeight,
        phase, spin, drift, speed,
        palette, core ? 1 : 0, head ? 1 : 0, light
      ] });
    }

    for (let col = -1; col <= columns; col++) {
      const x = (col + 0.5) * spacing;
      const wave = (0.045 * Math.sin(col * 0.79) + 0.035 * Math.sin(col * 1.61 + 1.1)) * height;
      const stagger = wave + between(-0.36, 0.36) * spacing;
      for (let row = rowStart; row <= rowEnd; row++) {
        const cx = x + between(-0.045, 0.045) * spacing;
        const cy = (row + between(-0.05, 0.05)) * spacing + stagger;
        // Each frontal flower has an opaque centre of radius at least 0.855 cells.
        // Even with maximum drift, any point is within 0.82 cells of a centre.
        add(cx, cy, between(2.85, 3.17) * spacing, true, true, random());
        if (random() < 0.17) {
          add(x + between(-0.5, 0.5) * spacing, cy, between(0.24, 0.83) * spacing,
            false, false, 1 + random());
        }
      }
      for (const side of [-1, 1]) {
        const edge = (side < 0 ? rowStart : rowEnd) * spacing + stagger;
        for (let n = 0; n < 13; n++) {
          const distance = random() ** 2;
          const cy = edge + side * distance * height * 0.52;
          const cx = x + between(-0.62, 0.62) * spacing;
          const head = random() < 0.53 - distance * 0.27;
          const size = spacing * (head ? between(0.80, 2.15) : between(0.24, 0.93));
          add(cx, cy, size, false, head, 1 + random());
        }
      }
    }

    // Paint back to front once. Only uniforms change during the animation.
    sprites.sort((a, b) => a.order - b.order);
    const data = new Float32Array(sprites.length * STRIDE);
    sprites.forEach((sprite, index) => data.set(sprite.values, index * STRIDE));
    return { data, count: sprites.length, start, end };
  }
  const vertexSource = `#version 300 es
    precision highp float;
    precision highp int;
    layout(location=0) in vec2 corner;
    layout(location=1) in vec4 placement;
    layout(location=2) in vec4 atlasCell;
    layout(location=3) in vec2 nextCell;
    layout(location=4) in vec4 motion;
    layout(location=5) in vec4 art;
    uniform vec2 viewport, wind;
    uniform float seconds, travel;
    out vec2 uv, uvNext, local;
    flat out int palette;
    flat out vec4 look;

    void main() {
      local = corner - 0.5;
      float phase = motion.x + seconds * motion.y;
      float turn = motion.x + 0.55 * seconds * motion.y;
      vec2 centre = placement.xy;
      centre.y += travel * viewport.y * motion.w;
      centre += motion.z * vec2(sin(phase), 0.38 * cos(phase));
      centre += motion.z * wind * (1.0 - art.y);
      vec2 halfTurn = local * placement.zw;
      if (art.z < 0.5) halfTurn.x *= 0.42 + 0.58 * abs(cos(phase));
      float c = cos(turn), s = sin(turn);
      vec2 pixel = centre + mat2(c, s, -s, c) * halfTurn;
      gl_Position = vec4(pixel / viewport * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
      uv = atlasCell.xy + corner * atlasCell.zw;
      uvNext = nextCell + corner * atlasCell.zw;
      palette = int(art.x);
      look = vec4(art.y, art.z, art.w, 0.5 + 0.5 * sin(phase));
    }`;

  const fragmentSource = `#version 300 es
    precision highp float;
    precision highp int;
    uniform sampler2D atlas;
    uniform vec3 rose[9];
    in vec2 uv, uvNext, local;
    flat in int palette;
    flat in vec4 look;
    out vec4 outputColor;

    void main() {
      vec4 art = texture(atlas, uv);
      if (look.y > 0.5) art = mix(art, texture(atlas, uvNext), look.w);
      float alpha = max(art.a, look.x * (1.0 - smoothstep(0.30, 0.33, length(local))));
      if (alpha < 0.004) discard;
      vec3 color = art.rgb / max(art.a, 0.004);
      if (palette >= 0) {
        int i = palette * 3;
        float shade = clamp(color.r, 0.0, 1.0);
        color = shade < 0.5 ? mix(rose[i], rose[i+1], 2.0 * shade)
                            : mix(rose[i+1], rose[i+2], 2.0 * shade - 1.0);
      } else {
        color = mix(vec3(0.15, 0.045, 0.17), color * vec3(1.04, 0.91, 0.98), smoothstep(0.0, 0.12, art.a));
      }
      outputColor = vec4(color * look.z * alpha, alpha);
    }`;

  function prepareRenderer(gl, image) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Flower shader failed to link');
    }
    gl.useProgram(program);
    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const instances = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    const attributes = [[4, 0], [4, 4], [2, 8], [4, 10], [4, 14]];
    attributes.forEach(([size, offset], index) => {
      const location = index + 1;
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
      gl.vertexAttribDivisor(location, 1);
    });

    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const uniform = name => gl.getUniformLocation(program, name);
    const viewport = uniform('viewport'), time = uniform('seconds');
    const offset = uniform('travel'), wind = uniform('wind');
    gl.uniform1i(uniform('atlas'), 0);
    const colors = [0x220710, 0x7f1731, 0xd65265, 0x190812, 0x64162e, 0xb94661,
      0x27090f, 0x922035, 0xe16b73];
    gl.uniform3fv(uniform('rose[0]'), new Float32Array(colors.flatMap(rgb =>
      [rgb >> 16, (rgb >> 8) & 255, rgb & 255].map(value => value / 255))));

    return {
      setField(field, width, height) {
        gl.bufferData(gl.ARRAY_BUFFER, field.data, gl.STATIC_DRAW);
        gl.uniform2f(viewport, width, height);
      },
      draw(count, seconds, travel, windX, windY) {
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(time, seconds);
        gl.uniform1f(offset, travel);
        gl.uniform2f(wind, windX, windY);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
    };
  }

  const opening = window.golabiiOpening;
  if (!opening) return;
  const { image, finish } = opening;
  const root = document.documentElement;
  let host, canvas, gl, renderer, field, observer, hero, poster;
  let heroReady = false, decodedPoster = '', stopped = false;
  let width = 0, height = 0, resizeNeeded = true, quality = 1;
  let windX = 0, windY = 0, targetX = 0, targetY = 0;
  let stage = 'enter', firstAt, coveredAt, exitAt, exitFrom;
  let lastAt, slowFrames = 0, raf = 0;
  const assetTimer = setTimeout(finish, 1000);
  const compact = matchMedia('(pointer: coarse)').matches;
  const pixelBudget = compact ? 800000 : 1200000;

  function checkPoster() {
    if (!poster?.complete || !poster.naturalWidth) return;
    const src = poster.currentSrc || poster.src;
    if (poster.decode) {
      poster.decode().then(() => { if (!stopped) decodedPoster = src; }, () => {});
    } else {
      decodedPoster = src;
    }
  }
  function markHero() { heroReady = true; }
  function watchHero() {
    hero = document.querySelector('.scene-host[data-scene="rug"]');
    if (!hero) { heroReady = true; return; }
    hero.addEventListener('scene:ready', markHero, { once: true });
    const scenes = window.GolabiiScenes;
    heroReady = hero.classList.contains('is-live') || scenes?.state('rug') === 'live';
    poster = hero.querySelector('.scene-poster img');
    poster?.addEventListener('load', checkPoster);
    checkPoster();
    // Give the first visible scene a head start on the rest of the scene queue.
    if (scenes?.state('rug') === 'idle') {
      const rect = hero.getBoundingClientRect();
      if (rect.top < innerHeight && rect.bottom > 0) scenes.load('rug');
    }
  }
  function markResize() { resizeNeeded = true; }
  function pointer(event) {
    targetX = Math.max(-1, Math.min(1, 2 * event.clientX / width - 1));
    targetY = Math.max(-1, Math.min(1, 2 * event.clientY / height - 1)) * 0.35;
  }
  function sizeSurface() {
    const scale = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(pixelBudget / (width * height))) * quality;
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    gl.viewport(0, 0, w, h);
  }
  function resize() {
    resizeNeeded = false;
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    if (w === width && h === height) return;
    width = w; height = h;
    field = makeField(w, h);
    renderer.setField(field, w, h);
    sizeSurface();
  }

  function frame(now) {
    if (stopped) return;
    if (resizeNeeded) resize();
    if (firstAt === undefined) firstAt = now;
    const delta = lastAt === undefined ? 0 : now - lastAt;
    lastAt = now;
    if (quality === 1) {
      slowFrames = delta > 33 ? slowFrames + 1 : 0;
      if (slowFrames >= 4) { quality = 0.73; sizeSurface(); }
    }
    const follow = 1 - Math.exp(-delta / 95);
    windX += (targetX - windX) * follow;
    windY += (targetY - windY) * follow;
    const elapsed = now - firstAt;
    let travel;
    if (stage === 'enter') {
      const p = Math.min(1, elapsed / ENTER_MS);
      travel = -0.035 + (field.start + 0.035) * (1 - p) ** 1.45;
      if (p === 1) { stage = 'covered'; coveredAt = now; }
    } else if (stage === 'covered') {
      const hold = now - coveredAt;
      travel = -0.035 + 0.07 * (1 - Math.exp(-hold / 235));
      const posterReady = !!decodedPoster && decodedPoster === (poster?.currentSrc || poster?.src);
      const needExit = hold >= MAX_PEAK_MS || now + EXIT_MS + 80 >= opening.deadlineAt;
      if (hold >= PEAK_MS && (heroReady || (posterReady && hold >= POSTER_GRACE_MS) || needExit)) {
        // A full flower frame has already been presented. This is the only
        // normal handoff: reveal the actual page behind that opaque frame.
        root.classList.add('gpb-revealing');
        stage = 'exit';
        exitAt = now;
        exitFrom = travel;
      }
    } else {
      const p = Math.min(1, (now - exitAt) / EXIT_MS);
      if (p === 1) { finish(); return; }
      travel = exitFrom + (field.end - exitFrom) * p * (0.54 + 0.46 * p);
    }
    renderer.draw(field.count, elapsed / 1000, travel, windX, windY);
    raf = requestAnimationFrame(frame);
  }

  function lostContext(event) { event.preventDefault(); finish(); }
  function cleanup() {
    stopped = true;
    cancelAnimationFrame(raf);
    clearTimeout(assetTimer);
    document.removeEventListener('DOMContentLoaded', onDom);
    window.removeEventListener('resize', markResize);
    window.removeEventListener('pointermove', pointer);
    observer?.disconnect();
    hero?.removeEventListener('scene:ready', markHero);
    poster?.removeEventListener('load', checkPoster);
    canvas?.removeEventListener('webglcontextlost', lostContext);
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  window.addEventListener('golabii:bloomed', cleanup, { once: true });

  let imageReady = false;
  function start() {
    if (!host || !imageReady || stopped || canvas) return;
    clearTimeout(assetTimer);
    // On a very late boot, leave the page visible instead of starting half a fall.
    if (performance.now() + ENTER_MS + PEAK_MS + EXIT_MS + 120 >= opening.deadlineAt) {
      finish();
      return;
    }
    try {
      canvas = document.createElement('canvas');
      gl = canvas.getContext('webgl2', {
        alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true,
        powerPreference: 'low-power'
      });
      if (!gl) { finish(); return; }
      canvas.addEventListener('webglcontextlost', lostContext);
      renderer = prepareRenderer(gl, image);
      host.append(canvas);
      resize();
      if (window.ResizeObserver) {
        observer = new ResizeObserver(markResize);
        observer.observe(host);
      }
      window.addEventListener('resize', markResize);
      window.addEventListener('pointermove', pointer, { passive: true });
      raf = requestAnimationFrame(frame);
    } catch (error) {
      console.warn('Golabii flower opening skipped:', error);
      finish();
    }
  }
  function onDom() {
    if (stopped) return;
    watchHero();
    host = document.getElementById('gpBurst');
    if (!host) { finish(); return; }
    start();
  }
  if (document.readyState === 'loading') {
    host = document.getElementById('gpBurst');
    document.addEventListener('DOMContentLoaded', onDom, { once: true });
  } else {
    onDom();
  }
  const decoded = image.decode ? image.decode() : new Promise((resolve, reject) => {
    if (image.complete) { if (image.naturalWidth) resolve(); else reject(); }
    else { image.onload = resolve; image.onerror = reject; }
  });
  decoded.then(() => {
    clearTimeout(assetTimer);
    imageReady = true;
    start();
  }, finish);
})();
