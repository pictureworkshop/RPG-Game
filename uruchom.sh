#!/usr/bin/env bash
# Kroniki Popiołu — uruchomienie gry (Linux / macOS)
cd "$(dirname "$(readlink -f "$0")")" || exit 1
if command -v python3 >/dev/null 2>&1; then PY=python3
elif command -v python >/dev/null 2>&1; then PY=python
else
  echo "Brak Pythona 3. Zainstaluj go (np. sudo pacman -S python) i spróbuj ponownie."
  read -r -p "Naciśnij Enter, aby zamknąć..."
  exit 1
fi
exec "$PY" serve.py --open
