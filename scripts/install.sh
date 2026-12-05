#!/usr/bin/env bash
# Installs Paseo++ into a Paseo daemon: the plugins in ./plugins, then the community plugins from the Paseo registry.
#
#   scripts/install.sh                      everything, into the local daemon (~/.paseo)
#   scripts/install.sh --own                only the plugins in ./plugins
#   scripts/install.sh --community          only the community plugins
#   scripts/install.sh --skip workbench     leave some out (repeatable)
#   scripts/install.sh -- --host <host:port or pairing URL>   anything after -- goes to `paseo plugin install`
#
# Set PASEO=/path/to/paseo if the CLI is not on PATH.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PASEO=${PASEO:-paseo}
OWN=(workspace-zones quick-ux session-titles remote-files whale-pet-bridge liang-dsh-theme ferry gpu-board workbench)
COMMUNITY=(roundreddot/better-paseo moyf/sidechat neunzig-zehn/annotations nkwib/doc-viewer a31521424/ccusage-stats jgreys/accounts gpambrozio/skills git:https://github.com/hoeunsu3/paseo-math.git)
do_own=1; do_comm=1; skip=" "; extra=()
while [ $# -gt 0 ]; do
  case "$1" in
    --own) do_comm=0 ;;
    --community) do_own=0 ;;
    --skip) shift; skip+="$1 " ;;
    --) shift; extra=("$@"); break ;;
    -h|--help) sed -n 2,11p "$0"; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done
command -v "$PASEO" >/dev/null || { echo "paseo CLI not found; install Paseo or set PASEO=..." >&2; exit 1; }
failed=()
install_one() {
  local label=$1 src=$2
  case "$skip" in *" $label "*) echo "skip  $label"; return ;; esac
  if "$PASEO" plugin install "$src" ${extra[@]+"${extra[@]}"} >/dev/null 2>/tmp/paseopp-install.err; then
    echo "ok    $label"
  else
    echo "FAIL  $label: $(tail -1 /tmp/paseopp-install.err)"; failed+=("$label")
  fi
}
if [ $do_own = 1 ]; then for p in "${OWN[@]}"; do install_one "$p" "$ROOT/plugins/$p"; done; fi
if [ $do_comm = 1 ]; then for c in "${COMMUNITY[@]}"; do install_one "$(basename "${c%.git}")" "$c"; done; fi
echo
"$PASEO" plugin ls ${extra[@]+"${extra[@]}"}
[ ${#failed[@]} -eq 0 ] || { echo; echo "failed: ${failed[*]}"; exit 1; }
