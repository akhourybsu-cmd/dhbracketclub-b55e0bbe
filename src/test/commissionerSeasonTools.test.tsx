import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { CommissionerDisputes } from '@/components/draft/commissioner/CommissionerDisputes';
import { CommissionerPoints } from '@/components/draft/commissioner/CommissionerPoints';
import { CommissionerSeasonRules } from '@/components/draft/commissioner/CommissionerSeasonRules';
import { TransferCommissionerCard } from '@/components/draft/TransferCommissionerCard';
import { deriveCommissionerPoints } from '@/lib/draft/commissioner';
import { commissionerFixture } from './fixtures/commissionerWorkspace';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'a' } }) }));
afterEach(cleanup);

it('offers handoff to visible current members and reviews the correct season before any write', () => {
  const data = commissionerFixture();
  data.members = [...data.members.filter(m => m.user_id !== 'outsider'), { user_id: 'missing-profile', joined_at: '' }];
  const review = vi.fn();
  const view = render(<TransferCommissionerCard data={data} busy={false} review={review} />);
  const choose = screen.getByLabelText('New season commissioner');
  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Choose a club member', 'Player b']);
  expect(screen.getByRole('button', { name: 'Review transfer' })).toBeDisabled();
  fireEvent.change(choose, { target: { value: 'b' } });
  expect(review).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Review transfer' }));
  expect(review).toHaveBeenCalledWith(expect.objectContaining({
    action: 'transfer_commissioner', payload: { user_id: 'b' }, reason: 'Hand over Season 1 to Player b.',
  }));
  view.rerender(<TransferCommissionerCard data={{ ...data, season: { ...data.season, id: 's2' } }} busy={false} review={review} />);
  expect(screen.getByRole('button', { name: 'Review transfer' })).toBeDisabled();
});

it('preserves standings for past participants while preventing a new adjustment after they leave', () => {
  const data = commissionerFixture();
  const renderPoints = () => <MemoryRouter><CommissionerPoints data={data} points={deriveCommissionerPoints(data)} busy={false} review={vi.fn()} /></MemoryRouter>;
  const view = render(renderPoints());
  fireEvent.click(screen.getByRole('button', { name: 'Adjustments' }));
  fireEvent.change(screen.getByLabelText('Point change'), { target: { value: '4' } });
  fireEvent.change(screen.getByLabelText('Adjustment reason'), { target: { value: 'Final ruling' } });
  const choose = screen.getByLabelText('Points member');
  fireEvent.change(choose, { target: { value: 'b' } });
  expect(screen.getByRole('button', { name: 'Preview adjustment' })).toBeEnabled();
  data.members = data.members.filter(m => m.user_id !== 'b');
  view.rerender(renderPoints());
  expect(choose).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Preview adjustment' })).toBeDisabled();
  expect(screen.queryByRole('option', { name: 'Player b' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Explorer' }));
  expect(screen.getByRole('option', { name: 'Player b' })).toBeInTheDocument();
});

it('reviews only edited format fields and refreshes untouched values when another device saves', () => {
  const data = commissionerFixture();
  const review = vi.fn();
  const view = render(<CommissionerSeasonRules data={data} busy={false} review={review} />);
  const confirm = screen.getByRole('button', { name: 'Review season format' });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Season subtitle'), { target: { value: 'Home stretch' } });
  view.rerender(<CommissionerSeasonRules data={{ ...data, season: { ...data.season, regular_season_drafts: 12 } }} busy={false} review={review} />);
  expect(screen.getByLabelText('Regular draft target')).toHaveValue(12);
  expect(screen.getByLabelText('Season subtitle')).toHaveValue('Home stretch');
  fireEvent.click(confirm);
  expect(review).toHaveBeenCalledWith(expect.objectContaining({ action: 'update_season', payload: { subtitle: 'Home stretch' } }));
});

it('shows the published re-evaluation and saved rating when reviewing a closed case', () => {
  const data = commissionerFixture();
  data.disputes = [{
    id: 'case', draft_id: 'd1', pick_id: 'pick-d1-b', user_id: 'b', status: 'resolved',
    reason: 'The pick fits the announced topic.', created_at: '2026-10-12', resolved_at: '2026-10-13',
    commissioner_rationale: null, resolution: 'The rating reflects the original topic.',
  }];
  render(<MemoryRouter><CommissionerDisputes data={data} busy={false} review={vi.fn()} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Resolved' }));
  expect(screen.getByText('The rating reflects the original topic.')).toBeVisible();
  expect(screen.getByText('8/10')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Review rejection' })).not.toBeInTheDocument();
});
