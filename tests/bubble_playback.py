"""A tap in Studio replay only removes a soap bubble for the current pass."""
import struct
from urllib.parse import urlsplit
from loop_motion import verify


def check_bubble_playback(source):
    page = source.context.browser.new_page(viewport={'width': 1280, 'height': 870})
    page.set_default_timeout(9000)
    local = urlsplit(source.url).netloc
    page.route('**/*', lambda r: r.continue_() if urlsplit(r.request.url).netloc == local else r.abort())
    try:
        page.goto(source.url)
        q = page.locator
        if q('#allTools').is_visible():
            q('#allTools').click()
        q('#reset').click()
        q('#freeMode').click()
        page.get_by_role('button', name='Soap bubbles', exact=True).click()
        q('#matSize').fill('235')
        screen = q('#screen')
        screen.click()
        page.wait_for_timeout(100)
        q('#play').click()
        page.wait_for_timeout(1250)
        q('#stop').click()
        page.wait_for_function("document.querySelector('#live').textContent.includes('PLAYBACK')")
        # Reset gives a repeatable pair at this size. Their bright pixels'
        # centroid sits inside the larger bubble even as the pair drifts.
        scan = """()=>{
          const canvas=document.querySelector('#screen');
          const rgba=canvas.getContext('2d').getImageData(0,0,240,240).data;
          let n=0,x=0,y=0;
          for(let k=0;k<57600;k++){
            if(Math.max(rgba[4*k],rgba[4*k+1],rgba[4*k+2])<45)continue;
            n++;x+=k%240;y+=Math.floor(k/240);
          }
          return [n,x/n,y/n];
        }"""
        page.wait_for_function("()=>parseFloat(document.querySelector('#playhead').style.left)>5")
        n, x, y = page.evaluate(scan)
        assert n > 500, n
        box = screen.bounding_box()
        page.mouse.click(box['x'] + box['width']*x/240, box['y'] + box['height']*y/240)
        page.wait_for_timeout(230)
        after = page.evaluate(scan)[0]
        # The larger bubble vanished. Its smaller neighbour remains.
        assert .06*n < after < .4*n, ('Wrong bubble coverage', after, n)
        # Do not repaint. The initial exposure must reappear on the next pass.
        page.wait_for_function("()=>parseFloat(document.querySelector('#playhead').style.left)>65")
        page.wait_for_function("()=>parseFloat(document.querySelector('#playhead').style.left)<20")
        assert page.evaluate(scan)[0] > .7*n, 'Bubble missing on wrap'
        q('#export').click()
        with page.expect_download() as pending:
            q('#downloadPendant').click()
        data = pending.value.path().read_bytes()
        trailers = verify(data)
        pairs = []
        packets = 0
        pos = 10
        for t in trailers:
            assert t[-18] == 20
            size, = struct.unpack_from('<I', data, pos)
            jpeg = data[pos+8:pos+8+size-len(t)]
            pos += 8+size
            if jpeg[2:4] != b'\xff\xef':
                continue
            assert jpeg[6:10] == b'WBP1'
            end = 4 + int.from_bytes(jpeg[4:6], 'big')
            assert 10 < end < len(jpeg) and jpeg[end] == 255
            sizes = {}
            for ident, x, y, w, h, colour in struct.iter_unpack('<HBBBBH', jpeg[10:end]):
                assert ident and w and h and x+w <= 240 and y+h <= 240
                sizes[ident] = sizes.get(ident, 0) + w*h
            assert sum(sizes.values()) <= 240*240
            if len(sizes) == 2 and max(sizes.values()) > 2*min(sizes.values()):
                pairs.append(set(sizes))
            packets += 1
        # The downloaded recording still contains both stable IDs after
        # interaction. Imported JPEG decoders can skip the APP15 segment.
        assert len(pairs) >= 10 and all(ids == pairs[0] for ids in pairs), pairs
        print('PASS Free Play soap film tap and loop restoration, WBP1 on', packets, 'frames', flush=True)
    finally:
        page.close()


