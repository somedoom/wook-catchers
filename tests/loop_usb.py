import base64
import struct
import zlib
from pathlib import Path
from zipfile import ZipFile


def check_animation(data, count):
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    pos = 8
    controls = sequence = 0
    loops = None
    while pos < len(data):
        length, kind = struct.unpack_from('>I4s', data, pos)
        end = pos + 8 + length
        payload = data[pos+8:end]
        assert zlib.crc32(data[pos+4:end]) == struct.unpack_from('>I', data, end)[0]
        if kind == b'acTL':
            loops = struct.unpack('>II', payload)
        if kind in (b'fcTL', b'fdAT'):
            assert struct.unpack_from('>I', payload)[0] == sequence
            sequence += 1
        if kind == b'fcTL':
            assert struct.unpack_from('>IIIIHHBB', payload, 4) == (240,240,0,0,1,12,0,0)
            controls += 1
        pos = end + 4
    assert kind == b'IEND' and loops == (count, 0) and controls == count


def check_return(page):
    page.evaluate("""async () => {
        const {makeTimeline, captureFrame} = await import('./loops.js');
        const {closeTake} = await import('./loop-return.js');
        const a = Array.from({length:18},()=>({})), b = a.map(()=>({}));
        const cuts = makeTimeline([a,[],b]);
        if(cuts[0].a!==a[0] || cuts.at(-1).a!==b.at(-1) || cuts.at(-1).b ||
           cuts.filter(f=>f.b).length!==6) throw Error('Only overlap internal cuts');
        const c = document.createElement('canvas');
        c.width = c.height = 240;
        const ctx = c.getContext('2d',{willReadFrequently:true});
        async function dot(x) {
            ctx.fillStyle='black'; ctx.fillRect(0,0,240,240);
            ctx.fillStyle='white'; ctx.fillRect(x-9,111,18,18);
            return captureFrame(c);
        }
        const start = await dot(60), end = await dot(180);
        const one = makeTimeline([[start,end,start]]);
        if(one.length!==3 || one.some(f=>f.b) || await closeTake(one)!==one)
            throw Error('Already closed take changed');
        const samples = makeTimeline([[start,end]]);
        const frames = await closeTake(samples,{mode:9},{mode:20},null,()=>{});
        if(frames[0].a!==start || frames[1].a!==end || frames.length<=2 ||
           !frames.slice(2).every(f=>f.returning && !f.b && f.a!==start))
            throw Error('Endpoints lost or duplicate opening');
        const mid = await createImageBitmap(frames[1+Math.floor((frames.length-1)/2)].a);
        ctx.drawImage(mid,0,0); mid.close();
        const lit = (x,w)=>ctx.getImageData(x,90,w,60).data.some((v,i)=>i%4===0 && v>100);
        if(!lit(98,44) || lit(45,30) || lit(165,30)) throw Error('Ghosted endpoints');

        // Arming before selecting Prism bloom records a blank opening.
        // Its pose has no rings yet, even on the painted approach to it.
        const {createPlaybackTouch} = await import('./playback-touch.js');
        const layer=document.createElement('canvas');
        layer.width=layer.height=240;
        const out=layer.getContext('2d',{willReadFrequently:true});
        const touch=createPlaybackTouch(out);
        function hold(pose) {
            touch.reset('bloom');
            touch.start({x:163,y:118},100);
            touch.draw(ctx,900,83,8,false,null,null,null,pose);
            return out.getImageData(0,0,240,240).data;
        }
        const fallback=hold(null), empty=hold({rings:[]});
        if(!empty.every((v,i)=>v===fallback[i]) || !empty.some((v,i)=>i%4===0 && v>80))
            throw Error('Empty bloom pose lost the painted return');
        ctx.fillStyle='black';ctx.fillRect(0,0,240,240);
        if(hold({rings:[]}).some((v,i)=>i%4!==3 && v))
            throw Error('Empty bloom gesture lit the opening');

        // Same-mode closure must redraw the bubble from its stored body.
        // The white square in the captured samples must become a hollow film.
        const {makeMaterialPhysics} = await import('./material-physics.js');
        const {bookmark} = await import('./loop-return.js');
        const sim = makeMaterialPhysics();
        sim.emit(2,60,120,.6,42,{dx:0,dy:0,scale:1,held:false});
        const mark = x=>{
            Object.assign(sim.bubbles[0],{x,y:120,vx:0,vy:0,r:15});
            const sample=bookmark(sim,20,4,0,0,{x,y:120},{hue:0,brightness:100,saturation:100});
            return {...sample,bpm:120};
        };
        const first=mark(60),last=mark(180);
        const fresh=await closeTake(samples,last,first,ctx.createImageData(240,240),()=>{});
        const film=await createImageBitmap(fresh[1+Math.floor((fresh.length-1)/2)].a);
        ctx.drawImage(film,0,0); film.close();
        if(!lit(97,46) || lit(45,30) || lit(165,30) || ctx.getImageData(120,120,1,1).data[0]>170)
            throw Error('Bubble did not travel through the return');
    }""")


