"""Check the actual 240px paint surface and its automatic and manual brush controls."""

# Access the same stroke path as pointer input without animation clocks racing
# the readback. Only this fixture page gets the additional method.
FIXTURE = """
globalThis.checkPaint=()=>{
  function lit(){
    const data=ctx.getImageData(0,0,240,240).data;
    let count=0;
    for(let y=0;y<240;y++)for(let x=0;x<240;x++){
      if((x-120)**2+(y-120)**2>=120**2)continue;
      const i=4*(y*240+x);
      if(data[i]>=8||data[i+1]>=4||data[i+2]>=8)count++;
    }
    return count;
  }
  let pairs=0;
  for(const m of visibleModes)for(const j of shelfIds){
    $('reset').click();chooseMode(m);chooseMaterial(j);drawLive();
    const label=liveModes[m].name+' / '+materials[j][0];
    if(lit())throw Error('Lit before painting '+label);
    if(!$('matSize').validity.valid||materialSize!==$('matSize').valueAsNumber||
       $('matSizeValue').value!==materialSize+'%')throw Error('Invalid brush '+label);
    let previous=null;
    for(const p of [{x:86,y:106},{x:121,y:122},{x:152,y:110}]){
      place(p,.65,previous);previous=p;
    }
    releasePaint(3);
    if(brushDistance)throw Error('Stale stroke spacing '+label);
    const flow=m===3?water:m===FREE_PLAY?null:modeFlow.set(m,flowTime,fold,gesture);
    if(isParticleEye(m))irisParticles.advance(.06,flow);
    physics.advance(.06,flow);flowTime+=.06;drawLive();
    if(lit()<20)throw Error('Missing RGB565 stroke '+label);
    pairs++;
  }
  // A released 62px drag must fit even the original 60px WOOK checkpoint.
  $('reset').click();chooseMaterial(18);
  const start={x:90,y:120};
  place(start);place({x:152,y:120},.5,start);
  if(brushDistance!==62)throw Error('Expected an unbroken jelly stroke');
  releasePaint(3);
  if(brushDistance)throw Error('Large brush leaked into checkpoint');
  return pairs;
};
"""


def check_paint_fit(browser, url):
    page = browser.new_page(viewport={"width": 1440, "height": 980})
    try:
        check_controls(page, url)
    finally:
        page.close()


def check_controls(page, url):
    def expose(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() + FIXTURE)

    page.route("**/studio.js?*", expose)
    page.goto(url)
    page.wait_for_function("typeof checkPaint==='function'")
    slider, auto = page.locator("#matSize"), page.locator("#fitBrush")
    assert auto.is_checked() and slider.input_value() == "120"
    slider.press("ArrowLeft")
    assert not auto.is_checked()
    page.get_by_role("button", name="Koi", exact=True).click()
    page.get_by_role("button", name="Motion", exact=True).click()
    page.get_by_role("button", name="Mirror tiles", exact=True).click()
    assert slider.input_value() == "115"
    auto.check()
    assert slider.input_value() == "150"
    page.locator("#mirrorGrid").select_option("6")
    assert slider.input_value() == "175"
    assert page.evaluate("checkPaint()") == 120
    print("PASS automatic size, manual override and visible RGB565 strokes for 120 pairs", flush=True)
