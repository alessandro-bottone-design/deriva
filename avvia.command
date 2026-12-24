#!/bin/zsh
# Doppio clic: avvia un server locale e apre il tool in Chrome.
cd "$(dirname "$0")" || exit 1
PORT=8137
( sleep 1; open -a "Google Chrome" "http://localhost:$PORT" ) &
python3 -m http.server $PORT --bind 127.0.0.1
