"""Exercise the proposed serial protocol with streams, without hardware."""
import re


def check_pendant(browser, url):
    page = browser.new_page()
    page.add_init_script("""Object.defineProperty(navigator,'serial',{value:{
      async requestPort(){
        const encode = line => new TextEncoder().encode(line);
        let input;
        window.sent = '';
        window.closedPort = false;
        return {
          async open({baudRate}) {if(baudRate!==115200) throw Error('baud')},
          readable:new ReadableStream({start(c){
            input=c;
            if(window.reply==='silent') return;
            c.enqueue(encode(window.reply==='other'?'OTHER':'READY '));
            c.enqueue(encode('CHUM1\\r\\n'));
          }}),
          writable:new WritableStream({write(bytes){
            window.sent=new TextDecoder().decode(bytes);
            input.enqueue(encode('SAVED '+(window.reply==='wrong'?'bad\\n':window.sent)));
          }}),
          async close(){window.closedPort=true}
        }
      }
    }})""")
    page.goto(url+'#chumbii')
    for width in (1280,390):
        page.set_viewport_size(dict(width=width,height=800))
        page.locator('#petEdit').click()
        if width == 1280:
            page.locator('#petPresets [value=aurora]').click()
            page.locator('#pet-curls').fill('62')
            page.locator('#petSave').click()
        else:
            page.locator('#petPresets [value=opal]').click()
            page.locator('#petLoad').click()
            assert page.locator('#petEditor').get_attribute('data-preset') == 'aurora'
            assert page.locator('#pet-curls').input_value() == '62'
        page.click('#sendPet')
        assert page.locator('#presetHueNote').is_visible()
        assert 'Part colours' in page.locator('#presetHueNote').inner_text()
        assert page.locator('#presetPanel').evaluate('p=>p.scrollWidth<=p.clientWidth')
        assert page.locator('#petFrame img').evaluate('i=>i.naturalWidth>0')
        with page.expect_download() as result:
            page.click('#savePet')
        data = result.value.path().read_text()
        assert re.fullmatch(r'CHUM1 122 [0-9a-f]{8}\n', data)
        assert result.value.suggested_filename == 'chumbii.preset'
        if width == 1280:
            first = data
            page.reload()
            continue
        assert data == first
        for reply, message in [('other','Nothing sent'),('silent','Nothing sent'),
                               ('wrong','unconfirmed'),('ok','confirmed the saved preset')]:
            page.evaluate('reply=>window.reply=reply', reply)
            page.click('#sendUSB')
            page.wait_for_function("s=>closedPort && !sendUSB.disabled && sendStatus.textContent.includes(s)",arg=message,timeout=9000)
            assert page.evaluate('window.sent') == ('' if reply in ('other','silent') else data)
        page.keyboard.press('Escape')
        assert page.locator('#petTank').is_visible()
    page.close()
    print('PASS pendant download, seed persistence and simulated USB', flush=True)
