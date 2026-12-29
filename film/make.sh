#!/bin/sh
# Makes the short films of the opening window, tall for phones and wide for the rest, and one picture out of each.
# Needs `npx vite --port 4190` beside it, Chrome and ffmpeg. The big files in between go away again.
# Not film/vite.config.ts: that one draws the ground for the other film, with rock where the site has none.
set -e
cd "$(dirname "$0")/.."
raw=$(mktemp -d)
mkdir -p src/film
for story in ${1:-total ring}; do
  for cut in tall:360x450@2 wide:640x400@2; do
    name=$story-${cut%%:*}
    node film/render.mjs "intro.html?story=$story" "${cut#*:}" "$raw/$name.mkv"
    # The street, frames 388 to 479, is a render with every leaf in it, the rest is drawn: half the data looks the same there.
    ffmpeg -v error -y -i "$raw/$name.mkv" -an -c:v libx264 -preset veryslow -tune animation -crf 24 \
      -x264-params zones=388,479,b=0.5 \
      -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p \
      -colorspace bt709 -color_primaries bt709 -color_trc iec61966-2-1 \
      -movflags +faststart "src/film/$name.mp4"
    ffmpeg -v error -y -ss 10.8 -i "$raw/$name.mkv" -frames:v 1 -q:v 5 -update 1 "src/film/$name.jpg"
    rm "$raw/$name.mkv"
  done
done
rmdir "$raw"
ls -l src/film
