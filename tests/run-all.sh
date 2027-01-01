#!/bin/sh
# Runs every test; used by the pre-push hook. Exit code is non-zero if anything fails.
cd "$(dirname "$0")/.." || exit 1
for t in navlog-calc fm-calc navlog-parser fmc-load ofp-highlight notam-decode routechart; do
  node tests/$t.test.js > /tmp/orca-test-$t.txt 2>&1 || { cat /tmp/orca-test-$t.txt; echo "FAILED: $t"; exit 1; }
  tail -1 /tmp/orca-test-$t.txt
done
python3 tests/ui-oceanic.py || { echo "FAILED: ui-oceanic"; exit 1; }
python3 tests/ui-smoke.py
python3 tests/ui-wx.py
python3 tests/ui-clear.py
python3 tests/ui-chart.py
python3 tests/ui-rcl.py
python3 tests/ui-told.py
