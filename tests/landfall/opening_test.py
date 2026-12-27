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
        p=b.new_page(viewport=dict(width=320,height=568),has_touch=True)
        p.on('pageerror',lambda e:errors.append(str(e)))
        pause_for_skip(p)
        p.goto(url+'/one')
        p.frame_locator('iframe').locator('#introExit').tap(timeout=8000)
        p.get_by_text('Games library').wait_for(timeout=8000)
        p.close()
        for path,w,h in [('one',390,844),('two',1280,760)]:
            p=b.new_page(viewport=dict(width=w,height=h))
            p.set_default_timeout(8000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            if path=='two': pause_for_skip(p)
            p.goto(url+'/'+path)
            p.frame_locator('iframe').locator('#opening').wait_for()
            f=p.frames[1]
            assert f.locator('#opening .vista .skyline').count()==1
            if path=='two':
                f.locator('#skipIntro').click()
                assert not f.locator('#opening').is_visible()
                p.clock.resume()
            f.locator('#opening').wait_for(state='hidden')
            choices=f.locator('.orchardChoices .marketSite')
            choices.first.wait_for()
            assert choices.count()==3 and not f.locator('.raceBar').count()
            assert '$18,000' in f.locator('.arrival').inner_text()
            if path=='one':
                for width,height in [(320,568),(568,320),(390,844)]:
                    p.set_viewport_size(dict(width=width,height=height))
                    # All three orchard options are visible without scrolling.
                    p.wait_for_function('''() => {
                        const frame=document.querySelector('iframe')
                        const doc=frame.contentDocument
                        const choices=doc.querySelectorAll('.orchardChoices button')
                        return frame.clientWidth===innerWidth && choices.length===3 && [...choices].every(button=>{
                            const box=button.getBoundingClientRect()
                            return box.top>=0 && box.bottom<=frame.clientHeight && box.height>=44
                                && box.left>=0 && box.right<=frame.clientWidth
                        }) && doc.documentElement.scrollWidth<=frame.clientWidth
                    }''')
            assert f.evaluate('atlasView && !trip && !s.p[u]')
            choices.first.click()
            prompt=f.locator('#verify')
            assert '$18,000' in prompt.inner_text() and '4 / 6' in prompt.inner_text()
            assert ('Start the 90-day' if path=='one' else 'Join the current') in prompt.inner_text()
            assert prompt.locator('small').first.bounding_box()['y'] < f.locator('#approve').bounding_box()['y']
            f.click('#cancel')
            assert f.evaluate('!s.p[u]')
            choices.last.click()
            f.click('#approve')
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
            first=f.locator('summary').filter(has_text='Your first move')
            first.click()
            f.evaluate('render()')  # A club revision redraws the panel.
            assert f.get_by_text('two crew points',exact=False).is_visible()
            f.get_by_text('Replay opening',exact=True).click()
            f.locator('#opening').wait_for()
            page.keyboard.press('Escape')
            f.locator('#opening').wait_for(state='hidden')
            page.close()
        assert not errors,errors
        print('PASS automatic opening, skip, replay, Escape, reduced motion, club arrival, sold home and return')
