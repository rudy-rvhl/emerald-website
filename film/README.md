# The film

The home page is a single scroll-driven camera move through Montreal (Mount Royal at dawn → downtown → the corner office → Old Montreal → Old Port → night).

**Status (Nov 27, 2026): the generated film is live.** `film/emerald-film.mp4` is the 30-second cut; `film/frames/` is the scroll-scrubbed frame sequence the site plays.

It ships in two forms:

1. **Real-time 3D city (fallback).** Used automatically if `film/frames/` is removed. `src/film/` is a Three.js scene of Montreal and its landmarks (the Mount Royal cross, Kondiaronk Belvedere, Place Ville Marie and its beacon, 1000 De La Gauchetière, Notre-Dame Basilica, Bonsecours Market, the Clock Tower, Habitat 67, the Jacques Cartier Bridge, the Olympic Stadium). Scroll position drives the camera and the time of day.
2. **Cinema Studio film (drop-in).** Generate the six clips described in `shots.json` with Higgsfield Cinema Studio 3.0 (16:9, 8 s, no audio, each clip starting on the previous clip's last frame), save them as `film/clips/01.mp4 … 06.mp4`, then:

   ```bash
   bash scripts/extract-frames.sh && npm run build
   ```

   The build detects `film/frames/manifest.json` and the site switches to the Apple-style canvas frame sequence automatically. The text beats keep their scroll positions, so match each clip to its chapter.

Six 8-second 1080p Cinema Studio 3.0 clips cost about 104 credits each (quoted November 2026).

## How the live film was made (Fal.ai, via the media-gen skill)

1. **Seven keyframes** with Nano Banana Pro (`fal-ai/nano-banana-pro`, 2K, ~$0.15 each): `film/keyframes/k0…k6.jpg`
   (k0 Mount Royal dawn · k1 downtown · k2 the man at the office window · k3 over his shoulder, made with
   `fal-ai/nano-banana-pro/edit` using k2 as the reference so he stays the same man · k4 Place d'Armes / Notre-Dame ·
   k5 Old Port golden hour · k6 Montreal at night).
2. **Six clips** with Kling O1 first/last-frame (`fal-ai/kling-video/o1/image-to-video`, 5 s, $0.112/s = $3.36 total):
   clip N starts on keyframe N-1 and ends on keyframe N, so the cut is one continuous camera move.
3. `bash scripts/extract-frames.sh` stitches the clips (dropping each shared boundary frame), writes `film/frames/`
   (12 fps, 1280 px WebP) and `film/emerald-film.mp4`.

Every prompt and request id is recorded in `film/generation-log.jsonl`. To regenerate a shot:

```bash
python3 scripts/fal_gen.py video --model fal-ai/kling-video/o1/image-to-video \
  --start film/keyframes/k2.jpg --end film/keyframes/k3.jpg --duration 5 \
  --prompt "…" --out film/clips/03.mp4
bash scripts/extract-frames.sh && npm run build
```

`fal_gen.py` reads `FAL_KEY` from the environment (in the cloud session the network proxy injects the saved key).
The raw clips (`film/clips/`, ~130 MB) and full-size PNG keyframes are not committed.
