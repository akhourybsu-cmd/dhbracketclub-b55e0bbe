import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';

type Shortcut = { tabId: string; label: string; icon: ReactNode; current: boolean; select: () => void };
const Publish = createContext<((choices: Shortcut[] | null) => void) | null>(null);
const Choices = createContext<Shortcut[] | null>(null);

/** Only the open drawer subscribes to a room's available tabs. No room data
 * fetch or separate set of permission checks is needed for these shortcuts. */
export function RoomShortcutProvider({ children }: { children: ReactNode }) {
  const [choices, setChoices] = useState<Shortcut[] | null>(null);
  return <Publish.Provider value={setChoices}>
    <Choices.Provider value={choices}>{children}</Choices.Provider>
  </Publish.Provider>;
}

export function RoomShortcuts({ choices }: { choices: Shortcut[] }) {
  const publish = useContext(Publish);
  useLayoutEffect(() => {
    publish?.(choices);
    return () => publish?.(null);
  }, [publish, choices]);
  return null;
}

export function RoomJumpMenu({ onJump }: { onJump: (tabId: string) => void }) {
  const choices = useContext(Choices);
  if (!choices?.length) return null;
  return <nav aria-label="Jump to room view" className="da-room-jump">
    {choices.map(({ label, tabId, icon, current, select }) =>
      <button key={tabId} type="button" aria-current={current ? 'location' : undefined}
        onClick={() => { select(); onJump(tabId); }}>
        {icon}<span>{label}</span>{current && <Check aria-hidden="true" />}
      </button>)}
  </nav>;
}