def check_named_pieces(source):
    """Fish, jellies, anemones and foam keep their own IDs in a pendant file."""
    page = source.context.browser.new_page(viewport={'width': 1280, 'height': 870})
    page.set_default_timeout(9000)
    local = urlsplit(source.url).netloc
    page.route('**/*', lambda r: r.continue_() if urlsplit(r.request.url).netloc == local else r.abort())
    try:
        for name, material in (('Sea foam', 17), ('Moon jellies', 18), ('Koi', 19), ('Anemones', 20)):
            page.goto(source.url)
            q = page.locator
            if q('#allTools').is_visible():
                q('#allTools').click()
            q('#reset').click()
            q('#freeMode').click()
            tool = page.get_by_role('button', name=name, exact=True)
            for _ in range(4):
                if tool.count() and tool.is_visible():
                    break
                q('#matNext').click()
            tool.click()
            q('#matSize').fill('235')
            q('#play').click()
            q('#screen').click()
            page.wait_for_timeout(1250)
            q('#stop').click()
            page.wait_for_function("document.querySelector('#live').textContent.includes('PLAYBACK')")
            q('#export').click()
            with page.expect_download() as pending:
                q('#downloadPendant').click()
            data = pending.value.path().read_bytes()
            verify(data)
            pos, seen = 10, []
            for _ in range(int(data[6:9])):
                size, = struct.unpack_from('<I', data, pos)
                jpeg = data[pos+8:pos+8+size]
                pos += 8+size
                if jpeg[2:4] != b'\xff\xef':
                    continue
                spans = list(struct.iter_unpack('<HBBBBH', jpeg[10:4+int.from_bytes(jpeg[4:6], 'big')]))
                assert all(i & 0x8000 and i >> 10 & 31 == material and i & 1023 for i, *_ in spans), name
                assert all(w and h and x+w <= 240 and y+h <= 240 for _, x, y, w, h, _ in spans), name
                assert sum(w*h for _, _, _, w, h, _ in spans) <= 240*240, name
                boxes = any(h > 8 for *_, h, _ in spans)
                assert boxes == (material in (17, 20)), (name, 'boxes')
                seen.append({i for i, *_ in spans})
            assert len(seen) >= 8, (name, len(seen))
            # The same piece keeps its number while it moves.
            assert set.intersection(*seen[2:]), (name, 'lost its ID')
        print('PASS named foam, jellies, koi and anemones in pendant files', flush=True)
    finally:
        page.close()


def check_film_projections(page):
    result = page.evaluate("""async()=>{
      const {filmId,captureFilms,createPops,bloomFilms,grainFilms,parcelFilms,withFilms} =
        await import('./loop-bubbles.js');
      const {transport}=await import('./loop-transport.js');
      const bubble={},id=filmId(bubble),source=120*240+120;
      if(filmId({key:bubble})!==id)throw Error('Closure identity changed');
      const field={filmIds:new Uint16Array(57600),filmUnder:new Uint8Array(57600*4)};
      field.filmIds[source]=id;
      field.filmUnder.set([255,0,0,255],source*4);
      const warp={sourcePixel:new Uint16Array(57600)},pops=createPops();
      for(const x of [70,170])warp.sourcePixel[120*240+x]=source;
      const hits=(runs,xs)=>xs.every(x=>pops.hit(runs,{x,y:120})===id);
      for(const mode of [0,7,13]){
        const spans=captureFilms(field,mode,warp);
        if(!hits(spans,[70,170]))throw Error('Missing reflected hit');
        pops.pop(id);
        if(pops.hit(spans,{x:170,y:120}))throw Error('Reflected copy survived');
        pops.reset();
      }
      const ring=bloomFilms([{films:captureFilms(field,4,warp),scale:.6}]);
      if(!hits(ring,[90,150]))throw Error('Sealed ring moved without its hit');
      const bank={hasFilms:true,seeds:[{film:id},{film:id}]};
      const pixels=grainFilms({bank,points:[30,120,0,1,0,0,1,210,120,0,1,0,0,1]});
      if(!hits(pixels,[30,210]))throw Error('Detached grains lost original identity');
      const films=captureFilms(field,20),rgba=new Uint8ClampedArray(57600*4);
      rgba.set([200,200,200,255],source*4);
      const frame={films,pixels:rgba,mode:20,x:120,y:120};
      const move=transport(frame,frame);
      move(.5,new Uint8ClampedArray(rgba.length));
      if(!hits(parcelFilms(move.films),[120]))throw Error('Invisible hit during closure');
      // A film split over many paths still owns its whole starting pixel.
      const single={...frame,mode:4,pose:{rings:[{outer:114,phase:0}]}};
      const dense={...single,pixels:rgba.slice(),films:undefined};
      for(let i=0;i<16;i++)dense.pixels.set([50,90,235],(source+i)*4);
      for(const [start,end,t] of [[single,dense,0],[dense,single,1]]){
        const divide=transport(start,end,false,1);
        divide(t,new Uint8ClampedArray(rgba.length));
        if(!hits(parcelFilms(divide.films),[120]))throw Error('Lost film at split petal');
      }
      const jpeg=Uint8Array.of(255,216,255,217);
      if(withFilms(jpeg,undefined)!==jpeg)throw Error('Changed image without bubbles');
      for(let i=0;i<57600;i++)field.filmIds[i]=1+(i%239);
      const busy=captureFilms(field,20);
      if(!busy?.length||busy.length>7680)throw Error('Exceeded span budget');
      return [id,busy.length];
    }""")
    print("PASS mirror copies, sealed petals, scattered grains, transported film and bounded spans", result, flush=True)
