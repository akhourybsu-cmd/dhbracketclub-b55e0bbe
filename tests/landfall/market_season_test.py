"""Two authenticated fixture identities through the real React bridge and local PostgreSQL."""
import os
from playwright.sync_api import sync_playwright
from scene_fixture import club_server

os.environ['LANDFALL_MARKET_TEST'] = '1'
with club_server() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME') or None, args=['--no-sandbox'])
    errors = []

    def enter(user, width, height):
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=True, reduced_motion='reduce')
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_default_timeout(12000)
        page.goto(url + '/' + user)
        page.frame_locator('iframe').locator('.marketSite').first.wait_for()
        frame = page.frames[1]
        assert frame.locator('.marketSite').count() == 3
        frame.locator('.marketSite').first.tap()
        frame.tap('#approve')
        frame.wait_for_function('s.p[u] && !busy')
        return page, frame

    a, f = enter('one', 375, 760)
    b, g = enter('two', 1280, 800)
    f.wait_for_function('Object.keys(s.p).length===2 && !busy')
    f.tap('button:has-text("Compare your first")')
    assert f.locator('.exchangeNav button').count() == 6
    assert f.locator('.marketSheet .marketStep').count() == 6
    f.tap('.marketStep')
    assert f.locator('#verify .projectOutlook').count() == 1
    f.tap('#cancel')
    f.tap('#controls button:has-text("Home")')
    for tier in [2, 3]:
        f.tap('#workOrders .offerTiles button')
        f.tap('#approve')
        f.wait_for_function('tier => s.lots[sel]?.lv===tier && !busy', arg=tier)
    assert f.evaluate('s.p[u].cash') == 10200
    f.tap('button:has-text("Compare 1 tier")')
    f.tap('#approve')
    f.wait_for_function('s.lots[sel].reserved===1 && !busy')
    g.wait_for_function('Object.values(s.lots).some(l=>l.reserved===1) && !busy')
    f.evaluate('focusLot(terrain[sel].near[0])')
    f.tap('#workOrders button:has-text("Builder yard")')
    f.tap('button:has-text("Schedule instead")')
    f.tap('#approve')
    f.wait_for_function('s.p[u].queue.length===1 && !busy')
    a.reload()
    frame = a.frame_locator('iframe')
    frame.locator('#tabs button:has-text("Market")').tap()
    frame.locator('.exchangeNav button:has-text("Queue")').tap()
    assert 'Builder yard' in frame.locator('#panel').inner_text()
    frame.locator('#tabs button:has-text("Guide")').tap()
    frame.get_by_role('button', name='Classic', exact=True).tap()
    frame.locator('button[onclick*="join"]').tap()
    frame.locator('#tabs button:has-text("Empire")').tap()
    assert a.frames[1].evaluate('!s.economy && s.p[u].cash === 18000')
    frame.get_by_role('button', name='Market Season', exact=True).tap()
    frame.locator('#tabs button:has-text("Market")').tap()
    f = a.frames[1]
    assert f.evaluate('s.p[u].cash===10200 && s.lots[sel].reserved===1 && s.p[u].queue.length===1')
    f.tap('.exchangeNav button:has-text("Queue")')
    f.tap('button:has-text("Remove order")')
    f.tap('#approve')
    f.wait_for_function('!s.p[u].queue.length && !busy')
    for page, current in [(a,f),(b,g)]:
        for tab in range(1,7):
            current.tap(f'#tabs button:nth-child({tab})')
            assert current.evaluate("document.body.scrollWidth<=innerWidth && $('panel').scrollWidth<=$('panel').clientWidth+1")
        assert page.get_by_text('← DH Games').is_visible()
    assert not errors, errors
    browser.close()
    print('Market Season browser interaction and race isolation passed.')
