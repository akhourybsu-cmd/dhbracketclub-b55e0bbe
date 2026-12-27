import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import VacancyPage from '@/pages/VacancyPage';
import { HYDRATE_TIMEOUT_MS } from '@/lib/asyncGuards';

const session = vi.hoisted(() => ({
  member: 'member-a',
  club: 'club-a',
  visible: true,
  attach: vi.fn(),
  detach: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: session.member && { id: session.member } }),
}));
vi.mock('@/contexts/ClubContext', () => ({
  useClub: () => ({
    club: session.club && { id: session.club, name: 'Dry Horse' },
    isAppAdmin: true,
    isClubAdmin: true,
  }),
}));
vi.mock('@/hooks/useClubAssets', () => ({
  useClubAssets: () => ({
    isVisible: (slug: string) => slug === 'vacancy' && session.visible,
  }),
}));
vi.mock('@/lib/vacancyBridge', () => ({ attachVacancyBridge: session.attach }));

const page = () => (
  <MemoryRouter initialEntries={['/vacancy-colony?mode=local']}>
    <Routes>
      <Route path="/vacancy-colony" element={<VacancyPage />} />
      <Route path="/dh-games" element={<span>Games library</span>} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  vi.resetAllMocks();
  Object.assign(session, { member: 'member-a', club: 'club-a', visible: true });
  session.attach.mockReturnValue(session.detach);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Vacancy club access', () => {
  it('has one club frame and no private play toggle, even from an old link', () => {
    const view = render(page());
    const first = screen.getByTitle('Vacancy club colony');
    expect(first).toHaveAttribute('src', '/vacancy/index.html?mode=club#room=club-a.member-a');
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText('Dry Horse')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(session.attach).toHaveBeenCalledWith(first, 'club-a', 'member-a', expect.any(Function), expect.any(Function));

    session.member = 'member-b';
    session.club = 'club-b';
    view.rerender(page());
    const second = screen.getByTitle('Vacancy club colony');
    expect(second).not.toBe(first);
    expect(session.detach).toHaveBeenCalledOnce();
    expect(session.attach).toHaveBeenLastCalledWith(second, 'club-b', 'member-b', expect.any(Function), expect.any(Function));
  });

  it('returns to the games library when the motel requests an exit', () => {
    render(page());
    act(() => session.attach.mock.calls[0][4]());
    expect(screen.getByText('Games library')).toBeVisible();
    expect(session.detach).toHaveBeenCalledOnce();
  });

  it('offers a fresh frame if the opening scripts never connect, and clears the timer after contact', () => {
    vi.useFakeTimers();
    render(page());
    const first = screen.getByTitle('Vacancy club colony');
    act(() => { vi.advanceTimersByTime(HYDRATE_TIMEOUT_MS); });
    expect(screen.getByRole('link', { name: 'Exit to DH Games' })).toHaveAttribute('href', '/dh-games');
    fireEvent.click(screen.getByRole('button', { name: 'Reload game' }));
    const retry = screen.getByTitle('Vacancy club colony');
    expect(retry).not.toBe(first);
    expect(session.detach).toHaveBeenCalledOnce();
    act(() => { session.attach.mock.calls[1][3](); vi.advanceTimersByTime(HYDRATE_TIMEOUT_MS); });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByTitle('Vacancy club colony')).toBe(retry);
  });

  it.each([{ member: '' }, { club: '' }, { visible: false }])(
    'does not mount a fallback for %j even for an admin',
    async flags => {
      Object.assign(session, flags);
      render(page());
      expect(await screen.findByText('Games library')).toBeVisible();
      expect(session.attach).not.toHaveBeenCalled();
    },
  );
});
