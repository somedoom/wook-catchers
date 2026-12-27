"""Local-only motion transport, including the saved and file-only USB paths."""
import base64
import struct
import zlib


# A fragmented capability comes back only in response to WOOK?. A receiver
# which sends nothing before being asked would deadlock a legacy sender.
SERIAL = r"""
Object.defineProperty(navigator,'serial',{value:{
 async requestPort(){
  window.writes=[];window.closedUSB=false;
  let input,n=0,i=0,label=false;
  const reply=s=>input.enqueue(new TextEncoder().encode(s));
  return {
   async open(){},
   readable:new ReadableStream({start(c){input=c;reply('READY CHUM2\n')}}),
   writable:new WritableStream({write(bytes){
    const text=new TextDecoder().decode(bytes);
    writes.push(btoa(String.fromCharCode(...bytes)));
    if(text==='WOOK?\n'){
     if(window.plain){reply('ERROR\n');return;}
     if(window.titles){reply('READY NA');reply('ME1\r\n');}
     reply('READY MOT');reply('ION1\r\nREADY '+(window.loopsOnly?'LOOP1':'CHUM2')+'\n');return;
    }
    if(!n){
     if(!/^LOOP[12] [0-9]{3}\n$/.test(text))throw Error('Unexpected header');
     label=text.startsWith('LOOP2');
     if(label&&!window.titles)throw Error('Unnegotiated title');
     n=Number(text.slice(6));reply(label?'NEXT NAME\n':'NEXT 0\n');return;
    }
    if(label){
     label=false;reply(window.failName?'ERROR\n':'NEXT 0\n');return;
    }
    reply(++i===n?'SAVED LOOP1 '+n+'\n':'NEXT '+i+'\n');
   }}),
   async close(){window.closedUSB=true}
  }
 }
}})
"""


def verify(data):
    assert data[:6] == b'LOOP1 ' and data[9] == 10
    count = int(data[6:9])
    assert 0 < count <= 720
    pos = 10
    trailers = []
    for _ in range(count):
        n, crc = struct.unpack_from('<II', data, pos)
        frame = data[pos+8:pos+8+n]
        assert n <= 32768 and zlib.crc32(frame) == crc
        assert frame.startswith(b'\xff\xd8') and frame.endswith(b'WT02')
        size = struct.unpack_from('<H', frame, -6)[0]
        assert size in (3, 4800)
        assert frame[-20-size:-18-size] == b'\xff\xd9'
        trailers.append(frame[-18-size:])
        pos += n + 8
    assert pos == len(data) and pos <= 6*1024*1024+10
    return trailers


def send(page, message='saved with mode and material motion'):
    page.evaluate('window.closedUSB=false')
    page.locator('#writeLoop').click()
    page.wait_for_function('msg=>window.closedUSB && !writeLoop.disabled && loopTransferStatus.textContent.includes(msg)', arg=message)
    messages = [base64.b64decode(b) for b in page.evaluate('window.writes')]
    page.locator('#closeTransfer').click()
    page.locator('#loopTransfer').wait_for(state='hidden')
    return messages


def reject_bad_files(page, data):
    # Recompute the CRC for structural mutations so this exercises the
    # trailer and JPEG checks independently of transport integrity.
    end = 18 + struct.unpack_from('<I', data, 10)[0]
    def change(index, value):
        copy = bytearray(data)
        copy[index] = value
        struct.pack_into('<I', copy, 14, zlib.crc32(copy[18:end]))
        return bytes(copy)
    for index,corrupt in enumerate([data[:-1], data+b'!', b'WOOK'+data[4:], b'LOOP1 000\n'+data[10:],
                    data[:14]+bytes([data[14]^1])+data[15:], change(18,0),
                    change(end-1,0), change(end-6,5), change(end-18,21),
                    change(end-17,5), change(end-16,7), change(end-15,9),
                    change(end-14,121), change(end-9,37)]):
        page.locator('#pendantFile').set_input_files(
            {'name':'bad.bin','mimeType':'application/octet-stream','buffer':corrupt})
        page.wait_for_function("loopTransfer.open && !loopTransferStatus.textContent.includes('Checking')")
        assert 'Invalid Pendant' in page.locator('#loopTransferStatus').inner_text(), index
        assert page.locator('#writeLoop').is_disabled()
        page.locator('#closeTransfer').click()
    assert not page.evaluate('window.writes')


