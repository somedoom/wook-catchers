"""Check the pick-your-own pre-builds on the firmware page. Needs Playwright.

    python3 -B tests/pendant_modes.py

Uses a temporary copy of dist with a small made-up build list.
"""
import functools
import http.server
import json
from pathlib import Path
import re
import shutil
import tempfile
import threading

from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist"
NAMES = {1: "Chumbii", 2: "Orbit Explorer", 4: "Ouroboros", 16: "Navi", 32: "Eye Spy",
         64: "Pleat", 128: "Mood Ring", 256: "Pringles"}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(page, url, kit):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    assert page.locator("#presetChoice").is_visible()
    page.select_option("#device", "1.28")
    assert page.locator("#modeChoice").is_visible() and page.locator("#presetChoice").is_hidden()
    page.get_by_label("Eye Spy").check()
    page.get_by_label("Pringles").check()
    assert page.get_by_label("Navi").is_disabled(), "a fourth pre-build must be blocked"
    assert "1.5 of 2.0 MB" in page.locator("#modeSpace").inner_text()
    with page.expect_download() as download:
        page.click("#save")
    assert download.value.suggested_filename == "Wook - 1.28 - Chumbii + Eye Spy + Pringles.zip"
    assert download.value.path().read_bytes() == kit
    page.get_by_label("Eye Spy").uncheck()
    assert page.get_by_label("Navi").is_enabled()
    page.select_option("#device", "1.32")
    assert page.locator("#presetChoice").is_visible() and page.locator("#modeChoice").is_hidden()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth") and not errors, errors


with tempfile.TemporaryDirectory() as folder:
    site = Path(folder)
    for path in DIST.glob("*"):
        if path.is_file():
            shutil.copy(path, site)
    kit = b"pendant build"
    (site / "pendant-modes").mkdir()
    (site / "pendant-modes/297.zip").write_bytes(kit)
    builds = {mask | 8: dict(app=0x80000, ram=0, zip=len(kit)) for mask in range(512)
              if not mask & 8 and mask.bit_count() <= 3}
    text = json.dumps(dict(limit=3, space=0x200000, stash=8, builds=builds, names=NAMES))
    page_file = site / "firmware.html"
    html, count = re.subn(r"^const modes=.*;$", lambda _: f"const modes={text};",
                          page_file.read_text(encoding="utf-8"), flags=re.M)
    assert count == 1
    page_file.write_text(html, encoding="utf-8")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=folder))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        for width in (390, 1200):
            exercise(browser.new_page(viewport=dict(width=width, height=900)),
                     f"http://127.0.0.1:{server.server_port}/firmware.html", kit)
        browser.close()
    server.shutdown()
print("PASS pre-build limit, app space, download and other boards at two widths")
