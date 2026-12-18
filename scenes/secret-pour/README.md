# The Secret Pour

Serve the Golabii site root with a static web server and open /#secret. The standalone scene is at /scenes/secret-pour/index.html. No build step or external script is needed.

## How the scene works

- The two flower images are lit and rendered in Blender. To replace the plates, export the cameras to WebP using bouquets.webp for landscape and pair.webp for portrait. The stills in assets/posters show the dry glass. The fallback images show the completed pour.
- film.js lays out the original Fraunces and Gloock vector paths from glyphs.js. It computes a distance field for the optical boundary and identifies enclosed letter openings. transport.js runs this work in a worker when available.
- hydraulics.js advances a depth-averaged fluid model on a staggered grid at 210 fixed steps per simulated second. One pass moves the face velocities under gravity, drag and pressure. The second exchanges volume between open neighbouring cells and tracks the thin layer adhering to the glass. A continuous layer enters along the top edge. Thicker streams start at different times, overtake that layer and spread. Adjust inlet to change their positions, widths and rates.
- The letter strokes block ordinary flow from the first step. Pressure redirects liquid toward the sides. A small overflow model transfers liquid over the crown into an enclosed opening when depth builds up. Dry strokes remain clear. The flow is two-dimensional with simulated thickness. The glass relief affects the optics only.
- optics.js caches the pressed square glass blocks, filters fluid depth, then shades the sloping liquid with refraction, saffron absorption, backlight, tiny air bubbles and contact shadows. The letter outlines never appear as a separate layer of text.
- The sway.webp and sway-phone.webp maps store flexibility, timing and leaf motion projected from the Blender cameras. The glass pass saves refraction, blur and transmission. The final shader uses these values to move blooms and foliage behind stationary glass. The breeze fades in over 0.72 seconds and settles between 5.65 and 8.6 seconds.
- window.js coordinates the WebGL 2 passes. When 35 percent of the frame is visible, the 12-second sequence begins with up to 140 milliseconds of dry glass. Initial loading can consume that hold. A slow network or graphics startup can delay the first visible drops. Hidden tabs and scenes below 35 percent visibility pause. Replay clears the liquid. Reduced motion shows the completed frame. A WebP still covers browsers without WebGL 2 or a floating-point render target.

## Review

Open the standalone scene URL with #still-at0 for dry glass, #still-at0.45 for the continuous edge, #still-at1.6 for the leading drips, #still-at4 for flow around the letters or #still-at12 for the final pane. Letter contact varies with viewport shape. Reload without a hash to play, then use Replay for a fresh pour.
