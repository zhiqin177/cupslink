#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if node control.mjs status; then
  echo '已在运行，打开 http://127.0.0.1:4327/'
else
  exec node server.mjs
fi
