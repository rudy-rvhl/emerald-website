#!/usr/bin/env bash
# Turns the generated Cinema Studio clips into the scroll-scrubbed frame sequence.
#   1. Put the six clips in film/clips/ named 01.mp4 … 06.mp4 (order of film/shots.json)
#   2. bash scripts/extract-frames.sh        (needs ffmpeg with libwebp)
#   3. npm run build                         (the site switches from the real-time 3D city to the film)
set -euo pipefail
cd "$(dirname "$0")/.."
FPS="${FPS:-12}"; WIDTH="${WIDTH:-1280}"; QUALITY="${QUALITY:-70}"
shopt -s nullglob
clips=(film/clips/*.mp4)
[ ${#clips[@]} -gt 0 ] || { echo "No clips in film/clips/"; exit 1; }
rm -rf film/frames && mkdir -p film/frames
# consecutive clips share a boundary frame (clip N ends on the keyframe clip N+1 starts on): drop the duplicate
list=$(mktemp); last=$((${#clips[@]} - 1))
for i in "${!clips[@]}"; do
  c="${clips[$i]}"; echo "file '$PWD/$c'" >> "$list"
  if [ "$i" -lt "$last" ]; then
    d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$c")
    echo "outpoint $(python3 -c "print(round($d - 1/24 - 0.001, 3))")" >> "$list"
  fi
done
ffmpeg -loglevel error -y -f concat -safe 0 -i "$list" -vf "fps=${FPS},scale=${WIDTH}:-2:flags=lanczos" -c:v libwebp -quality "$QUALITY" film/frames/frame_%04d.webp
# a watchable MP4 of the whole film
ffmpeg -loglevel error -y -f concat -safe 0 -i "$list" -an -vf "scale=1920:-2" -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -movflags +faststart film/emerald-film.mp4
rm -f "$list"
count=$(ls film/frames/*.webp | wc -l)
printf '{ "count": %d, "path": "/film/frame_", "pad": 4, "ext": "webp", "fps": %d }\n' "$count" "$FPS" > film/frames/manifest.json
echo "Extracted $count frames -> film/frames/ (manifest.json written)"