def verify_name(wire, plain, name):
    assert wire[:2] == [b'WOOK?\n', b'LOOP2 ' + plain[1][6:]]
    assert wire[3:] == plain[2:]  # JPEG, motion and CRC bytes unchanged.
    length, crc = struct.unpack('<II', wire[2][:8])
    payload = wire[2][8:]
    assert length == len(payload) == 576 and crc == zlib.crc32(payload)
    assert payload[:192] == name.encode('utf-8').ljust(192, b'\0')
    rows = [int.from_bytes(payload[i:i+16], 'big') for i in range(192, 576, 16)]
    # MSB first, with a margin on both edges of the 128 px display area.
    assert all(not row & ((1 << 127) | 1) for row in rows)
    assert any(rows[:12]) and any(rows[12:])
    return rows


def full_bank(data):
    # 192 packets of 32 KiB including the header. JPEG comments are legal
    # padding, so the original Studio frame and WT02 map stay decodable.
    payload = data[18:18 + struct.unpack_from('<I', data, 10)[0]]
    padding = 32768 - 8 - len(payload)
    comment = b'\xff\xfe' + struct.pack('>H', padding - 2) + bytes(padding - 4)
    padded = payload[:2] + comment + payload[2:]
    packet = struct.pack('<II', len(padded), zlib.crc32(padded)) + padded
    return b'LOOP1 192\n' + packet * 192


