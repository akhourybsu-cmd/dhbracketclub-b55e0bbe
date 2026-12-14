"""An early contract has a playable route to a payout, including wear warnings."""
import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter, refresh


with club_server() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME') or None, args=['--no-sandbox'])
    page = browser.new_page(viewport=dict(width=360, height=740), has_touch=True, reduced_motion='reduce')
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    scene(page, url)
    f = enter(page, url)

    def tab(name):
        f.get_by_text(name, exact=True).tap()

    def sign(index):
        f.locator('#contracts button').nth(index).tap()
        f.tap('#approve')
        f.wait_for_function('!busy && !!s.p[u].contract')

    tab('Region')
    assert 'Need Depot' in f.locator('#contracts').inner_text()
    sign(1)
    assert f.evaluate('s.p[u].cash===18000 && s.p[u].contract.end===5')
    f.get_by_text('Inspect Depot site', exact=False).tap()
    f.tap('#workOrders .gold')
    f.wait_for_function('!busy && s.lots[sel]?.o===u')
    assert 'Depot' in f.locator('.planned').inner_text()
    f.tap('.planned button')
    f.wait_for_function('!busy && s.lots[sel].b===4')
    f.get_by_text('Pause care', exact=False).tap()
    f.wait_for_function('!busy && !s.lots[sel].care')
    tab('Region')
    assert f.locator('#contracts progress').get_attribute('value') == '2'
    # Wear happens AFTER the check. 100 - 4 x 5 = 80 at close 5 qualifies.
    assert 'On track' in f.locator('#contracts').inner_text()
    refresh(f, scene(page, url, days=5, resume=True))
    assert 'delivered +$2100' in f.locator('#contracts').inner_text()
    assert f.evaluate('s.lots[sel].hp===75 && !s.p[u].contract')
    assert int(f.locator('#cupRace progress').get_attribute('value')) > 0
    sign(1)
    f.get_by_text('Inspect #', exact=False).tap()
    f.get_by_text('Enable care', exact=False).tap()
    f.wait_for_function('!busy && s.lots[sel].care')
    tab('Region')
    assert 'Care will restore' in f.locator('#contracts').inner_text()
    refresh(f, scene(page, url, days=10, resume=True))
    assert 'Day 10 · Freight network delivered +$2100' in f.locator('#contracts').inner_text()
    tab('Empire')
    f.locator('.weekly button').filter(has_text='Council').tap()
    assert f.locator('#councilDesk').evaluate('e=>e.open')
    tab('Empire')
    f.locator('.weekly button').filter(has_text='Cup').tap()
    assert f.evaluate("Math.abs($('cupRace').getBoundingClientRect().top-$('tabs').getBoundingClientRect().bottom)<16")
    refresh(f, scene(page, url, days=85, resume=True))
    assert f.locator('#contracts button').count() == 3
    refresh(f, scene(page, url, days=86, resume=True))
    assert f.locator('#contracts button').count() == 0
    assert 'Signing closed' in f.locator('#contracts').inner_text()
    assert not errors, errors
    print('PASS two earned payouts, maintenance timing, crew guidance, regional navigation and last signing day')
    browser.close()
