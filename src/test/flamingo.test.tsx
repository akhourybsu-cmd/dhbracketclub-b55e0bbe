import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Cast } from '@/games/flamingo/Dossier';
import { Scene } from '@/games/flamingo/Scene';
import { bookmark, remember } from '@/games/flamingo/bookmark';
import { seatAvailable, type Table } from '@/games/flamingo/table';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

const club: Table = {
  id: 'table', revision: 5, admin: false, mine: null, reserved: null, common: null, aside: null,
  parts: [{ id: 'taco', name: 'Taco', about: '' }], cards: [], reveals: [], chapters: [],
  seats: { klassic: 'Reed', taco: 'Morgan', boilon: 'Casey', gm: 'Sam' },
  scene: { place: 'Booth', opening: 'Take a seat.', question: 'What now?', focus: 'taco', cast: ['taco'] },
  through: 0, messages: [], earlier: false,
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('keeps reading positions separate and drops invalid chapter references', () => {
  remember('club-a:one', 8);
  remember('club-a:two', 4);
  expect(bookmark('club-a:one', 8)).toBe(8);
  expect(bookmark('club-a:two', 8)).toBe(4);
  expect(bookmark('club-b:one', 8)).toBe(0);
  expect(bookmark('club-a:one', 7)).toBe(0);
  remember('club-a:one', 1.5);
  expect(bookmark('club-a:one', 8)).toBe(0);
});

it('only offers a former player their own seat when it is open', () => {
  const former = { ...club, reserved: 'taco' as const };
  expect(seatAvailable({ ...former, seats: { taco: 'Morgan' } })).toBe(false);
  expect(seatAvailable({ ...former, seats: { klassic: 'Reed' } })).toBe(true);
  expect(seatAvailable({ ...club, mine: 'gm', seats: { gm: 'Sam' } })).toBe(false);
});

it('keeps a full table open to spectators without advertising a free seat', () => {
  const go = vi.fn();
  render(<Scene table={club} club="a" go={go} open={vi.fn()} read={vi.fn()} />);
  expect(screen.queryByText('Take a part')).toBeNull();
  fireEvent.click(screen.getByText('View cast'));
  expect(go).toHaveBeenCalledWith('cast');
});

it('offers only table talk offstage and shows the spotlight onstage', () => {
  const props = { club: 'a', go: vi.fn(), open: vi.fn(), read: vi.fn() };
  const ui = render(<Scene table={{ ...club, mine: 'boilon' }} {...props} />);
  expect(screen.getByText('Table talk')).toBeVisible();
  ui.rerender(<Scene table={{ ...club, mine: 'taco' }} {...props} />);
  expect(screen.getByText('Your spotlight')).toBeVisible();
  fireEvent.click(screen.getByText('Play as Taco'));
  expect(props.open).toHaveBeenCalledWith({ kind: 'reply' });
});

it('offers the director a chapter only after a fresh story turn', () => {
  const props = { club: 'a', go: vi.fn(), open: vi.fn(), read: vi.fn() };
  const turn = { seq: 5, at: '2026-01-01T00:00:00Z', part: 'taco' as const, speaker: 'Taco', body: 'Coffee?' };
  const table: Table = { ...club, mine: 'gm', messages: [{ ...turn, kind: 'ooc' }] };
  const ui = render(<Scene table={table} {...props} />);
  expect(screen.queryByText(/Write chapter/)).toBeNull();
  const played: Table = { ...table, messages: [{ ...turn, kind: 'player' }] };
  ui.rerender(<Scene table={played} {...props} />);
  expect(screen.getByText(/Write chapter/)).toBeVisible();
  ui.rerender(<Scene table={{ ...played, through: 5 }} {...props} />);
  expect(screen.queryByText(/Write chapter/)).toBeNull();
});

it('shows a profile for an occupied part and offers a claim only for a free part', () => {
  const props = { open: vi.fn(), play: vi.fn() };
  const ui = render(<Cast table={club} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'About Taco' }));
  expect(props.open).toHaveBeenCalledWith({ kind: 'profile', id: 'taco' });
  ui.rerender(<Cast table={{ ...club, seats: {} }} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Choose Taco' }));
  expect(props.open).toHaveBeenLastCalledWith({ kind: 'claim', id: 'taco' });
});

it.each([
  ['The Gilded Horn', 'horn'],
  ['Sunrise Drive-In', 'drive'],
  ['A street outside the studio', 'city'],
])('uses the right backdrop for %s while preserving the place name', (place, art) => {
  const table = { ...club, scene: { ...club.scene, place } };
  render(<Scene table={table} club="a" go={vi.fn()} open={vi.fn()} read={vi.fn()} />);
  expect(screen.getByRole('heading', { name: place }).closest('[data-location]')).toHaveAttribute('data-location', art);
});
