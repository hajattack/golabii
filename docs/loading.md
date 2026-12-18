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

Most released scenes restart when the visitor returns. Pure Distillate remembers cleared glass for the current tab.

### Adding a scene

1. Wrap the iframe: `<div class="scene-host" data-scene="name"><picture class="scene-poster">…</picture><iframe data-src="scenes/name.html"></iframe></div>`.
2. In the scene, draw one frame even while off screen, then post `golabii-scene-ready`. Wait for the scene's own images and fonts first, and keep pausing its render loop while off screen.
3. Capture its first frame at desktop and phone size for the two posters.

### Pure Distillate

The section at `/#pure-distillate` sits between the pomegranate and Secret Pour. The page picks the landscape or portrait pair of silent 7.9-second loops. Each has a matching WebP fallback. The demonstration takes 2.05 seconds and the mist lifts over 0.74 seconds. Both films start at 57.5% speed so the glass clears at full bloom. An early swipe advances the flowers during the lift. Then the clear film plays at normal speed through bloom, fall and a quick return to flower.

Each film has 190 frames at 24 frames per second. Full bloom ends 0.6 seconds earlier than in the 180-frame version. All the petals rest together for 24 frames, with the camera and lighting still moving. On return visits and when opening a portrait, playback starts 43 frames into the loop to bring the fall forward by about 1.8 seconds. Selecting a bouquet pauses the overview and loads only that flower’s 7.9-second portrait. The previous and next controls switch the notes and the film together. Pause and enlarge work on the same video, so changing the size keeps its place. Escape closes the enlarged view first, then the notes. Closing the notes releases the portrait and resumes the overview if it was playing. The player pauses out of view. Reduced motion and data saver show the portrait still until the visitor chooses play.

On the homepage the glass clears after the example swipe. Visitors can also drag sideways, tap the glass or use C. The replay arrow or R restores the mist. Vertical swipes scroll the page. Reduced motion starts on a still of all four bouquets in full bloom.

`Names.webp` contains one column per bouquet in display order. The English and Persian names rise through nine heights of gold relief. The surface rises, presses briefly past its resting height and settles. Hover and keyboard focus lift it again. `relief.js` positions the English and Persian names midway between the stems and the bottom of the visible section, including when the film is cropped. The touch areas follow the labels.

### Petals, Water and Bloom

The three scenes share one slot after the student communities map. The section link is `/#petals-water-bloom`. The player also runs directly at `/scenes/petals-water-bloom/` with fragments `#petals`, `#water` and `#bloom`.

The embedded player opens on the airborne lettering to match the poster. Its observer pauses playback and sound outside the viewport. A drag starting on the bottle pours, while a swipe on the surrounding ground scrolls the homepage.

The player uses a baked 3D trajectory (`flight.bin`), a flower atlas (`petals.webp`) and rendered glass layers (`bottle.webp`). The WebGL and Canvas renderers share the same geometry and droplet velocities.
