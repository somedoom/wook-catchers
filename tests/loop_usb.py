import base64
import struct
import zlib
from pathlib import Path
from zipfile import ZipFile

def check_loop_usb(browser, url):
    page=browser.new_context().new_page()
    page.context.add_init_script("""Object.defineProperty(navigator,'serial',{value:{
      async requestPort(){
        window.packets=[];
        let input,n;
        const reply=s=>input.enqueue(new TextEncoder().encode(s+'\\n'));
        return {
          async open(){},
          readable:new ReadableStream({start(c){input=c;reply('READY '+window.receiver)}}),
          writable:new WritableStream({write(bytes){
            if(!n) {
              const line=new TextDecoder().decode(bytes);
              if(line==='WOOK?\\n'){reply('ERROR');return;}
              if(!/^LOOP1 [0-9]{3}\\n$/.test(line))throw Error('header');
              n=Number(line.slice(6));reply('NEXT 0');return;
            }
            window.packets.push(btoa(String.fromCharCode(...bytes)));
            const i=packets.length;
            reply(window.rejectFrame?'ERROR':i===n?'SAVED LOOP1 '+n:'NEXT '+i);
          }}),async close(){}
        }
      }
    }})""")
    page.goto(url)
    q=page.locator
    for width in (1280,390):
        page.set_viewport_size({'width':width,'height':840})
        assert q('#sendLoop').is_disabled()
        q('#play').click()
        q('#screen').click()
        page.wait_for_timeout(400)
        q('#stop').click()
        q('#sendLoop').click()
        assert page.evaluate("document.body.scrollWidth<=innerWidth && loopTransfer.scrollWidth<=loopTransfer.clientWidth")
        for bad in [True,False]:
            page.evaluate("s=>window.receiver=s","CHUM1" if bad else "CHUM2" if width==1280 else "LOOP1")
            page.evaluate("b=>window.rejectFrame=b",bad)
            q('#writeLoop').click()
            page.wait_for_function("msg=>!writeLoop.disabled && loopTransferStatus.innerText.includes(msg)",arg="did not confirm" if bad else "Loop saved")
        packets=page.evaluate('packets')
        assert len(packets)>1
        for encoded in packets:
            packet=base64.b64decode(encoded)
            length,crc=struct.unpack('<II',packet[:8])
            assert len(packet)==length+8 and crc==zlib.crc32(packet[8:])
            assert packet[8:10]==b'\xff\xd8' and packet[-2:]==b'\xff\xd9'
        q('#closeTransfer').click()
        if width==390:
            check_saved_loop(page,url,packets)
        else:
            q('#clearLoop').click()
    page.context.close()
    print('PASS JPEG loop packets, CRC, failed and confirmed USB on desktop and phone',flush=True)


def check_saved_loop(page, url, packets):
    q = page.locator
    # Keep a separate chooser open to test cross-tab updates before reload.
    chooser = page.context.new_page()
    chooser.set_default_timeout(9000)
    chooser.goto(url + 'firmware.html')
    f = chooser.locator
    assert f('#savedLoops').is_hidden()
    q('#export').click()
    page.keyboard.press('Escape')
    assert q('#exportLoop').is_hidden()
    q('#export').click()
    with page.expect_download() as download:
        q('#downloadLoop').click()
    data = download.value.path().read_bytes()
    assert data[:4] == b'WOOK' and download.value.suggested_filename == 'wook_loop.bin'
    q('#export').click()
    procedural = None
    if q('#downloadProceduralLoop').is_visible():
        with page.expect_download() as download:
            q('#downloadProceduralLoop').click()
        procedural = download.value.path().read_bytes()
        q('#export').click()
    q('#cacheLoop').click()
    q('#exportSaved').wait_for()
    f('#loopList input').wait_for()
    with page.expect_popup() as linked:
        q('#exportSaved a').click()
    tab = linked.value
    tab.locator('#loopList input').wait_for()
    with tab.expect_event('close', timeout=5000):
        tab.locator('#backToStudio').click()
    assert q('#export').is_enabled() and q('#exportLoop').is_hidden()
    q('#clearLoop').click()
    assert q('#export').is_disabled()
    chooser.reload()
    f('#loopList input').wait_for()
    for w in [320,390,1180]:
        chooser.set_viewport_size({'width': w, 'height': 810})
        assert chooser.evaluate('document.documentElement.scrollWidth<=innerWidth')
    with chooser.expect_download() as download:
        f('#loopList button').first.click()
    assert download.value.path().read_bytes() == data
    f('#device').select_option('1.28')
    original = Path(__file__).resolve().parents[1] / 'dist/firmware-kits/1.28-1.zip'
    with chooser.expect_download() as download:
        f('#save').click()
    with ZipFile(download.value.path()) as bundle, ZipFile(original) as base:
        assert bundle.testzip() is None
        expected = {'Loops/wook_loop_1.bin'}
        if procedural:
            expected |= {'Simulator/wook_loop_1.bin', 'Simulator/Open firmware simulator.html',
                         'Simulator/README.txt'}
            assert bundle.read('Simulator/wook_loop_1.bin') == procedural
        assert set(bundle.namelist()) - set(base.namelist()) == expected
        assert bundle.read('Loops/wook_loop_1.bin') == data
        for name in base.namelist():
            assert bundle.read(name) == base.read(name)
            assert bundle.getinfo(name).external_attr == base.getinfo(name).external_attr
    f('#loopList input').uncheck()
    with chooser.expect_download() as download:
        f('#save').click()
    assert download.value.path().read_bytes() == original.read_bytes()
    chooser.evaluate("window.receiver='CHUM2'")
    f('#loopList button').nth(1).click()
    f('#writeLoop').click()
    chooser.wait_for_function("!writeLoop.disabled && loopTransferStatus.innerText.includes('Loop saved')")
    assert chooser.evaluate('packets') == packets
    f('#closeTransfer').click()
    chooser.once('dialog', lambda dialog: dialog.accept())
    f('#loopList button').last.click()
    f('#savedLoops').wait_for(state='hidden')
    f('#backToStudio').click()
    f('#screen').wait_for()
    chooser.close()
    print('PASS saved loop, return to Studio, ZIP contents, original kit, USB replay and removal',flush=True)
