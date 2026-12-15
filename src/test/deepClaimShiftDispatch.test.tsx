import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeepClaimDispatch } from '@/components/deepClaim/DeepClaimDispatch';
import { STARTER_WORKERS } from '@/lib/deepClaim/catalog';
import { phaseFourSnapshot } from './fixtures/deepClaimPhase4';

afterEach(cleanup);
const button = (name: string | RegExp) => screen.getByRole('button',{name});
const click = (name: string | RegExp) => fireEvent.click(button(name));
function setup() {
  const snapshot = phaseFourSnapshot();
  snapshot.company!.crew_slots = 2;
  snapshot.company!.tutorial_used = true;
  snapshot.workers.forEach((worker,i) => Object.assign(worker, {
    name:STARTER_WORKERS[i].name, specialty:STARTER_WORKERS[i].specialty, wage:STARTER_WORKERS[i].base_wage,
  }));
  snapshot.world!.tiles.push(
    {x:47,y:1,material:'coal',terrain:'stone',remaining:10,initial_amount:10},
    {x:49,y:1,material:'stone',terrain:'stone',remaining:12,initial_amount:12},
  );
  snapshot.management = {
    management_version:1, revision:snapshot.revision, unlocked:true, specialist:null, next_specialist:null, office4:false,
    purchases:true, automation:true, art:false, manager_level:0, qualifying_orders:0, manager_requirements:[], order:null, events:[], cursor:0, grants:[],
    teams:[{id:'team',version:1,name:'Lantern',mode:'extract',badge:'lamp',worker_ids:['worker-b','worker-c']}],
  };
  return {snapshot, initialMode:'extract' as const,initialTarget:{x:47,y:1},busy:false,readOnly:false,
    onClose:vi.fn(),onSplit:vi.fn(),dispatch:vi.fn(),preview:vi.fn().mockRejectedValue(new Error('Quote unavailable'))};
}

describe('Night Shift handoffs to manual dispatch', () => {
  it('preserves an editable saved team, build project, grade and site until explicit review', async () => {
    const props = setup();
    render(<DeepClaimDispatch {...props} initialMode="infrastructure" initialTarget={{ x:48,y:1 }}
      initialWorkers={['worker-c','worker-b']} initialProject="ventilation" initialMinutes={60} />);
    expect(button(/Ventilation/)).toHaveAttribute('aria-pressed','true');
    expect(button(/Grade 2/)).toHaveAttribute('aria-pressed','true');
    expect(screen.queryByText('Split crew')).toBeNull();
    expect(props.preview).not.toHaveBeenCalled();
    click('Review dispatch');
    await screen.findByText('Quote unavailable');
    expect(props.preview).toHaveBeenCalledWith({mode:'infrastructure',target_x:48,target_y:1,worker_ids:['worker-b','worker-c'],
      infrastructure_key:'ventilation',duration_minutes:60,tutorial:false});
    expect(props.dispatch).not.toHaveBeenCalled();
  });

  it('moves a live editable team selection into a two-slot draft without dispatching or spending', () => {
    const props = setup();
    render(<DeepClaimDispatch {...props} initialWorkers={['worker-a']} initialMinutes={60} />);
    click('Change crew');
    click('Lantern');
    expect(within(screen.getByRole('group',{name:'Selected crew'})).queryByText('Mara Flint')).toBeNull();
    click('Split crew');
    expect(props.onSplit).toHaveBeenCalledWith({target:{x:47,y:1},workerIds:['worker-b','worker-c'],durationMinutes:60});
    expect(props.dispatch).not.toHaveBeenCalled();
    expect(props.preview).not.toHaveBeenCalled();
  });

  it('keeps induction as a single dispatch with an explicit solo vs full crew decision', async () => {
    const props = setup();
    props.snapshot.company!.tutorial_used = false;
    render(<DeepClaimDispatch {...props} />);
    const options = screen.getByRole('group',{name:'First shift options'});
    expect(options).toHaveTextContent('10 coal');
    expect(options).toHaveTextContent('12 stone');
    expect(options).toHaveTextContent('12 XP');
    expect(screen.queryByText('Split crew')).toBeNull();
    expect(button('Full crew · 7 cr')).toHaveAttribute('aria-pressed','true');
    click('Ivo solo · 2 cr');
    click('Review dispatch');
    await waitFor(() => expect(screen.getByText('Quote unavailable')).toBeInTheDocument());
    expect(props.preview).toHaveBeenCalledWith(expect.objectContaining({tutorial:true,worker_ids:['worker-b'],duration_minutes:20}));
    expect(props.dispatch).not.toHaveBeenCalled();
  });

  it('never replaces a busy, missing or insufficiently rested worker with a paid substitute', () => {
    const props = setup();
    props.snapshot.workers[1].assigned_job_id = 'shift';
    props.snapshot.workers[2].energy = 0;
    const view = render(<DeepClaimDispatch {...props} initialWorkers={['worker-b','worker-c']} />);
    expect(button('Review dispatch')).toBeDisabled();
    expect(screen.queryByText('Split crew')).toBeNull();
    click('Change crew');
    expect(screen.getByRole('checkbox',{name:'Send Mara Flint'})).not.toBeChecked();
    expect(button(/Lantern · On shift/)).toBeDisabled();
    view.rerender(<DeepClaimDispatch key="removed" {...props} initialWorkers={['worker-a','missing']} />);
    expect(screen.getByText('No crew selected')).toBeInTheDocument();
    expect(button('Review dispatch')).toBeDisabled();
  });

  it('does not offer an unusable split with one free slot, a stale revision or one eligible deposit', () => {
    const props = setup();
    const ui = render(<DeepClaimDispatch {...props} />);
    expect(button('Split crew')).toBeEnabled();
    props.snapshot.company!.crew_slots = 1;
    ui.rerender(<DeepClaimDispatch {...props} />);
    expect(screen.queryByText('Split crew')).toBeNull();
    props.snapshot.company!.crew_slots = 2;
    props.snapshot.management!.revision--;
    ui.rerender(<DeepClaimDispatch {...props} />);
    expect(screen.queryByText('Split crew')).toBeNull();
    props.snapshot.management!.revision++;
    props.snapshot.world = { ...props.snapshot.world!, tiles:props.snapshot.world!.tiles.filter(tile => tile.x !== 49) };
    ui.rerender(<DeepClaimDispatch {...props} />);
    expect(screen.queryByText('Split crew')).toBeNull();
  });
});
