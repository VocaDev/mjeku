#!/bin/bash
# Runs every flow with TAG on the booted simulator, one after the other: a flow that fails does not stop the next one.
# Usage: run.sh <app> <tag> <output folder>. Used by .github/workflows/ios-simulator.yml.
set -u
app=$1 tag=$2 out=$3
id=com.mjeku.sim
here=$(cd "$(dirname "$0")" && pwd)
only=${FLOWS:-}
mkdir -p "$out"
failed=0
echo "| Flow | Result | Seconds |" > "$out/summary.md"
echo "|---|---|---|" >> "$out/summary.md"

for file in "$here"/flows/*.yaml; do
  name=$(basename "$file" .yaml)
  grep -qE "^tags: .*[^a-z]$tag[^a-z]" "$file" || continue
  if [ -n "$only" ] && ! echo " $only " | grep -q " ${name%%-*} "; then continue; fi
  dir="$out/$name"
  mkdir -p "$dir"
  # A fresh install: no saved reminders and no answered permission from the flow before.
  xcrun simctl uninstall booted "$id" 2>/dev/null
  xcrun simctl install booted "$app"
  xcrun simctl io booted recordVideo --codec h264 --force "$dir/$name.mp4" > /dev/null 2>&1 &
  video=$!
  start=$(date +%s)
  echo "::group::$name"
  # At most six minutes a flow.
  perl -e 'alarm shift; exec @ARGV' 360 maestro test --format junit --output "$dir/report.xml" --test-output-dir "$dir/maestro" "$file"
  code=$?
  echo "::endgroup::"
  if [ $code -eq 0 ]; then result=pass; else result="FAIL ($code)"; failed=$((failed + 1)); xcrun simctl io booted screenshot "$dir/at-the-end.png" > /dev/null 2>&1; fi
  kill -INT $video 2>/dev/null
  wait $video 2>/dev/null
  echo "$name: $result"
  echo "| $name | $result | $(($(date +%s) - start)) |" >> "$out/summary.md"
done

# Small copies to look at, next to the full pictures.
find "$out" -name '*.png' | while read -r png; do
  sips -s format jpeg -s formatOptions 70 -Z 1300 "$png" --out "${png%.png}.jpg" > /dev/null 2>&1
done
[ $failed -eq 0 ]