def check_loop_usb(browser, url):
    page=browser.new_context().new_page()
    page.context.add_init_script("""Object.defineProperty(navigator,'serial',{value:{
      async requestPort(){
        window.packets=[];
        let input,n,received=0;
        const reply=s=>input.enqueue(new TextEncoder().encode(s+'\\n'));
        return {
          async open(){},
          readable:new ReadableStream({start(c){input=c;reply('READY '+window.receiver)}}),
          writable:new WritableStream({write(bytes){
            if(!n) {
              const line=new TextDecoder().decode(bytes);
              if(window.receiver==='WOOK1'){
                const match=/^WOOK1 ([0-9]+) ([0-9]+)\\n$/.exec(line);
                if(!match)throw Error('procedural header');
                n=Number(match[1]);window.commandCRC=Number(match[2]);
                reply('NEXT WOOK1 0');return;
              }
              if(line==='WOOK?\\n'){reply('ERROR');return;}
              if(!/^LOOP1 [0-9]{3}\\n$/.test(line))throw Error('header');
              n=Number(line.slice(6));reply('NEXT 0');return;
            }
            window.packets.push(btoa(String.fromCharCode(...bytes)));
            const i=packets.length;
            if(window.receiver==='WOOK1'){
              received+=bytes.length;
              reply(received===n?'SAVED WOOK1 '+n:'NEXT WOOK1 '+i);return;
            }
            reply(window.rejectFrame?'ERROR':i===n?'SAVED LOOP1 '+n:'NEXT '+i);
          }}),async close(){}
        }
      }
    }})""")
    page.goto(url)
    check_return(page)
    # Make every capture start in a visible tab. Another chooser stays open
    # during the saved-file checks and background tabs pause their rAF.
    page.bring_to_front()
    page.wait_for_function("!document.hidden")
    q=page.locator
    for width in (1280,390):
        page.set_viewport_size({'width':width,'height':840})
        assert q('#sendLoop').is_disabled()
        q('#reset').click()
        q('#play').click()
        q('#screen').click()
        page.wait_for_timeout(300)
        box=q('#screen').bounding_box()
        q('#screen').click(position={'x':box['width']*.73,'y':box['height']*.42})
        page.wait_for_timeout(300)
        q('#stop').click()
        q('#sendLoop').click()
        assert 'Return to opening' in q('#clipRail').get_attribute('title')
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
            check_blank_return(page)
    q('#reset').click()
    # A WOOK1-only receiver needs commands. Check that the desk's classic
    # control is usable after playing and saving a full-colour loop.
    q('#light[aria-pressed="true"]').click()
    q('#play').click()
    q('#screen').click()
    page.wait_for_timeout(300)
    q('#stop').click()
    q('#export').click()
    with page.expect_download() as command:
        q('#downloadProceduralLoop').click()
    expected = command.value.path().read_bytes()
    page.evaluate("window.receiver='WOOK1'")
    q('#sendLoop').click()
    q('#writeLoop').click()
    page.wait_for_function("!writeLoop.disabled && loopTransferStatus.innerText.includes('saved with live touch')")
    transferred = b''.join(map(base64.b64decode, page.evaluate('packets')))
    assert transferred == expected and page.evaluate('commandCRC') == zlib.crc32(expected)
    q('#closeTransfer').click()
    q('#clearLoop').click()
    q('#reset').click()
    # A classic take can require finished frames too. Its grain physics
    # survive storage even without the illuminated recorder's PNG input.
    q(".bank").nth(1).click()
    page.get_by_role("button",name="Pixel melt",exact=True).click()
    assert q('#light').get_attribute('aria-pressed')=='false'
    q('#play').click()
    q('#screen').click()
    page.wait_for_timeout(400)
    q('#stop').click()
    q('#export').click()
    assert q('#downloadProceduralLoop').is_hidden()
    q('#cacheLoop').click()
    q('#exportSaved').wait_for()
    page.goto(url+'firmware.html')
    page.evaluate("window.receiver='WOOK1'")
    q('#loopList button').filter(has_text='Send via USB').click()
    q('#writeLoop').click()
    page.wait_for_function("!writeLoop.disabled && loopTransferStatus.innerText.includes('No loop sent')")
    assert page.evaluate('packets')==[]
    print('PASS lit and classic grain saves decline WOOK1, classic commands transfer exactly with checksum',flush=True)
    page.context.close()
    print('PASS JPEG loop packets, CRC, failed and confirmed USB on desktop and phone',flush=True)
    from loop_motion import check_motion
    check_motion(browser, url)


