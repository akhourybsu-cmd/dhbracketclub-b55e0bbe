import { readFileSync } from 'node:fs'
import { runInContext } from 'node:vm'
import { JSDOM } from 'jsdom'

// Exercise the shipping inline client with the transport off. Canvas is a
// recording surface here. Pixel checks and hit testing require a real browser.
export function atlas(t, width=390, height=300) {
  const html = readFileSync(new URL('../../src/games/landfall/index.html', import.meta.url), 'utf8')
  const dom = new JSDOM(html.replace(/<style>[^]*?<\/style>/g, ''), { runScripts: 'outside-only' })
  const { window: w } = dom
  t.after(() => w.close())
  const run = code => runInContext(code, dom.getInternalVMContext())
  const noop = () => {}
  const shades = new Set()
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
    measureText: text => ({ width: String(text).length * 6 }),
    fillRect() { shades.add(this.fillStyle) },
  }, { get: (o, k) => k in o ? o[k] : noop })
  for (const [k, value] of [['clientWidth', width], ['clientHeight', height]])
    Object.defineProperty(w.HTMLCanvasElement.prototype, k, { value })
  w.HTMLElement.prototype.getAnimations = () => []
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')) }
  Object.assign(w, {
    ResizeObserver: class { observe() {} }, structuredClone, requestAnimationFrame: noop, cancelAnimationFrame: noop,
    matchMedia: () => ({ matches: true, addEventListener: noop }),
  })
  run(w.document.querySelector('script').textContent)
  const click = selector => run(w.document.querySelector(selector).getAttribute('onclick'))
  return { run, click, shades, window: w, list: selector => w.document.querySelectorAll(selector) }
}
