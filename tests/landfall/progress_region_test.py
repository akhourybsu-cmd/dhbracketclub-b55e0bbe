"""Existing obligations, rolling outside orders, maintenance and deadline checks."""
import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter, refresh


with club_server() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME') or None, args=['--no-sandbox'])
    page = browser.new_page(viewport=dict(width=360, height=740), has_touch=True, reduced_motion='reduce')
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    scene(page, url, mandate=1)
    f = enter(page, url)

    def tab(name):
        f.locator('#tabs').get_by_role('button',name=name,exact=True).tap()

    def advance(day):
        refresh(f, scene(page, url, days=day, resume=True))

    tab('Empire')
    f.get_by_text('Freight network · Due at close 5', exact=False).tap()
    assert f.evaluate('tab===4')
    assert 'Freight network' in f.locator('#contracts').text_content()
    assert f.evaluate('s.p[u].cash===18000 && s.p[u].contract.end===5')
    assert not f.locator('[onclick*="mandate"]').count()
    f.get_by_text('Inspect Depot site', exact=False).tap()
    f.tap('.offerTiles button:has-text("Depot")')
    f.tap('#approve')
    f.wait_for_function('!busy && s.lots[sel].b===4')
    f.get_by_text('Pause care', exact=False).tap()
    f.wait_for_function('!busy && !s.lots[sel].care')
    tab('Region')
    assert f.locator('#contracts progress').get_attribute('value') == '2'
    assert 'On track' in f.locator('#contracts').text_content()
    # Wear happens after the deadline check. Condition at close five is 80%.
    advance(5)
    assert 'delivered +$2100' in f.locator('#contracts').text_content()
    assert f.evaluate('s.lots[sel].hp===75 && !s.p[u].contract')
    assert int(f.locator('#cupRace progress').get_attribute('value')) > 0

    # One purchased upgrade brings the company to three tiers. An outside
    # buyer cannot take a damaged tier before repairs, even on signing day.
    tab('Parcel')
    f.tap('.offerTiles button')
    f.tap('#approve')
    f.wait_for_function('!busy && s.lots[sel].lv===2')
    assert not f.locator('[onclick*="orderPreview"]').count()
    f.tap('button:has-text("Repair")')
    f.wait_for_function('!busy && s.lots[sel].hp===100')
    f.tap('button:has-text("Compare 1 tier")')
    assert 'close 10' in f.locator('#verify').inner_text()
    f.tap('#approve')
    f.wait_for_function('!busy && s.lots[sel].reserved===1')
    f.tap('button:has-text("Pause care")')
    f.wait_for_function('!busy && !s.lots[sel].care')
    advance(10)
    assert f.evaluate('!s.lots[sel].reserved && s.lots[sel].hp===75')
    assert f.evaluate('s.p[u].history.slice(-5).map(v=>v.penalty).join()==="0,5,10,15,20"')
    f.tap('button:has-text("Resume care")')
    f.wait_for_function('!busy && s.lots[sel].care')
    advance(11)
    assert f.evaluate('s.lots[sel].hp===100')
    tab('Region')
    f.locator('#councilDesk summary').tap()
    assert f.locator('#councilDesk').evaluate('e=>e.open')
    assert f.locator('#cupRace').is_visible()
    f.tap('#panel .marketStep:has-text("Homes")')
    assert f.evaluate("mode==='Demand' && demandSector===2")
    f.get_by_role('button', name='Home', exact=True).tap()
    tab('Market')
    f.tap('.exchangeNav button:has-text("Buyers")')
    advance(85)
    assert f.locator('[onclick*="orderPreview"]').count() == 2
    advance(86)
    assert f.locator('[onclick*="orderPreview"]').count() == 0
    assert 'Closed' in f.locator('#panel').inner_text()
    assert not errors, errors
    print('PASS migrated freight, fulfilled and missed capacity, maintenance, regional navigation and last signing day')
    browser.close()
