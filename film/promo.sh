#!/bin/sh
# The film for elsewhere, in every shape, with its sound:  sh film/promo.sh <folder> [out|wall] [language]
# Only some shapes: SHAPES='square:540x540' sh film/promo.sh …
# Needs `npx vite --port 4190` beside it. The words are in promo-words.ts, the order of things in promo-cut.ts.
set -e
cd "$(dirname "$0")/.."
to=$1 cut=${2:-out} lang=${3:-en}
raw=$(mktemp -d)
trap 'rm -rf "$raw"' EXIT
mkdir -p "$to"
node film/sound.mjs "$cut" "$raw/sound.wav"
for shape in ${SHAPES:-tall:540x960 square:540x540 wide:960x540}; do
  name="$to/eclipse-spot-$cut-${shape%:*}-$lang.mp4"
  node film/render.mjs "promo.html?cut=$cut&lang=$lang" "${shape#*:}@2" "$raw/film.mkv"
  ffmpeg -v error -y -i "$raw/film.mkv" -i "$raw/sound.wav" \
    -vf 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p' -c:v libx264 -preset slow -crf 17 -profile:v high \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
    -c:a aac -b:a 192k -shortest -movflags +faststart "$name"
  rm "$raw/film.mkv"
  ls -l "$name"
done
