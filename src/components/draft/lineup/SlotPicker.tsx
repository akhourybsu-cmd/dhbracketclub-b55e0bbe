import { Check, LockKeyhole } from 'lucide-react';
import { LineupRoleMark } from './LineupArtwork';
import type { LineupConfig } from '@/lib/draft/lineup';
import type { LineupPick } from '@/hooks/useLineupDraft';

export function SlotPicker({ config, picks, selected, onSelect, disabled = false }: {
  config: LineupConfig; picks: LineupPick[]; selected: string; onSelect: (slotId: string) => void; disabled?: boolean;
}) {
  const occupied = new Set(picks.map(pick => pick.lineup_slot_id));
  const open = config.slots.filter(slot => !occupied.has(slot.id));
  const role = open.find(slot => slot.id === selected);
  return <fieldset className="da-lineup-slot-picker" disabled={disabled}>
    <legend><span>Choose a slot</span><span>{open.length} open</span></legend>
    <div className="da-lineup-slot-options" role="group" aria-label="Lineup slots">
      {config.slots.map((slot, index) => {
        const taken = occupied.has(slot.id);
        const chosen = !taken && selected === slot.id;
        return <button type="button" key={slot.id} disabled={taken || disabled} aria-pressed={chosen}
          aria-label={`${slot.label}${taken ? ', filled' : ''}`} title={taken ? 'This slot is filled' : slot.description}
          className="da-lineup-slot-option" data-selected={chosen} data-filled={taken}
          onClick={() => onSelect(slot.id)}>
          {taken || chosen
            ? <span className="da-lineup-role-mark" aria-hidden="true">{taken ? <LockKeyhole /> : <Check />}</span>
            : <LineupRoleMark label={slot.label} index={index} />}
          <span>{slot.label}</span>
        </button>;
      })}
    </div>
    <div className="da-lineup-slot-note" aria-live="polite" aria-atomic="true">
      {role && <><strong>{role.label}</strong>{role.description && <> · {role.description}</>}</>}
    </div>
  </fieldset>;
}
