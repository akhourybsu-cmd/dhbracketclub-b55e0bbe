import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter, refresh

with club_server() as url, sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
    for w,h in [(360,740),(390,844),(1366,768)]:
        page=b.new_page(viewport=dict(width=w,height=h))
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.set_default_timeout(7000)
        scene(page, url)
        p=enter(page,url)
        def click(name):p.get_by_role('button',name=name,exact=True).click()
        p.locator('#atlas canvas').first.click(position={'x':p.evaluate('cv.clientWidth/2+z'),'y':p.evaluate('cv.clientHeight/2')})
        p.click('text=Buy land')
        p.locator('button[onclick*="build"]').first.click()
        p.click('text=List for sale')
        p.wait_for_function('s.lots[sel].ask > 0 && !busy')
        p=enter(page,url,'two')
        click('Market')
        p.locator('#panel .row button').first.click()
        p.click('text=Buy listing')
        p.click('#approve')
        p.wait_for_function("s.lots[sel].o===u&&book(s,u).ids.length===2")
        click('Country')
        p.wait_for_function('!flight')
        assert p.evaluate("labels.length===24&&labels.every(q=>q.x>=q.len/2&&q.x+q.len/2<cv.clientWidth)")
        p.locator('#key').click()
        assert p.locator('.places button').count()==24
        p.locator('.places button').nth(15).click()
        assert p.evaluate("terrain[sel].r===15&&tab===4")
        p.locator('#owners button').nth(1).click()
        assert p.evaluate("mode==='Owners'&&filter===0")
        click('Home')
        p.locator('#controls button').nth(2).click()
        p.locator('.modes button').nth(3).click()
        assert p.evaluate("mode==='Best use'&&layer")
        click('Home')
        refresh(p,scene(page,url,companies=10,resume=True))
        assert p.locator('#owners button').count()==10
        assert p.evaluate('new Set(Object.values(s.p).map(paintOf)).size===10')
        assert p.evaluate('new Set(Object.values(s.p).map(code)).size===10')
        click('Country')
        p.wait_for_function('!flight')
        assert p.evaluate('markerRects.every(m=>labels.every(l=>Math.abs(m.x-l.x)>=l.len/2+12||Math.abs(m.y-l.y)>=19))')
        assert p.evaluate("document.body.scrollWidth===innerWidth")
        assert not errors,errors
        print(w,'atlas, 10 companies and resale passed')
        page.close()
    page=b.new_page(viewport=dict(width=1210,height=806))
    page.on('pageerror',lambda e: errors.append(str(e)))
    scene(page,url,days=57)
    p=enter(page,url)
    assert p.evaluate('s.d===57')
    p.evaluate('show(4)')
    page.screenshot(path='/tmp/Landfall-City.png')
    refresh(p,scene(page,url,days=58,resume=True))
    p=enter(page,url)
    assert p.evaluate('s.d===58')
    assert not errors,errors
    print('City reload passed')
