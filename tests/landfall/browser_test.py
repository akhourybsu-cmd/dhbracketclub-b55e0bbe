import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter, refresh

with club_server() as url, sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
    for w,h in [(390,844),(1366,768)]:
        page=b.new_page(viewport=dict(width=w,height=h))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        scene(page, url, mandate=0)
        p=enter(page,url)
        page.set_default_timeout(7000)
        def click(name):p.get_by_role('button',name=name,exact=True).click()
        click('Region')
        # Existing contracts keep their original obligations on conversion.
        assert p.evaluate("s.p[u].contract.n===0 && s.p[u].contract.end===5")
        assert 'Main Street' in p.locator('#contracts').text_content()
        assert not p.locator('[onclick*="mandate"]').count()
        click('Empire')
        refresh(p,scene(page,url,days=7,resume=True))
        assert p.evaluate("s.d===7 && !s.p[u].contract && s.p[u].lastContract==='Day 5 · Main Street missed −$700'")
        click('Region')
        assert 'Main Street missed −$700' in p.locator('#contracts').text_content()
        p=enter(page,url)
        assert p.evaluate('s.d===7')
        refresh(p,scene(page,url,days=42,resume=True))
        click('Region')
        page.screenshot(path=f'/tmp/region{w}.png')
        district=p.evaluate('sel')
        p=enter(page,url,'two')
        click('Empire')
        p.evaluate('i=>focusLot(i)',district)
        click('Region')
        p.locator('summary').filter(has_text='Regional projects').click()
        prior=p.evaluate('s.p[u].cash')
        p.locator('button:has-text("Open office")').click()
        p.click('#approve')
        p.wait_for_function('!busy && s.p[u].offices?.includes(terrain[sel].r)')
        assert p.evaluate('s.p[u].cash')==prior-4800
        click('League')
        click('Country')
        click('Market')
        click('Guide')
        assert p.evaluate("document.body.scrollWidth===innerWidth")
        assert not errors,errors
        refresh(p,scene(page,url,days=90,resume=True))
        assert p.evaluate('s.d===90')
        assert 'season champion' in p.locator('#panel').inner_text().lower()
        assert not p.locator('button[onclick^="send("]:enabled').count()
        assert not errors,errors
        print(w,'Season finished')
        page.close()
