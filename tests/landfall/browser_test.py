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
        scene(page, url)
        p=enter(page,url)
        page.set_default_timeout(7000)
        def click(name):p.get_by_role('button',name=name,exact=True).click()
        click('Region')
        p.locator('[onclick*="mandate"]').first.click()
        p.click('#approve')
        p.get_by_text('Main Street',exact=False).first.wait_for()
        click('Empire')
        refresh(p,scene(page,url,days=7,resume=True))
        assert p.evaluate("s.d===7&&!s.p[u].contract")
        p=enter(page,url)
        assert p.evaluate('s.d===7')
        refresh(p,scene(page,url,days=42,resume=True))
        click('Region')
        page.screenshot(path=f'/tmp/region{w}.png')
        p=enter(page,url,'two')
        click('Empire')
        click('Region')
        if p.locator('[onclick*="office"]').count():
            p.locator('[onclick*="office"]').click()
            p.click('#approve')
            p.wait_for_function('!busy')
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
