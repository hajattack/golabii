# How the home page loads

The home page holds eight interactive scenes in iframes, two videos and a WebGL garden at the bottom. Three rules keep it light.

## 1. Nothing below the fold is fetched early

- The two section videos carry `data-src` (720p) and `data-src-large` (1080p, for wide high-density screens). `script.js` attaches the poster and source when a video is one screen away. The encodes live in `assets/media/`; the original `we.mp4` and `11.mp4` are untouched and no longer referenced.
- Large stills are WebP in `assets/media/`. The waitlist garden creates its WebGL context and fetches its textures only when it is one screen away.

## 2. The rug loads behind the flower opening

The browser preloads the responsive rug poster. On a normal homepage visit or reload, `saffron-burst.js` runs the original rose and crocus waterfall over white. Moving the pointer or tapping does not affect it. The scene manager loads the rug in parallel. At peak flower coverage the white background fades and scrolling resumes. The remaining flowers fall over the rug.

The opening uses the original `flora.webp` texture and releases its WebGL context after the fade. It skips hidden pages, section links, reduced motion, data saver and browsers without WebGL 2. Escape dismisses it. The separate Join Waitlist animation only starts on hover, keyboard focus or touch.

## 3. Only the scenes around the visitor are alive

`scene-manager.js` owns every scene iframe. Each sits in a `.scene-host` on top of a still poster (`assets/posters/<name>-desktop.webp` and `-phone.webp`).

- A scene loads when it is within one screen, one at a time, nearest first (scenes ahead of the scroll direction before scenes behind).
- It fades in over its poster when it posts `{ type: 'golabii-scene-ready' }` to the parent (the rug posts `rug-ready`). Without a signal it is shown 4 s after its document loads.
- It is released (WebGL contexts lost, iframe replaced) when it is more than 2 screens away, 1.5 on phones. `data-keep` / `data-keep-small` on the host override this; the courtyard uses 3 / 2.5 because it takes longest to rebuild.
- At most 3 scenes are alive at once, 2 on phones. When a scene needs room, the least valuable off-screen one gives way.

A released scene starts from its beginning when the visitor returns.

### Adding a scene

1. Wrap the iframe: `<div class="scene-host" data-scene="name"><picture class="scene-poster">…</picture><iframe data-src="scenes/name.html"></iframe></div>`.
2. In the scene, draw one frame even while off screen, then post `golabii-scene-ready`. Wait for the scene's own images and fonts first, and keep pausing its render loop while off screen.
3. Capture its first frame at desktop and phone size for the two posters.

### Petals, Water and Bloom

The three scenes share one slot after the Botanical Garden. The section link is `/#petals-water-bloom`. The player also runs directly at `/scenes/petals-water-bloom/` with fragments `#petals`, `#water` and `#bloom`.

The embedded player opens on the airborne lettering to match the poster. Its observer pauses playback and sound outside the viewport. A drag starting on the bottle pours, while a swipe on the surrounding ground scrolls the homepage.

The player uses a baked 3D trajectory (`flight.bin`), a flower atlas (`petals.webp`) and rendered glass layers (`bottle.webp`). The WebGL and Canvas renderers share the same geometry and droplet velocities.
