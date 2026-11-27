# The film

The home page is a single scroll-driven camera move through Montreal (Mount Royal at dawn → downtown → the corner office → Old Montreal → Old Port → night).

It ships in two forms:

1. **Real-time 3D city (default, live now).** `src/film/` is a Three.js scene of Montreal and its landmarks (the Mount Royal cross, Kondiaronk Belvedere, Place Ville Marie and its beacon, 1000 De La Gauchetière, Notre-Dame Basilica, Bonsecours Market, the Clock Tower, Habitat 67, the Jacques Cartier Bridge, the Olympic Stadium). Scroll position drives the camera and the time of day.
2. **Cinema Studio film (drop-in).** Generate the six clips described in `shots.json` with Higgsfield Cinema Studio 3.0 (16:9, 8 s, no audio, each clip starting on the previous clip's last frame), save them as `film/clips/01.mp4 … 06.mp4`, then:

   ```bash
   bash scripts/extract-frames.sh && npm run build
   ```

   The build detects `film/frames/manifest.json` and the site switches to the Apple-style canvas frame sequence automatically. The text beats keep their scroll positions, so match each clip to its chapter.

Six 8-second 1080p Cinema Studio 3.0 clips cost about 104 credits each (quoted November 2026).
