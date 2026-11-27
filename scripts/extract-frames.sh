#!/usr/bin/env bash
# Turns the generated Cinema Studio clips into the scroll-scrubbed frame sequence.
#   1. Put the six clips in film/clips/ named 01.mp4 … 06.mp4 (order of film/shots.json)
#   2. bash scripts/extract-frames.sh        (needs ffmpeg with libwebp)
#   3. npm run build                         (the site switches from the real-time 3D city to the film)
set -euo pipefail
cd "$(dirname "$0")/.."
FPS="${FPS:-12}"; WIDTH="${WIDTH:-1600}"; QUALITY="${QUALITY:-72}"
shopt -s nullglob
clips=(film/clips/*.mp4)
[ ${#clips[@]} -gt 0 ] || { echo "No clips in film/clips/"; exit 1; }
rm -rf film/frames && mkdir -p film/frames
list=$(mktemp); for c in "${clips[@]}"; do echo "file '$PWD/$c'" >> "$list"; done
ffmpeg -loglevel error -y -f concat -safe 0 -i "$list" -vf "fps=${FPS},scale=${WIDTH}:-2:flags=lanczos" -c:v libwebp -quality "$QUALITY" film/frames/frame_%04d.webp
rm -f "$list"
count=$(ls film/frames/*.webp | wc -l)
printf '{ "count": %d, "path": "/film/frame_", "pad": 4, "ext": "webp", "fps": %d }\n' "$count" "$FPS" > film/frames/manifest.json
echo "Extracted $count frames -> film/frames/ (manifest.json written)"
