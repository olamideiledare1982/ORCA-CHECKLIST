#!/bin/sh
# Runs every test; used by the pre-push hook. Exit code is non-zero if anything fails.
cd "$(dirname "$0")/.." || exit 1
set -e
node tests/navlog-calc.test.js | tail -1
node tests/fm-calc.test.js | tail -1
node tests/navlog-parser.test.js | tail -1
python3 tests/ui-smoke.py
