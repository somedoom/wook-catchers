def check_pixel_melt(browser, url):
    page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    page.evaluate("""async () => {
      const {makePixelMelt,makeGrainReturn} = await import('./pixel-melt.js');
      const {tiltVector} = await import('./tilt.js');
      const canvas = () => {
        const c=document.createElement('canvas');
        c.width=c.height=240;
        return c.getContext('2d',{willReadFrequently:true});
      };
      const raw=canvas(),dst=canvas(),ids=new Uint8Array(240*240).fill(5);
      const melt=makePixelMelt();
      const down={x:0,y:1},left={x:-1,y:0};
      let clock=0;
      function run(steps,g=down){
        while(steps--){
          dst.clearRect(0,0,240,240);
          melt.draw(dst,raw.canvas,clock+=1000/30,ids,g);
        }
        return melt.pose;
      }
      function check(pose,count){
        const p=pose.points;
        if(p.length!==count*7||!p.every(Number.isFinite))throw Error('Lost a grain');
        let x=0,y=0;
        for(let i=0;i<p.length;i+=7){
          x+=p[i];y+=p[i+1];
          if(Math.hypot(p[i]-120,p[i+1]-120)>119)throw Error('Off the rim');
        }
        return [x/count,y/count];
      }
      if(run(1).points.length)throw Error('Paint appeared on an empty screen');
      const v=tiltVector(0,90,90);
      if(Math.abs(v.x)>.001||Math.abs(v.y+1)>.001||tiltVector(0,0,0).y!==0)
        throw Error('Incorrect rotation or level gravity');
      raw.fillStyle='#d72';raw.fillRect(63,60,115,95);
      raw.fillStyle='#28f';raw.fillRect(63,60,48,95);
      melt.deposit(120,120,120,clock);
      const initial=run(1),n=initial.points.length/7;
      const original=dst.canvas.toDataURL();
      const settled=run(145);
      if(n<400||check(settled,n)[1]<185)throw Error('Did not form a pile');
      const rest=run(24);
      if(!rest.points.every((v,i)=>v===settled.points[i]))throw Error('Pile still moving');
      const tipped=run(130,left);
      if(check(tipped,n)[0]>53)throw Error('Gravity failed to turn the pile');
      const project=makeGrainReturn(tipped,settled,1.5);
      for(let j=1;j<18;j++)check(project(j/18),n);
      melt.reform(true,clock);
      const back=run(35);
      check(back,n);
      if(dst.canvas.toDataURL()!==original)throw Error('Source texture lost');
      melt.reform(false,clock);
      if(check(run(145,{x:0,y:-1}),n)[1]>55)throw Error('Second melt failed');
      melt.reset();
      if(run(1).points.length)throw Error('Reset left loose grains');
    }""")
    q = page.locator
    q(".bank").nth(1).click()
    page.get_by_role("button",name="Pixel melt",exact=True).click()
    assert q("#grainControls").is_visible()
    assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.evaluate("""() => {
      window.DeviceOrientationEvent={requestPermission:async()=>'granted'};
      window.orient=(beta,gamma)=>dispatchEvent(Object.assign(new Event('deviceorientation'),{beta,gamma}));
    }""")
    q("#phoneTilt").click()
    page.evaluate("orient(0,70)")
    assert q("#phoneTilt").get_attribute("aria-pressed")=="true"
    assert page.evaluate("Math.abs(parseFloat(getComputedStyle(gravityArrow).transform.split('(')[1]))<0.01")
    q("#phoneTilt").click()
    q("#tipScreen").click()
    q("#screen").tap()
    assert page.evaluate("!document.querySelector('#screen').getContext('2d').getImageData(0,0,240,240).data.some((x,i)=>i%4!==3&&x)")
    q("#paintGrains").click()
    q("#play").click()
    q("#screen").tap()
    page.wait_for_timeout(900)
    q("#flipGrains").click()
    page.wait_for_timeout(750)
    q("#reformGrains").click()
    assert q("#reformGrains").inner_text()=="Melt again"
    q("#reformGrains").click()
    page.wait_for_timeout(550)
    q("#stop").click()
    page.wait_for_function("document.querySelector('#live').textContent.includes('PLAYBACK')")
    assert q("#grainTools").is_hidden()
    assert "Return to opening" in q("#clipRail").get_attribute("title")
    q("#screen").tap()
    q("#stop").click()
    q("#reset").click()
    assert not q("#grainControls").is_visible()
    assert not errors, errors
    page.close()
    print("PASS Pixel melt, stable pile, tilt, reconstruction, contact and replay",flush=True)
