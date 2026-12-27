# Pendant firmware verification

The Studio download page serves 56 kits for seven Waveshare profiles. Each contains the editable sketch, build recipe, guarded installer and tests. All of them come from one source tree in [kits/](kits/README.md). Edit that, run its build command and send the candidate through review. Never edit a ZIP by hand.

## Local and GitHub checks

Enable the staged-file check once per checkout. Preserve any existing checkout hooks by calling `.githooks/pre-commit` from them if you already use another hooks directory.

```sh
git config extensions.worktreeConfig true
git config --worktree core.hooksPath .githooks
python3 -B firmware/check_kits.py
```

The hook checks the staged chooser and archives before a firmware commit. It checks the download mapping and ZIP contents, verified bootloader, SPI settings, flash capacity, partition layout and checksums, app size, app digest and erased settings area. Each profile exercises rejection of corrupt, truncated and oversized images.

Use Python 3.12, esptool 4.8.1, Clang and zlib for the host tests. The GitHub workflow pins Arduino CLI 1.3.1, ESP32 core 2.0.17, Adafruit GC9A01A 1.2.0, GFX 2.0.1, BusIO 1.17.4 and TJpg_Decoder 1.1.0. With those installed, run:

```sh
python3 -B firmware/check_kits.py --rebuild --jpeg-src /path/to/TJpg_Decoder/src
```

The pipeline checks each released binary and separately compiles every packaged sketch. Its simulated serial tests cover full install and restore, app-only upgrades, invalid images, wrong flash capacity, secure or unknown device state, board swap, incomplete backups, cancellation, write interruption and failed readback. Navigation, preset and loop tests run on the host. CI has no hardware connection.

Require **Firmware safety gate** alongside **Studio browser checks** in the GitHub main ruleset after the first workflow run. The aggregate firmware status passes only when every board profile passes.

## Before releasing firmware

Record bench evidence against the exact candidate binary SHA-256 and the board model, flash capacity and display controller. Use a spare pendant for each affected board profile and a known-good private backup for that pendant. The ESP32-S3 chip and capacity alone cannot identify a panel or its wiring.

- Check a clean installation and a recognized app-only upgrade. Verify cold boot, display, touch, USB, and retained settings and saved loops after the app-only upgrade.
- On the spare, exercise recovery after an interrupted write. Enter the board's ROM download mode with BOOT and RESET, restore its verified backup and confirm it boots back into the prior firmware with its settings.
- Check the Windows and macOS launchers on their respective systems. Record the recovery outcome and bench operator in the PR before promoting the affected firmware.

A green offline run does not certify hardware compatibility. Record the bench results separately from Studio browser checks. A planned bootloader, pin or partition change requires review and fresh bench evidence before distribution.

The installer checks the full-flash backup against the board before it writes. It keeps the board in download mode during readback. After it reports verification succeeded, tap RESET to boot. On failure, keep the backup and recover the same pendant through its documented BOOT and RESET sequence.

## Pick-your-own pre-builds

For the 1.28 board the download page can offer all eight pre-builds, up to three at a time, with the app space left. It is off (`const modes=null`) until `firmware/pendant_modes.py` is given the builds, so the 56 kits above are unchanged. Build them with `Share/build.py OUT all` in the pendant firmware repository, then run `python3 -B firmware/pendant_modes.py OUT` and `python3 -B tests/pendant_modes.py`. The 93 ZIPs come to about 30 MB in `dist/pendant-modes/`. Test the image on a pendant before publishing.
