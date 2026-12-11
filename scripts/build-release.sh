#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"

for file in __init__.py config_flow.py const.py manifest.json LICENSE \
  brand/icon.png brand/icon@2x.png frontend/dmi-forecast-card.js \
  translations/da.json translations/en.json; do
  if [ ! -f "$file" ]; then
    echo "Missing required file: $file" >&2
    exit 1
  fi
done

mkdir -p dist
archive=$(mktemp "$root/dist/.dmi_forecast.XXXXXXXX")
trap 'rm -f "$archive"' EXIT
trap 'exit 1' HUP INT TERM

zip -q -r -X - \
  __init__.py config_flow.py const.py manifest.json LICENSE brand frontend translations \
  -x '*/.DS_Store' '*/__pycache__/*' '*.pyc' > "$archive"
mv -f "$archive" "$root/dist/dmi_forecast.zip"
echo "Created dist/dmi_forecast.zip"
