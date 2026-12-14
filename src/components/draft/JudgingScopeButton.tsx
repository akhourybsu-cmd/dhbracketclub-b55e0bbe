import { Scale, X } from 'lucide-react';
import { Close } from '@radix-ui/react-popover';
import './selectionDesk.css';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface Props {
  aiContext: string | null;
  aiContextOverride: string | null;
}

/**
 * Discreet info button that reveals the judging scope (AI context / override)
 * for a draft. Visible to all players but tucked away in a popover so it's
 * never intrusive. Renders nothing when there's no scope to show.
 */
export function JudgingScopeButton({ aiContext, aiContextOverride }: Props) {
  const override = (aiContextOverride || '').trim();
  const base = (aiContext || '').trim();
  const effective = override || base;
  if (!effective) return null;

  const hasOverride = !!override;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="View judging scope"
          title="Judging scope"
          className="da-scope-button"
        >
          <Scale size={18} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} collisionPadding={12} className="da-appearance-panel da-scope-panel" aria-label="Judging scope">
        <header>
          <Scale size={18} aria-hidden="true" />
          <strong>Judging scope</strong>
          <Close type="button" aria-label="Close judging scope"><X size={18} aria-hidden="true" /></Close>
        </header>
        {hasOverride && <small>Set by the commissioner</small>}
        <p>{effective}</p>
      </PopoverContent>
    </Popover>
  );
}
