# Original-art floral opening (archived)

This describes the former homepage intro. For current loading behavior, see [How the home page loads](loading.md).

The homepage now progressively enhances one original floral composition. It no longer requests the procedural `scenes/floral.html` iframe. The historic standalone experiment remains available by direct URL.

`floral-spatial.js` renders five relief meshes using the original artwork, depth estimated offline, and color extended into occluded margins. This is a layered photo scene, not a complete reconstructed 3D garden. It preserves the wordmark plane and bounds camera travel to avoid exposing unsupported views.

The opening is the page's loading buffer (since 2026-11-28; it used to run on a fixed 5.2-second clock). It stays up until the rug hero has drawn its first frame and the artwork below it is decoded: at least 2 seconds, never more than 6, with an immediate Enter button. Replay, and turning on tilt, stay open until Enter or Escape. The rug begins loading as soon as the opening scene has mounted (0.9 seconds at the latest), remains paused behind the opening, and resumes after exit. See `docs/loading.md`. Opening GPU resources are released after the fade, and the canvas is shrunk to 1×1 so its full-screen drawing buffer is handed back. Reduced motion uses the original still and exits after 1.3 seconds.

Mouse movement, touch dragging, and opt-in orientation input drive the view. Desktop rendering is capped at 60fps/1.8 million pixels; mobile at 30fps/1 million pixels. These are ceilings, not measured device guarantees. The two image sets total approximately 603KiB desktop or 392KiB mobile for color layers, plus the depth maps and 327KiB original poster. No browser AI model or third-party rendering library is required.

Validation on 2026-11-17: local Chromium desktop and emulated phone rendering; pointer and touch parallax; tilt-permission denial; reduced motion without layer requests; failed WebGL and context loss; fixed automatic exit; skip/replay/Escape; keyboard focus return; scroll lock; GPU disposal; no old floral iframe requests; actual rug ready after automatic opening exit; zero uncaught JavaScript errors. Physical-device motion and Safari were not tested.
