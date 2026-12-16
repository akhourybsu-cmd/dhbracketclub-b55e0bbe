"""Run the real DH Games frame and fixtures against isolated PostgreSQL."""
from contextlib import contextmanager
from pathlib import Path
import subprocess


@contextmanager
def club_server():
    child = subprocess.Popen(['node', str(Path(__file__).with_name('club_fixture.mjs'))],
                             stdout=subprocess.PIPE, text=True)
    try:
        yield 'http://127.0.0.1:' + str(int(child.stdout.readline()))
    finally:
        child.terminate()
        child.wait(timeout=15)


def scene(page, url, **options):
    result = page.request.post(url + '/scene', data=options)
    assert result.ok, result.text()
    return result.json()['rev']


def enter(page, url, user='one'):
    page.goto(url + '/' + user, timeout=20000)
    page.frame_locator('iframe').get_by_text('Empire', exact=True).wait_for(timeout=15000)
    frame = page.frames[1]
    frame.locator('#opening').wait_for(state='hidden', timeout=8000)
    assert frame.evaluate('s.economy===2 && !s.marketRace && !!s.p[u]')
    return frame


def refresh(frame, rev):
    frame.evaluate('sync()')
    frame.wait_for_function('expected => rev === expected && !busy', arg=rev)
