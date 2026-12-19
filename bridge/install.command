#!/bin/bash
# Double-click to connect FocusFence to the AI command-line tools on this Mac.
cd "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null; then
  echo "Python 3 is needed. Install it from python.org, then double-click this again."
else
  python3 install.py "$@"
fi
echo
echo "You can close this window."
