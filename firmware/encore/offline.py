"""Bundle the three live scenes into one local, double-clickable HTML file."""
from base64 import b64encode
import argparse
import json
from pathlib import Path
from build_browser import SCENES

ROOT = Path(__file__).resolve().parents[2]/'dist'


def html():
    def blob(name):
        return b64encode((ROOT/name).read_bytes()).decode('ascii')
    def link(name, mime):
        return f'data:{mime};base64,'+blob(name)
    sheet = (ROOT/'encore.css').read_text()
    sheet = sheet.replace('assets/paint-desk/silkscreen.ttf',link('assets/paint-desk/silkscreen.ttf', 'font/ttf'))
    code = '\n'.join((ROOT/name).read_text() for name in
                     ['lights-mic.js','encore-scenes.js','encore-gestures.js','encore.js'])
    code = '\n'.join(line for line in code.splitlines() if not line.startswith('import '))
    if '</script' in code:
        raise SystemExit('Unexpected closing script tag')
    data = json.dumps({key:blob(key+'.wasm') for key in SCENES},separators=(',',':'))
    license = (ROOT/'assets/paint-desk/OFL.txt').read_text().replace('--','—')
    page = (ROOT/'encore.html').read_text()
    page = page.replace('<link rel="stylesheet" href="encore.css">','<style>'+sheet+'</style>')
    page = page.replace('assets/paint-desk/palette.png',link('assets/paint-desk/palette.png','image/png'))
    page = page.replace(' href="show.html" id="home"',' id="home"')
    page = page.replace('<script type="module" src="encore.js"></script>',
                        '<!--\n'+license+'\n-->\n<script type="application/json" id="offline">'+data+
                        '</script>\n<script type="module">\n'+code+'\n</script>')
    if 'src="encore' in page or page.count('id="offline"') != 1:
        raise SystemExit('The player layout changed. Check the bundle.')
    return page


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    path = parser.parse_args().output
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(html())
    print(path, path.stat().st_size, 'bytes')
