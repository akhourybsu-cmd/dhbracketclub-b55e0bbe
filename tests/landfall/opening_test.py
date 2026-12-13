import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter

def pause_for_skip(page):
    # Keep the real skip button available even on a loaded CI machine.
    # The non-skip cases still exercise the original 1.8-second sequence.
    page.clock.install(time='2026-12-01T00:00:00Z')
    page.clock.pause_at('2026-12-01T00:01:00Z')


with club_server() as url:
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
        errors=[]
        for path,w,h in [('one',390,844),('two',1280,760)]:
            p=b.new_page(viewport=dict(width=w,height=h))
            p.set_default_timeout(8000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            if path=='two': pause_for_skip(p)
            p.goto(url+'/'+path)
            p.frame_locator('iframe').locator('#opening').wait_for()
            f=p.frames[1]
            if path=='two':
                f.locator('#skipIntro').click()
                assert not f.locator('#opening').is_visible()
                p.clock.resume()
            f.locator('#opening').wait_for(state='hidden')
            join=f.locator('button[onclick*="join"]')
            join.wait_for()
            assert f.evaluate('atlasView && !trip && !s.p[u]')
            join.click()
            f.wait_for_function('s.p[u] && flight>0')
            if path=='two':p.emulate_media(reduced_motion='reduce')
            f.wait_for_function('!flight && sel===s.p[u].home && !atlasView && z>=59')
            assert f.evaluate('!trip && Math.abs(cx-terrain[sel].x-.5)<.001')
            p.reload()
            p.frame_locator('iframe').get_by_text('Empire',exact=True).wait_for()
            assert p.frames[1].evaluate('!film.open && !flight && sel===s.p[u].home')
            p.close()
        for w,h,skip,reduce in [(390,844,False,False),(1280,760,True,False),(844,390,False,True)]:
            page=b.new_page(viewport=dict(width=w,height=h),reduced_motion='reduce' if reduce else 'no-preference')
            page.on('pageerror',lambda e:errors.append(str(e)))
            scene(page,url,sold=True)
            f=enter(page,url)
            assert f.evaluate('!film.open && !flight && s.lots[sel].o===u && sel!==s.p[u].home')
            f.get_by_text('Guide',exact=True).click()
            f.get_by_text('Replay opening',exact=True).click()
            f.locator('#opening').wait_for()
            page.keyboard.press('Escape')
            f.locator('#opening').wait_for(state='hidden')
            page.close()
        assert not errors,errors
        print('PASS automatic opening, skip, replay, Escape, reduced motion, club arrival, sold home and return')
