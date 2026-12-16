import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter, refresh

with club_server() as url, sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
    for w,h,rm in [(360,740,True),(390,844,False),(1280,800,False)]:
        errors=[]
        page=b.new_page(viewport=dict(width=w,height=h),reduced_motion='reduce' if rm else 'no-preference')
        page.set_default_timeout(5500)
        page.on('pageerror',lambda e:errors.append(str(e)))
        scene(page, url, days=57)
        p=enter(page,url)
        p.evaluate('show(4)')
        page.wait_for_timeout(350)
        assert p.evaluate("sprites.size<=280 && terrain.filter(Boolean).every(t=>t.stamp&&t.stamp[1]+144<=sheets.height)")
        before=p.evaluate('JSON.stringify(s)')
        p.click('#scene')
        for n in range(1,5):
            p.click('#light')
            assert p.evaluate('sun')==n%4
        assert p.evaluate('JSON.stringify(s)')==before
        assert p.evaluate("document.body.scrollWidth===innerWidth&&$('key').getBoundingClientRect().right<$('lightbar').getBoundingClientRect().left")
        p.click('.council summary')
        p.locator('.ballot').nth(0).click()
        p.wait_for_function("!busy && s.ballots?.[terrain[sel].r]?.[u]===0")
        p.locator('.ballot').nth(2).click()
        p.wait_for_function("!busy && s.ballots?.[terrain[sel].r]?.[u]===2")
        p.click('.festival button')
        p.wait_for_function('!flight')
        assert p.evaluate('sel===census(s)[terrain[sel].r].venue')
        p.click('#light');p.click('#light')
        page.wait_for_timeout(640)
        page.screenshot(path=f'/tmp/music{w}.png')
        next_shows=p.evaluate('''[7,14,21].map(d=>culture(s.d+d,terrain[sel].r).name)''')
        assert len(set(next_shows+[p.evaluate('culture(s.d,terrain[sel].r).name')]))==4
        for expected in next_shows:
            refresh(p,scene(page,url,days=p.evaluate('s.d')+7,resume=True))
            p.evaluate('show(4)')
            assert expected in p.locator('.festival').inner_text()
        assert p.evaluate("seasonArt===3")
        p.evaluate('sun=0;draw()')
        page.wait_for_timeout(350)
        page.screenshot(path=f'/tmp/winter{w}.png')
        assert not errors,errors
        print(w,'lighting, art, elections, venue and season passed',flush=True)
        page.close()
