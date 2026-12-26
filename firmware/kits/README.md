# Firmware kit source

The 56 ZIPs in `dist/firmware-kits/` (seven boards, eight preset choices) are built from this folder. The kit list in `dist/firmware.html` is generated too. The published compiled images live only in those ZIPs.

| Path | What it holds |
|---|---|
| `source/` | The sketch, installer, guides and tests that go into every kit |
| `build.py` | Board and preset tables, and the build command |
| `previous.json` | App images from earlier releases. The installer updates these without clearing settings or loops |
| `../flash_guard.py` | The image check, copied into every kit |

## Commands

```sh
python3 -B firmware/kits/build.py                     # check that dist/ matches the source
python3 -B firmware/kits/build.py render 1.28-3 DIR   # one kit as an editable, buildable folder
python3 -B firmware/kits/build.py package             # update dist/ after a guide, installer or test change
python3 -B firmware/kits/build.py package --compile   # also recompile kits whose sketch changed
```

`package` rewrites only the ZIPs whose contents changed. If anything in `Chumbii/` or `build.sh` changed, it stops unless you pass `--compile`, so a kit cannot ship source that differs from its image. Compiling needs the Arduino CLI, core and libraries listed in [the parent guide](../README.md), plus esptool 4.8.1. When an image is replaced, `package` adds the old one to `previous.json`. Run the final build from the last released ZIPs so that trial builds don't collect there.

`firmware/check_kits.py`, the commit hook and CI all fail if the kits and this source disagree. None of this replaces the hardware checks in the parent guide.

## Differences between kits

Files in `source/` can hold two kinds of marker. Both are resolved before packaging, and unknown names are errors.

```
@@if cst9217        a whole line; @@elif NAME, @@else and @@end follow
@@flash@@           a value from settings() in build.py
```

Conditions are `lcd` or `amoled`, the touch chip (`cst816`, `cst820`, `ft3168`, `cst9217`), `sh8601`, and the presets `chumbii`, `orbit` and `ouroboros`. Kits without games use `Extras.no-games.h`, the older copy they were released with. `Panel.h` is left out for the 1.28 LCD, and `Ouroboros.h` where that preset is off.

To add a board, add a row to `BOARDS`, its display setup to `Panel.h`, its bootloader hash to `flash_guard.py` if the flash size is new, and its profile to the CI matrix.
