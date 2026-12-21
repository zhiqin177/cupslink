#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
exec node control.mjs restart
