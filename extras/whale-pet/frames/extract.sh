#!/usr/bin/env bash
# Turns the dsh-whale-girl-pet clips (https://github.com/yanzwzz/dsh-whale-girl-pet, MIT) into PNG frames and Animations.zip.
# Same output as extract.ps1. Needs ffmpeg built with libvpx (Homebrew's is fine).
# Usage: ./extract.sh <dsh-whale-girl-pet folder> [frames folder]   (FFMPEG=/path/to/ffmpeg to override)
set -euo pipefail
SRC=${1:?usage: extract.sh <dsh-whale-girl-pet folder> [frames folder]}
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${2:-$HERE/build/frames}
FF=${FFMPEG:-ffmpeg}
SIZE=360; FPS=10
rm -rf "$OUT"; mkdir -p "$OUT"
: > "$OUT/manifest.tsv"
while IFS=$'\t' read -r key name cat; do
  [ -z "${key// }" ] && continue
  mkdir -p "$OUT/$key"
  "$FF" -v error -c:v libvpx-vp9 -i "$SRC/assets/thumb/$name.webm" -an \
    -vf "fps=$FPS,scale=$SIZE:$SIZE:force_original_aspect_ratio=decrease:flags=lanczos,format=rgba,unsharp=3:3:0.35:3:3:0.0,pad=$SIZE:$SIZE:(ow-iw)/2:(oh-ih)/2:color=black@0" \
    -compression_level 9 -frames:v 100 "$OUT/$key/frame-%03d.png"
  n=$(ls "$OUT/$key" | grep -c '\.png$')
  printf '%s\t%s\t%s\n' "$key" "$cat" "$n" >> "$OUT/manifest.tsv"
done < "$HERE/clips.tsv"
for side in left right; do
  mkdir -p "$OUT/peek-$side"
  vf="scale=-1:254:flags=lanczos,format=rgba,unsharp=3:3:0.35:3:3:0.0,pad=$SIZE:$SIZE:0:53:color=black@0"
  [ "$side" = right ] && vf="$vf,hflip"
  "$FF" -v error -i "$SRC/assets/thumb/peek-edge.png" -vf "$vf" -compression_level 9 -frames:v 1 "$OUT/peek-$side/frame-001.png"
  printf 'peek-%s\tspecial\t1\n' "$side" >> "$OUT/manifest.tsv"
done
ZIP="$(dirname "$OUT")/Animations.zip"
rm -f "$ZIP"; (cd "$OUT" && zip -q -0 -r "$ZIP" .)
ls -l "$ZIP"
