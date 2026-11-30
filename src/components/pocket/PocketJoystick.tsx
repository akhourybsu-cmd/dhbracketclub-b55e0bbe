import { useLayoutEffect, useRef } from 'react';
import { bindPocketJoystick, type PocketVector } from './joystickInput';
import './pocketJoystick.css';

interface JoystickProps {
  /** Change when the cartridge starts, pauses, opens a choice, resumes, or changes owner. */
  inputContext: string;
  onMove: (vector: PocketVector) => void;
  label?: string;
}

export function PocketJoystick({ inputContext, onMove, label = 'Movement joystick' }: JoystickProps) {
  const base = useRef<HTMLDivElement>(null);
  const cap = useRef<HTMLSpanElement>(null);
  const receiver = useRef(onMove);
  useLayoutEffect(() => {
    receiver.current = onMove;
  }, [onMove]);
  useLayoutEffect(() => {
    if (base.current && cap.current) {
      return bindPocketJoystick(base.current, cap.current, (vector) => receiver.current(vector));
    }
  }, [inputContext]);

  return (
    <div ref={base} className="pocket-joystick" data-pocket-control="joystick" role="group" aria-label={label}>
      <span ref={cap} className="pocket-joystick-cap" aria-hidden="true" />
    </div>
  );
}
