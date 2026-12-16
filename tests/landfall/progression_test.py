"""Follow a plan against the real club fixture, including a rival site purchase."""
import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter, refresh


with club_server() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME') or None, args=['--no-sandbox'])
    page = browser.new_page(viewport=dict(width=390, height=844), has_touch=True, reduced_motion='reduce')
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    scene(page, url)
    f = enter(page, url)
    initial = f.evaluate('JSON.stringify(s)')
    # Three highlighted projects and the complete menu use the same map.
    f.tap('button:has-text("Compare your first")')
    opening = f.locator('#panel > .marketStep')
    assert opening.count() == 3
    for name in ['Cash cushion', 'Worth gain', 'Open demand']:
        card = opening.filter(has_text=name)
        label = card.inner_text().lower()
        assert 'low' in label and '$' in label
    assert f.locator('.marketSheet .marketStep').count() == 6
    f.get_by_role('button', name='All designs').tap()
    assert f.locator('.catalog button').count() == 13
    assert f.evaluate("document.querySelector('#designBook .gold').getBoundingClientRect().bottom <= innerHeight")
    assert f.evaluate("""() => {
        const controls = document.querySelectorAll('.folio .bookBar:first-child button')
        const shapes = [...document.querySelectorAll('.catalog .footprint')].map(node => node.innerHTML)
        return controls.length === 2 && [...controls].every(el => el.offsetWidth >= 44 && el.offsetHeight >= 44)
            && new Set(shapes).size === blueprints.length
    }""")
    # Explore every weekly layout. Browsing must not consume a permit or log an order.
    for index in range(13):
        assert f.evaluate('preview.id') == index
        outlook = f.locator('#designBook .projectOutlook')
        assert '7-close gain' in outlook.inner_text() and 'Low cash' in outlook.inner_text()
        outlook.locator('summary').tap()
        assert 'Extra interest' in outlook.inner_text() and 'rival tiers' in outlook.inner_text()
        assert f.locator('.diagram button').count() == f.evaluate('blueprints[preview.id].cells.length')
        assert f.evaluate('''() => {
            const canvas = $('model'), model = canvas.getContext('2d')
            const {slots} = inspectDesign(preview.pin), {left,top} = boundsOf(slots)
            return slots.every(({x,y}) => model.getImageData(200*(x-left)+100,200*(y-top)+100,1,1).data[3] > 0)
        }''')
        f.tap('[aria-label="Next design"]')
    assert f.evaluate('preview.id===0 && !pinned')
    f.tap('.folio .gold')
    site = f.evaluate('sel')
    assert f.evaluate("activeDesign.next.i===sel && activeDesign.next.b===4")
    assert f.evaluate('JSON.stringify(s)') == initial
    forecast = f.evaluate('projectIncome(activeDesign)')
    price = f.evaluate('activeDesign.spend')
    f.tap('#workOrders button:has-text("Land only")')
    f.tap('#approve')
    f.wait_for_function('!busy && s.lots[sel]?.b===0')
    assert f.evaluate("$('toast').getBoundingClientRect().bottom <= $('controls').getBoundingClientRect().top + 1")
    # Return via Empire after closing midway through the first project.
    f = enter(page, url)
    assert f.evaluate('activeDesign.next.i') == site
    f.get_by_text('Empire', exact=True).tap()
    f.get_by_role('button', name='Designs', exact=True).tap()
    f.tap('.folio .gold')
    assert f.evaluate('sel') == site
    assert 'Depot' in f.locator('#panel .paper').first.inner_text()
    f.tap('.offerTiles button:has-text("Depot")')
    f.tap('#approve')
    f.wait_for_function('!busy && s.lots[sel].b===4')
    assert f.evaluate('s.p[u].cash') == 18000 - price
    assert f.evaluate('book(s,u).net') == forecast
    assert 'Complete' in f.locator('#panel .paper').first.inner_text()
    f.tap('button:has-text("Stop tracking")')
    assert f.evaluate('!pinned && !localStorage.getItem(planKey)')
    f.get_by_text('Empire', exact=True).tap()
    f.get_by_role('button', name='Designs', exact=True).tap()
    f.tap('[aria-label="Next design"]')
    f.tap('.folio .gold')
    site = f.evaluate('sel')
    key = f.evaluate('planKey')
    before = f.evaluate('book(s,u)')
    # Switching members in the same browser never inherits a private plan.
    g = enter(page, url, 'two')
    assert g.evaluate('!activeDesign && !pinned')
    assert g.evaluate('planKey') != key
    g.evaluate('i=>focusLot(i)', site)
    g.tap('#workOrders button:has-text("Land only")')
    g.tap('#approve')
    g.wait_for_function('!busy && s.lots[sel]?.o===u')
    f = enter(page, url)
    assert f.evaluate('activeDesign.blocked')
    assert 'Site changed' in f.locator('#panel .paper').first.inner_text()
    f.tap('button:has-text("Review")')
    f.tap('.folio .gold')
    assert f.evaluate('!activeDesign.blocked && activeDesign.next.i===sel && !s.lots[sel]')
    assert before == f.evaluate('book(s,u)')
    f.get_by_text('Empire', exact=True).tap()
    f.get_by_role('button', name='Designs', exact=True).tap()
    for width,height in [(320,568),(568,320),(844,390),(1366,768)]:
        page.set_viewport_size(dict(width=width, height=height))
        f.wait_for_function('w=>innerWidth===w && !drawFrame', arg=width)
        assert f.evaluate('panelHost.scrollWidth===panelHost.clientWidth && document.body.scrollWidth===innerWidth')
    f.get_by_role('button', name='Next design').focus()
    page.keyboard.press('Enter')
    assert f.evaluate('preview.id') == 2
    refresh(f, scene(page, url, days=86, resume=True))
    f.get_by_text('Empire', exact=True).click()
    f.get_by_role('button', name='Designs', exact=True).click()
    assert '4-close gain' in f.locator('#designBook .projectOutlook').inner_text()
    f.get_by_text('League', exact=True).click()
    assert f.evaluate('tab===3')
    f.get_by_text('Empire', exact=True).click()
    f.get_by_role('button', name='Designs', exact=True).click()
    refresh(f, scene(page, url, days=90, resume=True))
    assert f.evaluate('!activeDesign && !preview && !document.body.classList.contains("planning")')
    assert not f.locator('.offerTiles, #designBook, button[onclick^="send("]:enabled').count()
    assert 'season champion' in f.locator('#panel').inner_text().lower()
    assert not errors, errors
    print('PASS all layouts, club orders, re-entry, site conflict, forecasts, keyboard, phone, final week and close')
    browser.close()
