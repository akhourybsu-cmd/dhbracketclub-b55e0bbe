import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { RunePuzzleHUD } from '@/components/runedelve/RunePuzzleHUD';
import { ReadshiftLayout } from '@/components/readshift/ReadshiftLayout';
import { ShowdownFrame } from '@/components/showdown/ShowdownChrome';

vi.mock('@/hooks/useRunePuzzles', () => ({ useRunePuzzleProgress: () => ({ data: { stars: 0 } }) }));
vi.mock('@/hooks/useSoundSettings', () => ({ useSoundSettings: () => ({ settings: { master: true } }) }));

afterEach(cleanup);

it.each([
  ['/readshift', <ReadshiftLayout>READSHIFT</ReadshiftLayout>, 'Exit to DH Games'],
  ['/showdown', <ShowdownFrame>Game selection</ShowdownFrame>, 'Back to DH Games'],
] as const)('returns from %s to the modern game shelf', (path, frame, label) => {
  render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path={path} element={frame} />
      <Route path="/dh-games" element={<h1>DH Games</h1>} />
    </Routes>
  </MemoryRouter>);
  fireEvent.click(screen.getByRole('link', { name: label }));
  expect(screen.getByRole('heading', { name: 'DH Games' })).toBeVisible();
});

it('keeps a Showdown match linked to its selected game lobby', () => {
  render(<MemoryRouter>
    <ShowdownFrame backTo="/showdown?game=cipher_duel">Match</ShowdownFrame>
  </MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Back to Showdown' })).toHaveAttribute('href', '/showdown?game=cipher_duel');
});

it('moves up a level with every Rune Delve back press, including direct chamber entry', () => {
  render(<MemoryRouter initialEntries={['/rune-delve/chamber/01']}>
    <Routes>
      <Route path="/rune-delve/*" element={<RunePuzzleHUD />} />
      <Route path="/dh-games" element={<h1>Disc shelf</h1>} />
    </Routes>
  </MemoryRouter>);
  for (const name of ['Back to journey', 'Back to title', 'Exit to DH Games']) {
    fireEvent.click(screen.getByRole('button', { name }));
  }
  expect(screen.getByRole('heading', { name: 'Disc shelf' })).toBeVisible();
});

it('leaves the READSHIFT play screen free of the library header', () => {
  render(<MemoryRouter initialEntries={['/readshift/match-1']}>
    <ReadshiftLayout>Round one</ReadshiftLayout>
  </MemoryRouter>);
  expect(screen.getByText('Round one')).toBeVisible();
  expect(screen.queryByRole('banner')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Exit to DH Games' })).toBeNull();
});
