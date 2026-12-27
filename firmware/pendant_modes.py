"""Put the pick-your-own pendant builds on the firmware page.

    python3 -B firmware/pendant_modes.py BUILDS    copy the ZIPs and fill in the list
    python3 -B firmware/pendant_modes.py --off     go back to the preset kits
    python3 -B firmware/pendant_modes.py           check the page against the ZIPs

BUILDS is the output of `Share/build.py OUT all` in the pendant firmware
repository. Nothing here connects to a pendant.
"""
import itertools
import json
from pathlib import Path
import re
import shutil
import sys

DIST = Path(__file__).resolve().parents[1] / "dist"
PAGE, KITS = DIST / "firmware.html", DIST / "pendant-modes"
LINE = re.compile(r"^const modes=(.*);$", re.M)


def check(modes, folder):
    """Every selection the page allows needs a ZIP of the listed size."""
    bits = [int(bit) for bit in modes["names"]]
    wanted = {str(modes["stash"] + sum(pick)) for n in range(modes["limit"] + 1)
              for pick in itertools.combinations(bits, n)}
    if set(modes["builds"]) != wanted:
        raise ValueError("The build list does not match the selections on the page")
    for mask, row in modes["builds"].items():
        path = folder / f"{mask}.zip"
        if not path.is_file() or path.stat().st_size != row["zip"]:
            raise ValueError(f"{path} is missing or has the wrong size")
        if row["app"] > modes["space"]:
            raise ValueError(f"Build {mask} does not fit")


def current():
    found = LINE.findall(PAGE.read_text(encoding="utf-8"))
    if len(found) != 1:
        raise ValueError("dist/firmware.html needs exactly one modes line")
    return json.loads(found[0])


def write(modes):
    current()
    text = f"const modes={json.dumps(modes, separators=(',', ':'))};"
    PAGE.write_text(LINE.sub(lambda _: text, PAGE.read_text(encoding="utf-8")), encoding="utf-8")


def main(args):
    if args == ["--off"]:
        write(None)
    elif args:
        source = Path(args[0])
        modes = json.loads((source / "modes.json").read_text())
        check(modes, source)
        KITS.mkdir(exist_ok=True)
        for mask in modes["builds"]:
            shutil.copyfile(source / f"{mask}.zip", KITS / f"{mask}.zip")
        write(modes)
    modes = current()
    if modes:
        check(modes, KITS)
    print("PASS", f"{len(modes['builds'])} pendant builds" if modes else "preset kits only")


if __name__ == "__main__":
    main(sys.argv[1:])
