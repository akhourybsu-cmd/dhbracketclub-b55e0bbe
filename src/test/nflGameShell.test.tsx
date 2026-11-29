import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PickemLayout } from '@/components/pickem/PickemLayout';

const session = vi.hoisted(() => ({ admin: false }));
vi.mock('@/hooks/usePickem', () => ({ usePickemAdmin: () => ({ isAdmin: session.admin }) }));

function shell(path: string) {
  const content = <PickemLayout><h1>Weekly slate</h1></PickemLayout>;
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/compete" element={<h1>Compete hub</h1>} />
        <Route path="/pickem/week/:weekNumber" element={content} />
        <Route path="*" element={content} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => { sessionStorage.clear(); session.admin = false; });
afterEach(cleanup);

describe('NFL Game Center shell', () => {
  it('keeps content accessible from first paint and plays the masthead intro once', () => {
    const first = shell('/nfl');
    expect(within(screen.getByRole('main')).getByRole('heading', { name: 'Weekly slate' })).toBeVisible();
    expect(first.container.querySelector('.nfl-entry-track')).toHaveAttribute('aria-hidden', 'true');
    const nav = within(screen.getByRole('navigation', { name: 'NFL Game Center' }));
    expect(nav.getByRole('link', { name: 'Center' })).toHaveAttribute('aria-current', 'page');
    first.unmount();
    expect(shell('/nfl').container.querySelector('.nfl-entry-track')).toBeNull();
  });

  it('puts weekly picks in Pick’em and uses the actual viewed week', () => {
    shell('/pickem/week/12');
    expect(screen.getByLabelText('Week 12')).toHaveTextContent('WK 12');
    expect(screen.getByRole('link', { name: 'Pick’em' })).toHaveAttribute('aria-current', 'location');
    expect(screen.getByRole('link', { name: 'Back to Pick’em' })).toHaveAttribute('href', '/pickem');
  });

  it('opens standings and histories from the keyboard and restricts commissioner entries', async () => {
    const view = shell('/nfl/crazy-chain/history');
    fireEvent.keyDown(screen.getByRole('button', { name: /More NFL destinations/ }), { key: 'ArrowDown' });
    const menu = within(await screen.findByRole('menu'));
    expect(menu.getByRole('menuitem', { name: 'Chain history' })).toHaveAttribute('aria-current', 'page');
    expect(menu.getByRole('menuitem', { name: 'Standings' })).toHaveAttribute('href', '/pickem/standings');
    expect(menu.queryByRole('menuitem', { name: /controls/ })).toBeNull();
    fireEvent.click(menu.getByRole('menuitem', { name: 'Standings' }));
    expect(screen.getByRole('button', { name: 'More NFL destinations, current page: Standings' })).toBeVisible();

    view.unmount();
    session.admin = true;
    shell('/nfl/admin/crazy-chain');
    fireEvent.keyDown(screen.getByRole('button', { name: /More NFL destinations/ }), { key: 'ArrowDown' });
    const admin = within(await screen.findByRole('menu'));
    expect(admin.getByRole('menuitem', { name: 'Crazy Chain controls' })).toHaveAttribute('aria-current', 'page');
    expect(admin.getByRole('menuitem', { name: 'Pick’em controls' })).toHaveAttribute('href', '/pickem/admin');
  });

  it('leaves the Game Center through its confirmed Compete exit', () => {
    shell('/nfl');
    fireEvent.click(screen.getByRole('button', { name: 'Exit NFL Game Center' }));
    const dialog = within(screen.getByRole('alertdialog'));
    fireEvent.click(dialog.getByRole('button', { name: 'Return to Compete' }));
    expect(screen.getByRole('heading', { name: 'Compete hub' })).toBeVisible();
  });
});
