# ORCA Checklist

Offline checklist PWA for the 757/767 ORCA Guide (FM 2602, 4.10.4, 17 APR 26).

- Two tabs: **Page 1** (4.10.4 checklist) and **Page 2** (4.10.5 General: Revised Clearance, Contingency Briefing, Redispatch, Pilot Change Brief, Weather Deviation)
- Tap to check items; progress is saved on the device (survives Safari closing or an iPad restart)
- **Reset All** (with confirm) for a new flight
- **Preflight** and **Inflight** views: ETOPS AOA reference, critical fuel, time remaining, FMC EO SPD/ALT, HF frequencies (saved on the device)
- **NEXT WPT** clears only the Waypoint Procedures card and counts waypoints
- Each Page 2 card has its own **RESET** so it can be reused during a flight
- Works with no signal once installed

Reference aid only. Always verify against the current Flight Manual.

## Deploy on GitHub Pages

1. Create a repo (e.g. `orca-checklist`) and upload everything in this folder to the repo root.
2. Repo **Settings → Pages** → Source: **Deploy from a branch** → Branch: `main`, folder `/ (root)` → Save.
3. After a minute the site is live at `https://<username>.github.io/orca-checklist/`.

## Install on iPad (do this on the ground, with internet)

1. Open the URL in Safari.
2. Wait for the footer to say **Offline ready.**
3. Share → **Add to Home Screen**.
4. Open it once from the Home Screen icon. After that it launches offline.

## Updating

Edit `index.html`, then bump `VERSION` in `sw.js` (e.g. `orca-v2`). Without the bump, devices keep the old cached copy.
Item order within a section should stay stable, or saved checks will shift to different items.

## Files

- `index.html`: app and checklist data (edit the `COLS` array to change items)
- `sw.js`: service worker (offline cache)
- `manifest.webmanifest`: install metadata
- `icons/`: app icons
- `navlog-calc.js`: Nav Log time and fuel maths (no DOM)
- `routechart.js`, `routechart-data.js`: Route Chart tab in the Nav Log (route, fixes, ETOPS and 60 minute rings from the FM 4.10.1 Differences data, alternates, ETOPS critical points drawn as the FM 4.50.9 cross bone); map data is Natural Earth and OurAirports (both public domain), loaded on first use; tested by `tests/routechart.test.js` and `tests/ui-chart.py`
- `ofp-highlight.js`: reads TAFs from the saved OFP for the Nav Log ETOPS tab (TAF groups in force between the earliest and latest arrival at each ETOPS alternate)
- `fmc-load.js`: FMC LOAD maths (rings, weights, wind levels, CP display; no DOM), tested by `tests/fmc-load.test.js`
- `fp-oceanic.js`: Oceanic areas card (Preflight under Differences, and ORCA tab; HF radio callsign and RCL timing per WOM NAT.30.13-17, GLO.30.43-45, PAC.30.12) and the HF Frequencies box (ORCA tab) with a sheet opened from the HF chip in the Nav Log and on the checklist pages; tested by `tests/ui-oceanic.py`
- `tests/ui-smoke.py` and `tests/run-all.sh`: browser smoke test on sample OFPs (kept outside the repo) and the run-everything script
- `tests/navlog-calc.test.js`: tests for the maths, run with `node tests/navlog-calc.test.js`
