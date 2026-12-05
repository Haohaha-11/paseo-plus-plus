#!/usr/bin/env bash
# Builds "Paseo Whale Pet.app" from main.swift and the frames made by ../frames/extract.sh, then installs it to ~/Applications.
# Usage: ./build.sh [Animations.zip]   (needs the Xcode command line tools for swiftc)
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ZIP=${1:-$HERE/../frames/build/Animations.zip}
[ -f "$ZIP" ] || { echo "missing $ZIP, run ../frames/extract.sh first" >&2; exit 1; }
APP="$HERE/build/Paseo Whale Pet.app"
rm -rf "$APP"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/frames"
swiftc -O -o "$APP/Contents/MacOS/PaseoWhalePet" "$HERE/main.swift"
cp "$HERE/Info.plist" "$APP/Contents/Info.plist"
unzip -q "$ZIP" -d "$APP/Contents/Resources/frames"
codesign --force --sign - "$APP" >/dev/null 2>&1 || true
mkdir -p "$HOME/Applications"
rm -rf "$HOME/Applications/Paseo Whale Pet.app"
cp -R "$APP" "$HOME/Applications/"
echo "installed: $HOME/Applications/Paseo Whale Pet.app"
