#!/bin/sh
# Linux / macOS:  sh start.sh   then open http://localhost:8000
cd "$(dirname "$0")" || exit 1
if command -v php >/dev/null; then php -S localhost:8000
else python3 -m http.server 8000 --bind 127.0.0.1
fi
