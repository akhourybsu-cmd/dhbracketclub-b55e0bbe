import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShiftInvestments } from '@/components/deepClaim/ShiftInvestments';
import { phaseSevenSnapshot } from './fixtures/deepClaimPhase7';

function setup(cash = 173) {
  const snapshot = phaseSevenSnapshot();
  snapshot.company!.cash = cash;
  snapshot.resources = { stone: 12, coal: 10 };
  snapshot.buildings.find(item => item.key === 'warehouse')!.upgrade_cost = 60;
  snapshot.buildings.find(item => item.key === 'mine_office')!.upgrade_cost = 90;
  return { snapshot, onBuild: vi.fn(), onSell: vi.fn() };
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
afterEach(cleanup);

describe('First investment decisions', () => {
  it('shows both the remaining budget and the smallest common stock sale for the next building', () => {
    const props = setup();
    render(<ShiftInvestments {...props} />);
    expect(screen.getByText(/83 cr left.*9 stone.*Smeltery/)).toBeInTheDocument();
    click(/Make copper bars.*90 cr/);
    expect(screen.getByText(/10 copper ore.*2 coal.*8 cr.*2 bars/)).toBeInTheDocument();
    expect(screen.getByText(/83 cr left.*9 stone.*Mine Office/)).toBeInTheDocument();
    click(/Carry more.*60 cr/);
    expect(screen.getByText(/120 → 240/)).toBeInTheDocument();
    expect(screen.getByText(/113 cr left.*Enough for the Mine Office/)).toBeInTheDocument();
    expect(props.onBuild).not.toHaveBeenCalled();
    expect(props.onSell).not.toHaveBeenCalled();
    click('Review Warehouse');
    expect(props.onBuild).toHaveBeenCalledWith('warehouse');
  });
  it('quotes only owned saleable goods including the operating reserve', () => {
    const props = setup(73);
    const view = render(<ShiftInvestments {...props}/>);
    expect(screen.getByText(/Need 19 more cr.*12 stone.*2 coal.*Leaves 8 coal/)).toBeInTheDocument();
    click('Review sale');
    expect(props.onSell).toHaveBeenCalledOnce();
    expect(props.snapshot.resources).toEqual({ stone: 12, coal: 10 });
    view.rerender(<ShiftInvestments {...props} snapshot={{ ...props.snapshot, resources: { stone: 1 } }}/>);
    expect(screen.queryByRole('button', { name: 'Review sale' })).toBeNull();
    expect(screen.getByText(/Another haul/)).toBeInTheDocument();
  });
});
