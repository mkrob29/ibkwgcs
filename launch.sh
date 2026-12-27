#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

usage() {
    cat <<'HELP'
Usage: ./launch.sh [command] [options]
  app       Open Studio (default)
  browser   Start the local web UI (--no-browser for server only)
  test      Run the unit tests
  cli       Run a Studio CLI command, e.g. ./launch.sh cli games
  compute   Install optional detection and identification dependencies
  setup     Install or recheck core dependencies
HELP
}

mode=${1:-app}
if (( $# )); then shift; fi
case "$mode" in
    app|browser|test|cli|compute|setup) ;;
    -h|--help|help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
esac

python=.venv/bin/python
if [[ ! -x "$python" ]]; then
    for candidate in python3.11 python3.12 python3; do
        if "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null; then
            "$candidate" -m venv .venv
            break
        fi
    done
    if [[ ! -x "$python" ]]; then
        echo "Install Python 3.11 or 3.12 with venv support and retry." >&2
        exit 1
    fi
fi

stamp=.venv/installed-core.txt
if [[ "$mode" == setup ]] || ! cmp -s requirements-core.txt "$stamp"; then
    "$python" -m pip install -r requirements-core.txt
    cp requirements-core.txt "$stamp"
fi

case "$mode" in
    app) exec "$python" -m gcs.app "$@" ;;
    browser) exec "$python" -m gcs.ui "$@" ;;
    test) exec "$python" -m unittest discover -s tests "$@" ;;
    cli) exec "$python" -m gcs.cli "$@" ;;
    compute)
        "$python" -m pip install -r requirements-core.txt -r requirements-compute.txt
        "$python" -m pip install --no-deps easyocr==1.7.2
        ;;
esac
