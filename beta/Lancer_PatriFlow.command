#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
PORT=8765
URL="http://127.0.0.1:${PORT}/index.html"
echo "============================================================"
echo "  PatriFlow v9.0.2 — Serveur Local 3D (macOS / Linux)"
echo "============================================================"
echo "Ouverture de ${URL} (Ctrl+C pour arreter)"
(sleep 1 && (open "$URL" 2>/dev/null || xdg-open "$URL" 2>/dev/null || true)) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
