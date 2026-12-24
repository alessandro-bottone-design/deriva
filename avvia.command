#!/bin/zsh
# Doppio clic: installa le dipendenze se mancano, avvia il server locale e apre il browser.
cd "$(dirname "$0")" || exit 1
PORT=8137
URL="http://localhost:$PORT"

# se il tool è già acceso basta aprirlo
if curl -s --max-time 2 "$URL" | grep -q '<title>ascii motion</title>'; then
  open "$URL"
  exit 0
fi

if ! command -v npm >/dev/null; then
  echo "serve node.js: scaricalo da https://nodejs.org e riprova."
  read -k 1
  exit 1
fi

if [[ ! -d node_modules ]]; then
  echo "prima volta: installo le dipendenze..."
  npm install || { echo "installazione non riuscita."; read -k 1; exit 1; }
fi

# chrome se c'è (serve per l'export mp4), altrimenti il browser predefinito
[[ -d "/Applications/Google Chrome.app" ]] && export BROWSER="Google Chrome"
npm run dev -- --port $PORT --strictPort --open || { echo "porta $PORT occupata o server non avviato."; read -k 1; }
