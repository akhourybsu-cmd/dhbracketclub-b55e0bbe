import os
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

fixture = Path(__file__).resolve().with_name('club_fixture.mjs')
child = subprocess.Popen(['node', str(fixture)], stdout=subprocess.PIPE, text=True)
try:
    port=int(child.stdout.readline())
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
        errors=[]
        def player(path,width):
            p=b.new_page(viewport={'width':width,'height':810},reduced_motion='reduce')
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.set_default_timeout(6500)
            p.goto('http://127.0.0.1:'+str(port)+'/'+path)
            p.frame_locator('iframe').locator('.orchardChoices button').first.wait_for()
            return p,p.frames[1]
        pa,fa=player('one',390)
        pa.screenshot(path='/tmp/landfall-first.png')
        # The whole viewport belongs to Landfall, including before joining.
        fa.click('#menuToggle')
        assert not fa.locator('#menuGuide').is_visible()
        assert fa.get_by_role('button',name='Back to DH Games').is_visible()
        pa.keyboard.press('Escape')
        fa.locator('#gameMenu').wait_for(state='hidden')
        # Rotation should leave the full welcome panel and the map usable.
        pa.set_viewport_size({'width':568,'height':320})
        fa.wait_for_function("innerWidth===568 && innerHeight===320")
        assert fa.evaluate("""() => {
            const aside = document.querySelector('aside').getBoundingClientRect()
            return aside.bottom === innerHeight && aside.height >= 200
        }""")
        fa.locator('.orchardChoices button').first.click()
        fa.click('#approve')
        fa.wait_for_function('s.p[u] && rev===1')
        for width,height in [(568,320),(667,375),(844,390),(320,568),(390,810)]:
            pa.set_viewport_size({'width':width,'height':height})
            fa.wait_for_function("width=>innerWidth===width && !drawFrame",arg=width)
            assert fa.evaluate("""() => {
                const rect = id => document.getElementById(id).getBoundingClientRect()
                const controls = rect('controls'), light = rect('lightbar')
                const map = document.querySelector('canvas').getBoundingClientRect()
                const center = document.elementFromPoint(map.x+map.width/2,map.y+map.height/2)
                return controls.height <= 50 && controls.right <= rect('expand').left
                    && light.width > 0 && rect('key').right <= light.left
                    && light.right <= rect('zoom').left && center === cv
                    && document.body.scrollWidth === innerWidth
            }"""), (width,height)
        pb,fb=player('two',1280)
        fb.locator('.orchardChoices button').first.click()
        fb.click('#approve')
        fb.wait_for_function('s.p[u] && rev===2')
        fa.click('#menuToggle')
        fa.get_by_text('Live',exact=True).wait_for()
        fa.get_by_role('button',name='Resume').click()
        fa.wait_for_function('rev===2')
        lot=fa.evaluate('s.p[u].home+1')
        for f in (fa,fb):f.evaluate('i=>focusLot(i)',lot)
        fa.get_by_text('Land only',exact=False).first.click()
        fa.click('#approve')
        fa.wait_for_function('rev===3')

        fb.wait_for_function('rev===3')
        assert fb.evaluate('s.lots[sel].o!==u && s.p[u].cash===18000')
        fa.locator('.offerTiles button').first.click()
        fa.click('#approve')
        fa.wait_for_function('rev===4')
        fb.wait_for_function('rev===4 && s.lots[sel].lv===1',timeout=2500)
        fa.locator('summary:has-text("Sell this property")').click()
        fa.get_by_text('List for sale',exact=True).click()
        fa.click('#approve')
        fa.wait_for_function('rev===5')

        fb.wait_for_function('rev===5')
        fb.locator('#workOrders button:has-text("Buy listing")').click()
        fb.locator('#approve').click()
        fb.wait_for_function('rev===6 && s.lots[sel].o===u')
        fa.wait_for_function('rev===6 && s.lots[sel].o!==u',timeout=2500)
        fb.locator('summary:has-text("Sell this property")').click()
        ask = str(int(fb.locator('#ask').input_value())-100)
        fb.locator('#ask').fill(ask)
        fa.evaluate("send('fund',0,true)")
        fb.wait_for_function('rev===7',timeout=2500)
        assert fb.locator('#ask').is_visible() and fb.locator('#ask').input_value()==ask
        fb.get_by_text('List for sale',exact=True).click()
        fb.click('#approve')
        fa.wait_for_function('rev===8',timeout=2500)
        fa.locator('#workOrders button:has-text("Buy listing")').click()
        fa.locator('#approve').wait_for()
        fb.evaluate("send('list',0,true)")
        fa.wait_for_function('rev===9 && !document.getElementById("verify").open',timeout=2500)
        pa.evaluate('window.drop()')
        fa.click('#menuToggle')
        fa.get_by_text('Periodic sync',exact=True).wait_for()
        fa.get_by_role('button',name='Resume').click()
        fb.evaluate("send('shield',0,true)")
        fa.wait_for_function('rev===10',timeout=8500)
        fa.evaluate('show(3)')
        fa.get_by_text('Club activity',exact=True).wait_for()
        pa.reload()
        pa.frame_locator('iframe').get_by_text('Empire',exact=True).click()
        fa=pa.frames[1]
        fa.wait_for_function('rev===10')
        assert fa.evaluate('i=>s.lots[i].o!==u && book(s,u).ids.length===1',lot)
        for f in (fa,fb):f.evaluate('i=>{focusLot(i);show(4)}',lot)
        fb.locator('.council summary').click()
        fb.locator('.ballot').first.click()
        fa.wait_for_function('rev===11 && countVotes(s,census(s)[terrain[sel].r])[0]===1',timeout=2500)
        fb.locator('.ballot').nth(1).click()
        fa.wait_for_function('rev===12 && countVotes(s,census(s)[terrain[sel].r]).join()==="0,1,0"',timeout=2500)
        assert fa.evaluate('tab===4')
        fb.locator('#tabs button:has-text("Parcel")').click()
        fb.locator('button:has-text("Borrow up to")').click()
        fb.click('#approve')
        fa.wait_for_function('rev===13 && s.lots[sel].debt>0',timeout=2500)
        fb.locator('button:has-text("Repay")').click()
        fa.wait_for_function('rev===14 && !s.lots[sel].debt',timeout=2500)
        for page in (pa,pb):
            assert not page.locator('header').count()
            assert page.locator('iframe').bounding_box()==dict(x=0,y=0,**page.viewport_size)
            assert page.frames[1].evaluate("!document.body.innerText.match(/practice|switch player|[+] Day|[+] Week/i)")
        pa.reload()
        pa.frame_locator('iframe').get_by_text('Empire',exact=True).wait_for()
        assert pa.frames[1].evaluate("rev===14 && !!s.p[u]")
        assert pa.frames[1].evaluate("serverEpoch>0 && clockText().includes('Close in')")
        # A bad local clock must not accelerate the close or the displayed countdown.
        assert pa.frames[1].evaluate("()=>{const before=clockText();Date.now=()=>9999999999999;return before===clockText()}")
        for page in (pa,pb):
            f=page.frames[1]
            f.click('#expand')
            f.click('#menuToggle')
            f.click('#menuGuide')
            assert f.evaluate("tab===5 && !document.body.classList.contains('expanded')")
            f.click('#menuToggle')
            f.get_by_role('button',name='Back to DH Games').click()
            page.get_by_text('Games library').wait_for()
            assert page.locator('iframe').count()==0
        assert not errors,errors
        print('PASS two browser contexts, React frame bridge, live join, purchase, build, listing, resale, draft, stale modal, fallback, league, reload, vote changes, mortgage and repayment')
finally:
    child.terminate()
    child.wait(timeout=15)
