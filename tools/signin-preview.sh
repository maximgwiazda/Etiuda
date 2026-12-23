#!/bin/sh
# THE SIGN-IN PREVIEW IN ONE COMMAND, on Ubuntu: starts this tree's own Electron with ETIUDA_SIGNIN_PREVIEW=1 set for that one
# start (shell/main.js signinPreviewing), with a profile of its own, as tools/signin-preview.cmd does on Windows. An installed
# Etiuda takes no such variable. Never packaged: the files list in electron-builder.js holds no tools/ (tests/desk-signin.mjs
# ds14d). With --where it prints what it would start, and starts nothing.
#
#   sh tools/signin-preview.sh
#   sh tools/signin-preview.sh --where
set -u
where=0
if [ "${1:-}" = "--where" ]; then where=1; shift; fi
root=$(cd "$(dirname "$0")/.." && pwd)
exe="$root/node_modules/electron/dist/electron"
profile="${XDG_CONFIG_HOME:-$HOME/.config}/Etiuda-signin-preview"
if [ "$where" = 1 ]; then echo "$exe $root --user-data-dir=$profile"; exit 0; fi
if [ ! -x "$exe" ]; then
  echo "This tree's Electron was not found at $exe. Run npm install in the tree first." >&2
  exit 1
fi
ETIUDA_SIGNIN_PREVIEW=1 exec "$exe" "$root" "--user-data-dir=$profile"
