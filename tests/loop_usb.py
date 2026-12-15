import base64
import struct
import zlib

def check_loop_usb(browser, url):
    page=browser.new_page()
    page.add_init_script("""Object.defineProperty(navigator,'serial',{value:{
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
        q('#clearLoop').click()
    page.close()
    print('PASS JPEG loop packets, CRC, failed and confirmed USB on desktop and phone',flush=True)