def check_motion(browser, url):
    context = browser.new_context(viewport={'width':1280,'height':832})
    context.add_init_script(SERIAL)
    page = context.new_page()
    page.set_default_timeout(11000)
    page.goto(url)
    page.evaluate("""async()=>{
     const {compileMotion,captureMotion}=await import('./loop-motion.js');
     const {response}=await import('./material-touch.js');
     const {grainResponse}=await import('./pixel-melt.js');
     const {liveModes}=await import('./touch-controls.js');
     const unique=new Set();
     for(let mode=0;mode<liveModes.length;mode++){
      const bytes=compileMotion({mode,fold:8,grid:6},response(2));
      const [id,fold,grid,op,radius,,,,,spring]=bytes.slice(-18);
      if(id!==mode||fold!==8||grid!==6||op>7||radius<12||radius>120||spring<4||spring>36)
        throw Error('Program range');
      unique.add(bytes.slice(-15,-6).join(','));
     }
     if(unique.size!==21)throw Error('Mode programs collapsed');
     const a={},b={},field=Uint8Array.from({length:4800},(_,i)=>i%249);
     const frames=[{a,b,t:.5},{a,b,t:.51},{a:b,returning:true}];
     captureMotion(frames,new Map([[a,{mode:5,fold:10,scatter:1.5}],[b,{mode:7,grid:5,fold:6}]]),
                          new Map([[a,response(2)],[b,field]]));
     if(frames[0].motion.at(-18)!==5||frames[0].motion.at(-13)!==160)throw Error('Iris tuning');
     for(const {motion} of frames.slice(1)){
      if(motion.at(-16)!==5 || motion.at(-18)!==7 || field.some((x,i)=>x!==motion[i]))
       throw Error('Blend or return lost the projected response');
     }
     const grains=grainResponse({bank:{seeds:[{id:2,alpha:1},{id:19,alpha:1}]},
      points:[6,0,0,1,0,0,1,0,0,0,1,0,0,1]});
     if(grains.length!==4800||grains[0]!==185||grains[3]!==168)throw Error('Grain locations');
    }""")
    q = page.locator
    if q('#allTools').is_visible():
        q('#allTools').click()
    # Reset to Studio's reproducible seed before placing the opening soap.
    q('#reset').click()
    q('#play').click()
    q('#screen').click(position={'x':136,'y':112})
    page.wait_for_timeout(340)
    page.get_by_role('button',name='Koi',exact=True).click()
    q('#screen').click(position={'x':184,'y':201})
    page.wait_for_timeout(270)
    page.get_by_role('button',name='Motion',exact=True).click()
    page.get_by_role('button',name='Mirror tiles',exact=True).click()
    q('#mirrorGrid').select_option('3')
    # A centre tap can pop the only soap film through a reflected copy.
    # Aim toward the lower-right source quadrant to keep both materials.
    q('#screen').click(position={'x':65,'y':65})
    page.wait_for_timeout(370)
    q('#stop').click()
    q('#export').click()
    assert 'Return to opening' in q('#clipRail').get_attribute('title')
    q('#loopName').fill('Koi test')
    with page.expect_download() as dl:
        q('#downloadPendant').click()
    assert dl.value.suggested_filename == 'Koi test.pendant.bin'
    data = dl.value.path().read_bytes()
    trailers = verify(data)
    assert trailers[0][:3] == bytes([168,234,43])
    assert trailers[0][-18] == trailers[-1][-18] == 20
    mixed = [t[:-18] for t in trailers if t[-18:-14] == bytes([7,10,3,2]) and len(t) == 4818]
    assert mixed, 'Missing a 3×3 Mirror tiles movement field'
    # Each cell averages a 6×6 patch of premultiplied paint. Check that
    # both the bubble and the Koi actually survived in the same reflection.
    def contains(field, target):
        return any(all(abs(a-b) <= 3 for a,b in zip(field[i:i+3], target))
                   for i in range(0, len(field), 3))
    assert any(contains(field, (168,234,43)) and contains(field, (185,128,182))
               for field in mixed), 'Missing Soap bubble or Koi touch response'
    q('#sendLoop').click()
    wire = send(page)
    assert wire[0] == b'WOOK?\n' and b''.join(wire[1:]) == data
    page.evaluate('window.titles=true')
    q('#sendLoop').click()
    assert q('#pendantTitle').input_value() == 'Koi test'
    named = send(page, 'Name saved')
    rows = verify_name(named, wire, 'Koi test')
    word = [v for v in rows if v]
    assert 7 <= len(word) <= 18 and len(set(word)) >= 6
    assert max(v.bit_length() for v in word) < 120
    q('#sendLoop').click()
    q('#pendantTitle').fill('')
    assert send(page) == wire
    q('#export').click()
    q('#cacheLoop').click()
    q('#exportSaved').wait_for()
    page.goto(url+'firmware.html')
    q('#loopList input').wait_for()
    with page.expect_download() as dl:
        q('#loopList button').filter(has_text='Pendant .bin').click()
    assert dl.value.path().read_bytes() == data
    page.evaluate('window.loopsOnly=true')
    q('#loopList button').filter(has_text='Send via USB').click()
    assert send(page) == wire
    page.evaluate('window.titles=true')
    q('#loopList button').filter(has_text='Send via USB').click()
    assert q('#pendantTitle').input_value() == 'Koi test'
    assert send(page) == named
    # Emulate an old save with no per-frame data. Its rendered JPEG route
    # must still work with a motion receiver, without claiming new physics.
    page.evaluate("""async()=>{
     const {getFiles,getFrames,saveLoop,removeLoop}=await import('./loop-files.js');
     const [f]=await getFiles(),take=await getFrames(f.id);
     for(const frame of take.timeline)delete frame.motion;
     await removeLoop(f.id);await saveLoop(f.bytes,take,f.procedural,'Before motion');
    }""")
    page.reload()
    q('#loopList input').wait_for()
    assert not q('#loopList button').filter(has_text='Pendant .bin').count()
    q('#loopList button').filter(has_text='Send via USB').click()
    old = send(page, 'saved as frames only')
    assert all(p.endswith(b'\xff\xd9') for p in old[2:])
    page.evaluate('window.titles=true')
    q('#loopList button').filter(has_text='Send via USB').click()
    verify_name(send(page,'Name saved'),old,'Before motion')
    context.close()
    # Fresh context proves the file works without a take or browser save.
    context = browser.new_context(viewport={'width':320,'height':780})
    context.add_init_script(SERIAL)
    page = context.new_page()
    page.set_default_timeout(9500)
    page.goto(url)
    q = page.locator
    page.wait_for_function("typeof pendantFile.onchange==='function'")
    reject_bad_files(page, data)
    with page.expect_file_chooser() as chooser:
        q('#openPendant').click()
    chooser.value.set_files({'name':'copy.bin','mimeType':'application/octet-stream','buffer':data})
    page.wait_for_function('loopTransfer.open && !writeLoop.disabled')
    assert page.evaluate('document.body.scrollWidth<=innerWidth && loopTransfer.scrollWidth<=loopTransfer.clientWidth')
    assert page.get_by_label('Name on pendant').bounding_box()['height'] >= 30
    page.evaluate('window.plain=true')
    assert send(page,'No loop sent') == [b'WOOK?\n']
    page.evaluate('window.plain=false')
    page.goto(url+'firmware.html')
    assert q('#savedLoops').is_hidden()
    page.wait_for_function("typeof pendantFile.onchange==='function'")
    q('#pendantFile').set_input_files({'name':'copy.bin','mimeType':'application/octet-stream','buffer':data})
    page.wait_for_function('loopTransfer.open && !writeLoop.disabled')
    assert send(page) == wire
    page.evaluate('window.titles=true')
    def upload(name):
        q('#pendantFile').set_input_files({'name':name,'mimeType':'application/octet-stream','buffer':data})
        page.wait_for_function('loopTransfer.open && !writeLoop.disabled')
        assert page.evaluate('loopTransfer.scrollWidth<=loopTransfer.clientWidth')
        assert page.get_by_label('Name on pendant').bounding_box()['height'] >= 30
    upload('Koi test.pendant.bin')
    assert send(page) == named
    upload('wook_loop_7.pendant.bin')
    assert q('#pendantTitle').input_value() == ''
    assert send(page) == wire
    upload('Moon 🌙.pendant.bin')
    assert q('#pendantTitle').input_value() == 'Moon 🌙'
    q('#pendantTitle').fill('  太陽 舞   Cafe\u0301 \u0085 🌙 ')
    verify_name(send(page),wire,'太陽 舞 Café 🌙')
    upload('🎆.pendant.bin')
    icon = verify_name(send(page),wire,'🎆')
    # Opaque colour emoji still contain interior detail after conversion.
    assert len(set(icon)) > 3
    upload('Koi test.pendant.bin')
    q('#pendantTitle').fill('🌙'*48)
    verify_name(send(page),wire,'🌙'*48)
    page.evaluate('window.failName=true')
    upload('Koi test.pendant.bin')
    assert send(page,'did not confirm') == named[:3]
    page.evaluate('window.failName=false')
    q('#pendantFile').set_input_files({'name':'Full.pendant.bin','mimeType':'application/octet-stream',
                                       'buffer':full_bank(data)})
    page.wait_for_function('loopTransfer.open && !writeLoop.disabled')
    assert send(page,'Over 6 MiB with the name') == [b'WOOK?\n']
    context.close()
    print('PASS NAME1 direct, saved and imported names, UTF-8, CRC, rejection, blank and legacy compatibility',flush=True)
    print('PASS WT02 programs, mixed return, direct/saved/file USB identity, malformed files and legacy fallback', flush=True)
