import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PickAnnouncement } from '@/components/draft/PickAnnouncement';

const pick = { id: 'pick-7', displayName: 'Alex', pickText: 'The Iron Giant', round: 3, pickNumber: 7 };
beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('Draft room presentation receipts', () => {
  it('expires normally when live clock rerenders supply new callback identities, including StrictMode', () => {
    const first = vi.fn(), latest = vi.fn();
    const view = render(<React.StrictMode><PickAnnouncement pick={pick} onHide={first} /></React.StrictMode>);
    expect(screen.getByRole('status')).toHaveTextContent('The Iron Giant');
    act(() => vi.advanceTimersByTime(1500));
    view.rerender(<React.StrictMode><PickAnnouncement pick={{ ...pick }} onHide={latest} /></React.StrictMode>);
    act(() => vi.advanceTimersByTime(1700));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(latest).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears when a room resets its announcement, and dismisses only the current receipt', () => {
    const hidden = vi.fn();
    const view = render(<PickAnnouncement pick={pick} onHide={hidden} />);
    view.rerender(<PickAnnouncement pick={null} onHide={hidden} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
    view.rerender(<PickAnnouncement pick={{ ...pick, id: 'pick-8', pickNumber: 8 }} onHide={hidden} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss pick announcement' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(hidden).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(4000));
    expect(hidden).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('distinguishes my lock and lets an incoming pick immediately replace it', () => {
    const view = render(<PickAnnouncement pick={{ ...pick, own: true, slotLabel: 'Dessert' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Pick locked');
    expect(screen.getByRole('status')).toHaveTextContent('Dessert');
    act(() => vi.advanceTimersByTime(1500));
    view.rerender(<PickAnnouncement pick={{ ...pick, id: 'pick-8', pickNumber: 8, pickText: 'Pancakes' }} />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Alex');
    expect(screen.getByRole('status')).toHaveTextContent('Pancakes');
    act(() => vi.advanceTimersByTime(1600));
    expect(screen.getByRole('status')).toBeVisible();
  });

  it('clears on backgrounding and does not replay an old selection on return', () => {
    const visibility = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const hidden = vi.fn();
    render(<PickAnnouncement pick={pick} onHide={hidden} />);
    visibility.mockReturnValue(true);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(hidden).toHaveBeenCalledOnce();
    visibility.mockReturnValue(false);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('uses the HUD for a scrolled title and moves the same announcement back without changing focus, scroll or timeout', () => {
    const room = (show: boolean) => <div className="da-arena-shell">
      <header><a href="/drafts" aria-label="Draft Arena lobby"><div className="da-arena-brand-copy"><p>Draft Arena</p></div></a><button>Menu</button></header>
      <main className="da-arena-main"><div className="da-pick-signal-host"><h1>Film draft</h1>
        <PickAnnouncement pick={show ? pick : null} />
      </div></main>
    </div>;
    const { rerender, container } = render(room(false));
    const title = container.querySelector<HTMLElement>('.da-pick-signal-host')!;
    const hud = container.querySelector<HTMLElement>('.da-arena-brand-copy')!;
    const main = screen.getByRole('main');
    const menu = screen.getByRole('button', { name: 'Menu' });
    vi.spyOn(main, 'getBoundingClientRect').mockReturnValue({ top: 56, bottom: 568 } as DOMRect);
    const bounds = vi.spyOn(title, 'getBoundingClientRect').mockReturnValue({ top: -10, bottom: 34 } as DOMRect);
    main.scrollTop = 115;
    menu.focus();
    rerender(room(true));
    const spoken = screen.getByRole('status');
    expect(hud.querySelector('[data-placement="hud"]')).toHaveTextContent('The Iron Giant');
    expect(hud.querySelector('button')).toBeNull();
    expect(container.querySelectorAll('.da-pick-signal')).toHaveLength(1);
    expect(menu).toHaveFocus();
    expect(main.scrollTop).toBe(115);
    act(() => vi.advanceTimersByTime(2300));
    bounds.mockReturnValue({ top: 72, bottom: 116 } as DOMRect);
    fireEvent.scroll(main);
    expect(title.querySelector('[data-placement="title"]')).toHaveTextContent('The Iron Giant');
    expect(hud.querySelector('.da-pick-signal')).toBeNull();
    expect(screen.getByRole('status')).toBe(spoken);
    expect(menu).toHaveFocus();
    act(() => vi.advanceTimersByTime(700));
    expect(container.querySelector('.da-pick-signal')).toBeNull();
  });
});
