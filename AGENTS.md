# Wook Studio contribution and release rules

These rules apply to every contributor and automated editor. Use one release owner at a time. Record the owner and evidence in the pull request.

## Before editing

- [ ] Fetch the latest GitHub main from somedoom/wook-catchers and open the latest Wook Studio Sites source. Record both commit IDs and check open pull requests, the backlog and local changes.
- [ ] Work on a branch in an isolated checkout. Compare overlapping edits with their common base. Preserve unrelated work. Bring outstanding Sites changes into the candidate and resolve conflicts before testing.

## Before merging

- [ ] Keep empty frames black. Materials supply the visible texture and colour. Preserve one automatic touchback for the two-button device, 21 mode IDs, 19 material IDs, the curated shelf and existing loop formats. Document intentional contract changes and update tests with them.
- [ ] Run the shared checks with Chrome and Python 3.12. Install Playwright with `python3 -m pip install playwright` and run `python3 -B tests/release.py` from the repository root. The runner serves the candidate on an isolated local port.
- [ ] Exercise the changed behaviour through Studio and inspect the affected controls at phone and desktop widths. Check tap, hold, drag, release and loop transitions for motion changes. Record what was actually tested. Update BACKLOG.md and the guide when behaviour changes.
- [ ] Complete the pull request checklist. Require the Studio browser checks on the latest merge candidate. If main, the Sites source or the shared workspace moves, reconcile the changes and repeat verification. Never force-push shared history or publish a stale directory.

## Release owner after merge

- [ ] Compare the merged GitHub dist tree with the tested Sites checkout byte for byte. Keep hosting metadata and credentials outside the public repository. Preserve the current Site audience.
- [ ] Publish that exact build through Sites. Confirm the deployment reached success, the saved source commit matches, and the live URL serves the expected build. Open the deployed simulator with authorized access, capture a loop, replay it, exercise touch and export it. Record the GitHub SHA, Site version, live URL and checks in the release handoff.
- [ ] On failure stop promotion, record the failing check and fix it on a branch. For a live regression restore the last verified Site version and reconcile main through a revert pull request. Record any checks blocked by access. Track physical pendant tests separately.

## Chumbii edits

The user locked Chumbii to the December 11 snapshot `68bec65`. Keep his appearance, motion, controls and both renderers intact. Do not edit or rebuild the pinned files, change the baseline or bypass the guard unless the user explicitly asks to unlock Chumbii. This includes the shared motion dependencies `dist/current.js` and `dist/moon-jelly.js`. Preserve the tank markup and styles when changing the surrounding Studio. Run `python3 -B tests/check_chumbii_lock.py` to check the lock. The shared release suite runs it automatically. If it fails, restore the approved Chumbii files and keep unrelated work.

The approved local 1.28-inch Chumbii Final Preview is locked as well. For Orbit Explorer and Ouroboros work on that profile, use the firmware source guard in `Chumbii Final Preview/Evidence/check_chumbii_firmware.py` in the Wook Catchers project folder. The standalone preview and the 56 existing Studio kits each retain their approved baseline.

After an explicit unlock, before every Chumbii edit, use the `chumbii-real-jelly-reference` skill. Find and inspect real jellyfish video for the current change. For multi-pass refinement, use a distinct real recording for each pass, note its timestamp and compare the edited simulator with the observed movement. Use `chumbii-clipping-audit` for bell or appendage collision and all-angle checks.
