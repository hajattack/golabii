# How the home page loads

The home page holds seven 3D scenes in iframes, two videos and a WebGL garden at the bottom. Three rules keep it light.

## 1. Nothing below the fold is fetched early

- The two section videos carry `data-src` (720p) and `data-src-large` (1080p, for wide high-density screens). `script.js` attaches the poster and source when a video is one screen away. The encodes live in `assets/media/`; the original `we.mp4` and `11.mp4` are untouched and no longer referenced.
- Large stills are WebP in `assets/media/`. The waitlist garden creates its WebGL context and fetches its textures only when it is one screen away.

## 2. The homepage opens on the rug

The browser prioritizes the responsive rug poster. On a visible visit at the top of the page, `scenes.js` starts the rug immediately. Section links still use the scene manager's normal queue. The navigation and color controls are available immediately.

Every visit or reload at the top of the homepage plays one pass of roses, crocuses and petals. A single low-priority 15 KB WebP supplies the flowers. The animation starts once the artwork has decoded and the page is visible. It lasts about 1.7 seconds, including a 380 ms fade. The rug loads independently, so a cached rug cannot cut the animation short.

The browser moves groups of flowers using transforms and opacity. The rain accepts no input. Scrolling down, pressing a key or tapping clears it, including during the download. Reduced motion, data saver and links to sections below the rug skip the opening. The separate Join Waitlist effect fetches its full atlas and creates a WebGL canvas only on hover, keyboard focus or touch.

## 3. Only the scenes around the visitor are alive

`scene-manager.js` owns every scene iframe. Each sits in a `.scene-host` on top of a still poster (`assets/posters/<name>-desktop.webp` and `-phone.webp`).

- A scene loads when it is within one screen, one at a time, nearest first (scenes ahead of the scroll direction before scenes behind).
- It fades in over its poster when it posts `{ type: 'golabii-scene-ready' }` to the parent. The rug swaps in immediately on `rug-ready` so the two sets of lettering never overlap. Without a signal the scene is shown 4 s after its document loads.
- It is released (WebGL contexts lost, iframe replaced) when it is more than 2 screens away, 1.5 on phones. `data-keep` / `data-keep-small` on the host override this; the courtyard uses 3 / 2.5 because it takes longest to rebuild.
- At most 3 scenes are alive at once, 2 on phones. When a scene needs room, the least valuable off-screen one gives way.

A released scene starts from its beginning when the visitor returns.

### Adding a scene

1. Wrap the iframe: `<div class="scene-host" data-scene="name"><picture class="scene-poster">…</picture><iframe data-src="scenes/name.html"></iframe></div>`.
2. In the scene, draw one frame even while off screen, then post `golabii-scene-ready`. Wait for the scene's own images and fonts first, and keep pausing its render loop while off screen.
3. Capture its first frame at desktop and phone size for the two posters.
