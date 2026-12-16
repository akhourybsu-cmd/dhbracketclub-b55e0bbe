import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter

with club_server() as url, sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROME") or None,args=['--no-sandbox'])
    for w,h,reduced in [(390,844,False),(1280,810,False),(360,740,True),(844,390,True)]:
        errors=[]
        page=b.new_page(viewport=dict(width=w,height=h),has_touch=True,reduced_motion='reduce' if reduced else 'no-preference')
        page.set_default_timeout(4500)
        page.on('pageerror',lambda e:errors.append(str(e)))
        scene(page, url, days=57)
        p=enter(page,url)
        def click(n):p.get_by_role('button',name=n,exact=True).click()
        def rest():p.wait_for_function('!flight&&!glide&&!drawFrame')
        def centered():return p.evaluate('Math.abs(cx-terrain[sel].x-.5)<.001&&Math.abs(cy-terrain[sel].y-.5)<.001')
        p.evaluate('show(4)')
        click('Market')
        click('For sale')
        entries=p.locator('[data-lot]')
        assert entries.count()>1
        p.wait_for_function("!document.getElementById('panel').getAnimations().length")
        p.evaluate("panelHost.scrollTop=panelHost.scrollHeight")
        initial=p.evaluate("panelHost.scrollTop")
        entries.last.click()
        rest()
        assert centered()
        saved=p.evaluate('trip.scroll')
        before=p.evaluate('sel')
        click('Previous property')
        rest()
        assert centered() and p.evaluate('sel')!=before
        click('Next property')
        rest()
        assert p.evaluate('sel')==before
        p.locator('.trail button').first.click()
        rest()
        assert p.evaluate('tab===2')
        p.wait_for_function("!document.getElementById('panel').getAnimations().length")
        restored=p.evaluate('panelHost.scrollTop')
        assert abs(restored-initial)<3,(w, initial, saved, restored)
        click('Home')
        rest()
        p.evaluate('focusLot(Object.values(s.p).find(player=>player!==s.p[u]).home)')
        assert p.evaluate('!flight' if reduced else 'flight>0')
        if not reduced:
            page.wait_for_timeout(85)
            p.evaluate('home()')
        rest()
        assert centered()
        click('Expand map')
        page.wait_for_timeout(210)
        assert p.evaluate("document.body.classList.contains('expanded')&&cv.clientHeight>180")
        click('Restore panels')
        page.wait_for_timeout(210)
        click('Home');rest()
        box=p.locator('#atlas canvas').first.bounding_box()
        x=box['x']+box['width']/2;y=box['y']+box['height']/2
        old=p.evaluate('[cx,cy,z]')
        page.mouse.move(x+35,y)
        page.mouse.wheel(0,90)
        page.wait_for_timeout(250)
        rest()
        assert p.evaluate('z')<old[2]
        assert abs(p.evaluate('cx+35/z')-old[0]-35/old[2])<.05
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+84,y+8,steps=6)
        page.mouse.up()
        rest()
        assert p.evaluate("!$('locate').hidden")
        click('Return to selected lot')
        rest()
        assert centered()
        p.evaluate('world()');rest()
        assert p.evaluate('atlasView&&labels.length===24')
        click('Home');rest()
        assert centered()
        if w==390:
            session=page.context.new_cdp_session(page)
            def touch(action,points):
                session.send("Input.dispatchTouchEvent",dict(type=action,touchPoints=[dict(x=a,y=b,id=i) for i,(a,b) in enumerate(points)]))
            original=p.evaluate('[cx,cy,z]')
            touch('touchStart',[(x-20,y),(x+60,y)])
            touch('touchMove',[(x-36,y),(x+76,y)])
            touch('touchEnd',[])
            rest()
            assert p.evaluate('z')>original[2]*1.2
            assert abs(p.evaluate('cx+20/z')-original[0]-20/original[2])<.05
            assert p.evaluate('pointers.size===0')
        p.evaluate("show(0)")
        assert p.evaluate("document.body.scrollWidth===innerWidth")
        assert not errors,errors
        print(w,h,'reduced' if reduced else 'motion','passed',flush=True)
        page.close()
