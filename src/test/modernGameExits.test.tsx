import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { ReadshiftLayout } from '@/components/readshift/ReadshiftLayout';
import { ShowdownFrame } from '@/components/showdown/ShowdownChrome';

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