def check_blank_return(page):
    # Use the fresh foreground recording, before creating the download tab.
    # Reset clears the desk but retains the take. Exercise every exit with an
    # actual displayed replay frame so an empty recording cannot pass.
    q=page.locator
    lit = """()=>document.getElementById('screen').getContext('2d')
        .getImageData(0,0,240,240).data.some((v,i)=>i%4!==3&&v>0)"""
    page.wait_for_function(lit)
    q('#reset').click()
    for end in ('stop','replay','clearLoop'):
        assert not page.evaluate(lit)
        q('#replay').click()
        page.wait_for_function(lit)
        q('#'+end).click()
        assert 'LIVE SIMULATOR' in q('#live').inner_text()
        assert not page.evaluate(lit), end
    assert q('#export').is_disabled()
    print('PASS replay, stop and clear on an empty live desk',flush=True)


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
    with page.expect_download() as animation:
        q('#downloadAnimation').click()
    png = animation.value.path().read_bytes()
    check_animation(png, len(packets))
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
    for width in (320,390,1180):
        page.set_viewport_size({'width':width,'height':810})
        assert q('#exportLoop').evaluate('e=>e.scrollWidth<=e.clientWidth && e.getBoundingClientRect().right<=innerWidth')
    q('#loopName').fill('Opal 🌙.bin')
    with page.expect_download() as named:
        page.keyboard.press('Enter')
    assert named.value.suggested_filename=='Opal 🌙.bin'
    assert named.value.path().read_bytes()==data
    q('#export').click()
    assert q('#loopName').input_value()=='Opal 🌙.bin'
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
    with chooser.expect_download() as animation:
        f('#loopList button').filter(has_text='Looping PNG').click()
    assert animation.value.path().read_bytes() == png
    f('#device').select_option('1.28')
    original = Path(__file__).resolve().parents[1] / 'dist/firmware-kits/1.28-1.zip'
    with chooser.expect_download() as download:
        f('#save').click()
    with ZipFile(download.value.path()) as bundle, ZipFile(original) as base:
        assert bundle.testzip() is None
        expected = {'Loops/Opal 🌙.bin'}
        if procedural:
            expected |= {'Simulator/Opal 🌙.bin', 'Simulator/Open firmware simulator.html',
                         'Simulator/README.txt'}
            assert bundle.read('Simulator/Opal 🌙.bin') == procedural
        assert set(bundle.namelist()) - set(base.namelist()) == expected
        assert bundle.read('Loops/Opal 🌙.bin') == data
        for name in base.namelist():
            assert bundle.read(name) == base.read(name)
            assert bundle.getinfo(name).external_attr == base.getinfo(name).external_attr
    f('#loopList input').uncheck()
    with chooser.expect_download() as download:
        f('#save').click()
    assert download.value.path().read_bytes() == original.read_bytes()
    # A saved illuminated loop must decline WOOK1, exactly like the
    # original desk. Never silently replace its light with classic shading.
    chooser.evaluate("window.receiver='WOOK1'")
    f('#loopList button').filter(has_text='Send via USB').click()
    f('#writeLoop').click()
    chooser.wait_for_function("!writeLoop.disabled && loopTransferStatus.innerText.includes('No loop sent')")
    assert chooser.evaluate('packets') == []
    f('#closeTransfer').click()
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
