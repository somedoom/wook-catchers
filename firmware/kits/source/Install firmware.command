#!/bin/bash
set -eu
cd "$(dirname "$0")"
envdir="$HOME/Library/Application Support/Chumbii/tools-4.8.1"
if ! "$envdir/bin/python" -c 'import esptool,serial; assert esptool.__version__=="4.8.1"' 2>/dev/null; then
  python3 -m venv "$envdir"
  "$envdir/bin/python" -m pip install --disable-pip-version-check 'esptool==4.8.1'
fi
exec "$envdir/bin/python" installer.py "$@"
