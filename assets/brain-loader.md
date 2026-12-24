# Brain loader asset

`brain-loader.png` is an original transparent PNG made with the built-in
imagegen tool for NeuroClarity's mobile loading indicators. The final version
uses the app's muted gold palette; existing logo and app icon assets are unchanged.

Final generation prompt:

> One small flat vector-style brain icon for a medical app loader. Front/top view with two symmetrical hemispheres and a few bold rounded curved folds. SINGLE SOLID INK COLOR: muted warm gold #A17B32. Clean simple outline glyph, even thick rounded strokes, perfectly smooth edges, no fills between strokes. Centered on a square canvas with generous empty margins. Genuinely TRANSPARENT background and transparent gaps between every stroke. No gradient, no glow, no lighting, no shadow, no texture, no decoration, no text, no other objects. Should read clearly at 24 pixels.

`src/ui/BrainLoader.jsx` renders the image at the required UI size and animates
only its scale and surrounding halo. Reduce Motion keeps it static. AppState
pauses the animation when the app is inactive; unmounting stops the loop and
removes the accessibility/visibility listeners. Compact action indicators inherit
their button's busy announcement instead of adding a second accessibility item.
