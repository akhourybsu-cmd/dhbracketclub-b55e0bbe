import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PocketActionKeys } from '@/components/pocket/PocketHandheld';

afterEach(cleanup);

function controls() {
  const hold = { start: vi.fn(), release: vi.fn(), cancel: vi.fn() };
  const confirm = vi.fn();
  const view = render(
    <PocketActionKeys
      confirmHold={hold}
      onConfirm={confirm}
      onBack={vi.fn()}
      backLabel="Bend"
      confirmLabel="Throw"
      confirmCaption="THROW"
    />,
  );
  return { ...view, key: screen.getByRole('button', { name: 'A — Throw' }), hold, confirm };
}
function pointer(key: HTMLElement, type: string, id: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 });
  Object.defineProperty(event, 'pointerId', { value: id });
  fireEvent(key, event);
}
describe('Pocket opt-in held action', () => {
  it('owns one pointer, releases once, and ignores the touch compatibility click', () => {
    const { key, hold, confirm } = controls();
    key.setPointerCapture = vi.fn();
    pointer(key, 'pointerdown', 6);
    pointer(key, 'pointerdown', 7);
    pointer(key, 'pointerup', 7);
    pointer(key, 'pointerup', 6);
    pointer(key, 'lostpointercapture', 6);
    fireEvent.click(key, { detail: 1 });
    expect(hold.start).toHaveBeenCalledTimes(1);
    expect(hold.release).toHaveBeenCalledTimes(1);
    expect(hold.cancel).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });
  it.each(['pointercancel', 'lostpointercapture', 'blur', 'unmount'])(
    'cancels safely on %s',
    (reason) => {
      const { key, hold, unmount } = controls();
      key.setPointerCapture = vi.fn();
      pointer(key, 'pointerdown', 1);
      if (reason === 'blur') fireEvent(window, new Event('blur'));
      else if (reason === 'unmount') unmount();
      else pointer(key, reason, 1);
      pointer(key, 'pointerup', 1);
      expect(hold.cancel).toHaveBeenCalledTimes(1);
      expect(hold.release).not.toHaveBeenCalled();
    },
  );
  it('supports keyboard hold and standalone assistive activation', () => {
    const { key, hold, confirm } = controls();
    fireEvent.keyDown(key, { key: ' ' });
    fireEvent.keyDown(key, { key: ' ', repeat: true });
    fireEvent.keyUp(key, { key: ' ' });
    fireEvent.click(key, { detail: 0 });
    expect(hold.start).toHaveBeenCalledTimes(1);
    expect(hold.release).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledTimes(1);
  });
});
