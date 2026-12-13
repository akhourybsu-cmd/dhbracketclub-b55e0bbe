import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRoute } from '@/components/auth/AdminRoute';
import { JOURNEY_PROLOGUES } from '@/lib/journey/prologues';
import AdminCompetitionsPage from '@/pages/AdminCompetitionsPage';
import JourneyHomePage from '@/pages/journey/JourneyHomePage';

const fixture = vi.hoisted(() => ({ library: vi.fn(), admin: true }));
vi.mock('@/hooks/useJourneyLibrary', () => ({ useJourneyLibrary: fixture.library }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ isAppAdmin: fixture.admin }) }));

const published = { id: 'book', slug: 'the-discovery-below', title: 'The Discovery Below', status: 'published' };
const testing = { id: 'draft', slug: 'draft', title: 'Unreleased', status: 'testing' };
const save = { campaign_id: published.id, id: 'real-save', status: 'active', is_test_run: false };
const playtest = { ...save, id: 'studio-save', is_test_run: true };

function Destination() {
  return <p>{useParams().runId}</p>;
}

function openHall() {
  render(
    <MemoryRouter initialEntries={['/journey']}>
      <Routes>
        <Route path="/journey" element={<JourneyHomePage />} />
        <Route path="/journey/play/:runId" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fixture.admin = true;
  const unpublished = { ...save, id: 'prior-draft', campaign_id: testing.id };
  fixture.library.mockReturnValue({
    campaigns: [testing, published], runs: [unpublished, playtest, save], currentRun: unpublished,
  });
});
afterEach(cleanup);

describe('The Splendid Journey campaign hall', () => {
  it.each(['Continue', 'Resume'])('opens the latest published player save via %s', (name) => {
    openHall();
    expect(screen.queryByText(/Unreleased|Testing|Studio/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByText(save.id)).toBeVisible();
  });

  it('shows story text without author notes and resumes the same player save from the prologue', () => {
    openHall();
    fireEvent.click(screen.getByRole('button', { name: 'Story introduction' }));
    const story = JOURNEY_PROLOGUES[published.slug];
    for (const panel of story.panels) {
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(screen.getByText(panel.paragraphs[0])).toBeVisible();
      expect(screen.queryByText(panel.visual_brief)).toBeNull();
    }
    fireEvent.click(screen.getByRole('button', { name: story.launchLabel }));
    expect(screen.getByText(save.id)).toBeVisible();
  });

  it('offers Begin if only a playtest exists for a published campaign', () => {
    fixture.library.mockReturnValue({ campaigns: [published], runs: [playtest] });
    openHall();
    expect(screen.getByRole('button', { name: 'Begin' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Resume|Continue/ })).toBeNull();
  });

  it('keeps unpublished campaigns and author tools out of an empty library', () => {
    fixture.library.mockReturnValue({ campaigns: [testing], runs: [] });
    openHall();
    expect(screen.getByText('No campaigns have been published yet.')).toBeVisible();
    expect(screen.queryByText(/Unreleased|Studio/)).toBeNull();
  });

  it.each([true, false])('keeps Studio in the admin portal with admin access %s', (admin) => {
    fixture.admin = admin;
    render(
      <MemoryRouter initialEntries={['/admin/competitions']}>
        <Routes>
          <Route path="/admin/competitions" element={<AdminRoute><AdminCompetitionsPage /></AdminRoute>} />
          <Route path="/dashboard" element={<p>Dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    );
    const link = screen.queryByRole('link', { name: /Journey Studio/ });
    if (admin) expect(link).toHaveAttribute('href', '/journey/studio');
    else expect(link).toBeNull();
  });
});
