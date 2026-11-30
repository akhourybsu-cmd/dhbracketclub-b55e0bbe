import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommissionerReminderButton } from '@/components/draft/commissioner/reminder/CommissionerReminderButton';
import type { DraftReminderSnapshot } from '@/lib/draft/reminderSnapshot';

const mocks = vi.hoisted(() => ({ load: vi.fn(), png: vi.fn(), createUrl: vi.fn(), revokeUrl: vi.fn() }));
vi.mock('@/lib/draft/reminderSnapshot', () => ({ fetchDraftReminderSnapshot: mocks.load }));
vi.mock('@/components/draft/commissioner/reminder/reminderGraphic', async () => ({
  ...await vi.importActual<typeof import('@/components/draft/commissioner/reminder/reminderGraphic')>('@/components/draft/commissioner/reminder/reminderGraphic'),
  renderReminderPng: mocks.png,
}));

const snap: DraftReminderSnapshot = { generatedAt: '2026-11-30T20:17:03Z', rows: [
  { draftId: 'a', format: 'classic', topic: 'Dream stadium', pickerName: 'Mika', round: 1, pickNumber: 2, status: 'on_clock' },
  { draftId: 'b', format: 'live', topic: 'Coastal cities', pickerName: null, round: null, pickNumber: null, status: 'lobby' },
] };
const props = { clubId: 'c', seasonId: 's', clubName: 'DH' };
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Generate reminder graphic' }));
beforeEach(() => {
  mocks.load.mockReset().mockResolvedValue(snap);
  mocks.png.mockReset().mockResolvedValue(new Blob(['art'], { type: 'image/png' }));
  mocks.createUrl.mockReset().mockReturnValue('blob:reminder');
  Object.defineProperty(URL, 'createObjectURL', { value: mocks.createUrl, configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: mocks.revokeUrl, configurable: true });
});
afterEach(() => {
  cleanup(); vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'canShare'); Reflect.deleteProperty(navigator, 'share');
});

describe('commissioner reminder export', () => {
  it('takes a new snapshot on demand and provides one PNG with every draft', async () => {
    render(<CommissionerReminderButton {...props} />);
    expect(mocks.load).not.toHaveBeenCalled();
    open();
    const link = await screen.findByRole('link', { name: 'Save PNG' });
    expect(link).toHaveAttribute('href', 'blob:reminder');
    expect(link).toHaveAttribute('download', 'draft-arena-pick-reminder-2026-11-30T20-17-03Z.png');
    expect(mocks.load).toHaveBeenCalledWith('c', 's');
    expect(mocks.png).toHaveBeenCalledWith('DH', snap);
    const list = screen.getByRole('list', { name: 'Open drafts in this graphic' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(list).toHaveTextContent('Dream stadium'); expect(list).toHaveTextContent('Mika'); expect(list).toHaveTextContent('Waiting to start');
    expect(screen.queryByRole('button', { name: 'Share image' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(mocks.revokeUrl).toHaveBeenCalledWith('blob:reminder');
    open(); await screen.findByRole('link', { name: 'Save PNG' });
    expect(mocks.load).toHaveBeenCalledTimes(2);
  });

  it('drops the previous export on refresh and handles failed and empty authoritative reads', async () => {
    render(<CommissionerReminderButton {...props} />); open();
    await screen.findByRole('link', { name: 'Save PNG' });
    mocks.load.mockRejectedValueOnce(new Error('The open drafts could not be loaded. Try again.'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh snapshot' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
    expect(screen.queryByRole('link', { name: 'Save PNG' })).toBeNull();
    mocks.load.mockResolvedValueOnce({ ...snap, rows: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh snapshot' }));
    await screen.findByText('No open drafts');
    expect(mocks.png).toHaveBeenCalledTimes(1);
  });

  it('shares the exact PNG from the tap and keeps the download available after a platform error', async () => {
    const share = vi.fn().mockRejectedValue(new Error('Unavailable'));
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    render(<CommissionerReminderButton {...props} />); open();
    const shareButton = await screen.findByRole('button', { name: 'Share image' });
    fireEvent.click(shareButton);
    const [payload] = share.mock.calls[0];
    expect(payload.files).toHaveLength(1);
    expect(payload.files[0].type).toBe('image/png');
    expect(await screen.findByRole('alert')).toHaveTextContent('Save the PNG');
    expect(screen.getByRole('link', { name: 'Save PNG' })).toBeVisible();
  });

  it('discards late results from the previous club', async () => {
    let release!: (value: DraftReminderSnapshot) => void;
    mocks.load.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const { rerender } = render(<CommissionerReminderButton {...props} />); open();
    mocks.load.mockResolvedValueOnce({ ...snap, rows: [] });
    rerender(<CommissionerReminderButton clubId="new-club" clubName="Elsewhere" seasonId="other-season" />);
    await screen.findByText('No open drafts');
    await act(() => { release(snap); });
    await waitFor(() => expect(mocks.load).toHaveBeenLastCalledWith('new-club', 'other-season'));
    expect(mocks.png).not.toHaveBeenCalled();
  });
});
