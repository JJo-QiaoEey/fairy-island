Fairy-DSH attribution
=====================

This project includes an adapted version of the Fairy eye geometry and idle
animation parameters from Fairy-DSH.

Upstream:
  Source:   https://github.com/Chengzhibense/Fairy-DSH
  Commit:   d639887a386b0de6fef2e61c97dc268631854591
  Source dir: fairy-visual/dsh-fairy-visual/src/client/
  Copyright 2026 Chengzhibense.
  License:  Apache License, Version 2.0 (see Apache-2.0.txt)

Adapted here:
  - renderer/app.js: FAIRY_EYE_SVG (mascot-geometry.js / mascot-eye-svg.js
    geometry, gradients, colors and eye layering). Converted to a standalone
    inline SVG; added a padded canvas, offline animation anchors and a separate
    contrast edge.
  - renderer/style.css: idle breathing amplitudes/phase leads, 12s outer-ring
    rotation, blink/glance/lid timings, scanline and done-state timing adapted
    from mascot-style.js / mascot-runtime.js.
  - The island's boot sequence, layout, quick controls, app launcher,
    taskbar guard and all other UI are original to Fairy Island.

The adapted visual output is covered by the same Apache-2.0 attribution.
Fairy, Zenless Zone Zero and H.D.D belong to their respective rights holders.
This is an unofficial, non-commercial desktop customization and is not
affiliated with or endorsed by miHoYo / HoYoverse.
