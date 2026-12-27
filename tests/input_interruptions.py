"""Simulate an interrupted contact before the platform delivers pointerup."""


def interrupt(window, signal):
    assert signal in ("blur", "hidden")
    window.evaluate("""signal=>{
      if(signal==='blur'){window.dispatchEvent(new Event('blur'));return}
      const before=Object.getOwnPropertyDescriptor(document,'hidden');
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      try{document.dispatchEvent(new Event('visibilitychange'))}
      finally{
        if(before)Object.defineProperty(document,'hidden',before);
        else delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      }
    }""", signal)


def check_interrupted_drag(page, window, canvas):
    """Verify capture ends on cancellation and the next press still works."""
    box = canvas.bounding_box()
    for signal in ('blur', 'hidden'):
        canvas.evaluate("""c=>c.addEventListener('pointerdown', e=>c.heldId=e.pointerId,{once:true})""")
        x, y = box['x'] + box['width']*.55, box['y'] + box['height']*.51
        page.mouse.move(x, y)
        page.mouse.down()
        try:
            page.mouse.move(x + box['width']*.07, y, steps=3)
            assert canvas.evaluate("c=>c.hasPointerCapture(c.heldId)"), signal
            interrupt(window, signal)
            assert canvas.evaluate("c=>!c.hasPointerCapture(c.heldId)"), signal
        finally:
            page.mouse.up()
