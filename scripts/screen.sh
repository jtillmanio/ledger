#!/usr/bin/env bash
# Print one annotated screen from design/mockups.html by its data-id, instead
# of reading the whole file. The WSL/Git Bash/macOS/Linux twin of screen.ps1.
# IDs are listed in design/mockups-index.md. The start is the screen's own
# opening tag: the stylesheet names some ids too.
#
# Usage: scripts/screen.sh bulk
set -euo pipefail

id="${1:-}"
if [ -z "$id" ]; then
  echo "usage: scripts/screen.sh <screen-id>   see design/mockups-index.md" >&2
  exit 1
fi

dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
file="$dir/design/mockups.html"

# The screen's own closing tag starts its line; a nested section's is indented.
# "Not found" has an exit code of its own, 3: awk also fails when its reader
# stops early or the mockup is missing, and neither is an unknown id.
status=0
awk -v tag="data-id=\"$id\"" '
  !on && /^<section class="screen[ "]/ && index($0, tag) { on = 1 }
  on { print; if (/^<\/section>/) exit }
  END { if (!on) exit 3 }
' "$file" || status=$?
if [ "$status" -eq 3 ]; then
  echo "No screen with id '$id' in design/mockups.html. See design/mockups-index.md." >&2
  exit 1
fi
exit "$status"
