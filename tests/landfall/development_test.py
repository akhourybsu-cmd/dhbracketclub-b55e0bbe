"""Shared edges are visual. A lot must keep its own identity and controls."""
import os
from playwright.sync_api import sync_playwright

from scene_fixture import club_server, scene, enter


with club_server() as url, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME') or None, args=['--no-sandbox'])
    page = browser.new_page(viewport=dict(width=390, height=844), has_touch=True, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    scene(page, url)
    frame = enter(page, url)
    # Synthetic arrangements are confined to this frame. No game orders are sent.
    home = frame.evaluate("""() => {
        const i = s.p[u].home, rival = Object.keys(s.p).find(id => id !== u)
        // Several arrangements omit the home parcel entirely. Keep the
        // issued deed's defaults (condition, care, debt and economy) for
        // every synthetic building even after the map has been replaced.
        const deed = s.lots[i]
        const lot = (b, lv=1, o=u) => ({...deed, starter:false, b, lv, o})
        const cardinal = [-W, 1, W, -1]
        function check(id, owned, built, same) {
            const links = parcelLinks(terrain[id], s.lots[id])
            if (links.owned !== owned || links.built !== built || links.same !== same)
                throw Error(JSON.stringify({id, expected:{owned,built,same}, links, lots:s.lots}))
        }
        for (let left=1; left<=6; left++) for (let right=1; right<=6; right++) {
            for (let mask=0; mask<16; mask++) {
                s = {...s, lots:{[i]:lot(left)}}
                for (const [bit, delta] of cardinal.entries()) {
                    if (mask & (1<<bit)) s.lots[i+delta] = lot(right,3)
                }
                check(i, mask, mask, left === right ? mask : 0)
            }
        }
        // A diagonal, a gap, a rival, a foreclosure and an empty deed.
        s = {...s, lots:{[i]:lot(1), [i+W+1]:lot(1), [i-W]:lot(1,2,rival),
            [i+1]:lot(1,1,null), [i-1]:lot(0,0)}}
        check(i, 8, 0, 0)
        check(i-1, 2, 0, 0)
        check(i+1, 0, 0, 0)
        s.lots[i].o = null
        check(i, 0, 0, 0)

        // A healthy 2x2 of every type joins across tier boundaries. A
        // neighboring mixed square must never hide its landmark.
        const se=115+68*W, square=[se,se-1,se-W,se-W-1]
        for (let b=1;b<=6;b++) {
            const block=Object.fromEntries(square.map((j,k)=>[j,lot(b,k%3+1)]))
            s={...s,lots:{...block,[se+1]:lot(2),[se+1-W]:lot(3)}}
            if(courtAt(terrain[se],s.lots[se])!==b)throw Error('Lost corner '+b)
            for(const o of [null,rival]){
                s={...s,lots:{...block,[se-1-W]:lot(b,1,o)}}
                if(courtAt(terrain[se],s.lots[se]))throw Error('Joined across rival or foreclosure')
            }
            s={...s,lots:{...block,[se-1-W]:lot(0,0)}}
            if(courtAt(terrain[se],s.lots[se]))throw Error('Joined across an empty site')
        }
        // A 3x3 block has traffic on its two frontages, never on internal paths.
        const block={}
        for(let y=66;y<=68;y++)for(let x=113;x<=115;x++)block[x+y*W]=lot(2)
        s={...s,lots:block}
        const roads=getRoutes().streets
        if(roads.length!==2||roads.some(({vertical,index,end,start})=>
            index!==(vertical?113:66)||end-start!==3))throw Error('Traffic left the street')
        const junction=130+73*W
        s={...s,lots:{[junction]:lot(5),[junction-1]:lot(5),[junction-W]:lot(5)}}
        const crossing=parcelLinks(terrain[junction],s.lots[junction])
        if(crossing.lanes!==9||uninterrupted(terrain[junction],crossing.same))
            throw Error('Private lagoons crossed the public highway')

        // Inspect the actual pixels inside the first lot, excluding map badges.
        // Selling the adjacent building must break the seam on the next draw.
        scenic = true
        position(terrain[i].x+.5, terrain[i].y+.5, 90)
        function paintPair(a,b,owner) {
            s = {...s, lots:{[i]:lot(a), [i+1]:lot(b,3,owner)}}
            const joined = owner===u
            check(i, joined?2:0, joined?2:0, joined && a===b?2:0)
            check(i+1, joined?8:0, joined?8:0, joined && a===b?8:0)
            const before = JSON.stringify(s)
            draw()
            if (JSON.stringify(s)!==before) throw Error('Rendering changed the economic state')
            return ctx.getImageData(cv.width/2+20,cv.height/2-43,24,86).data
        }
        for (let a=1; a<=6; a++) for (let b=1; b<=6; b++) {
            const joined = paintPair(a,b,u), sold = paintPair(a,b,rival)
            if (!joined.some((v,k) => v!==sold[k])) throw Error('Stale shared edge '+a+' / '+b)
        }
        for (const [season,day] of [0,24,48,72].entries()) {
            s = {...s, d:day}
            sun = season
            paintPair(2,2,u)
            if (seasonArt!==season) throw Error('Season change missed')
        }
        scenic = false
        sun = 0
        render()
        return i
    }""")
    canvas = frame.locator('#atlas canvas').first
    for offset, tier in [(1, 3), (-1, 1)]:
        x, y = frame.evaluate('[cv.clientWidth/2, cv.clientHeight/2]')
        canvas.tap(position=dict(x=x+offset*90, y=y))
        expected = home+1 if offset==1 else home
        assert frame.evaluate('sel') == expected
        assert f'#{expected}' in frame.locator('#panel label').first.text_content()
        assert f'Tier {tier}' in frame.locator('#panel h1').inner_text()
    assert not errors, errors
    browser.close()
    print('PASS 36 building pairs, 16 neighbor masks, ownership changes, seasons and separate touch selection')
