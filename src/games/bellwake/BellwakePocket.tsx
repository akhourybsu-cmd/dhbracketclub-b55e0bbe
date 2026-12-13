import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PocketActionKeys } from '@/components/pocket/PocketHandheld';
import { PocketJoystick } from '@/components/pocket/PocketJoystick';
import { PocketDeviceContext } from '@/components/pocket/deviceContext';
import type { PocketGameProps } from '@/components/pocket/cartridges';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { arcadeClientBuild, arcadeRequest } from '@/lib/arcade/client';
import { BELLWAKE } from '@/lib/arcade/bellwakeDefinition';
import { BELL_BUILD_SUFFIX } from '../../../supabase/functions/_shared/arcade/bellwake/replay.js';
import { mountBellwake } from './screen.js';
import './style.css';
import './progression.css';

export default function BellwakePocket({ movementControl, onExitPocketGame }: PocketGameProps) {
  const { user } = useAuth();
  const { club } = useClub();
  const device = useContext(PocketDeviceContext);
  const lcd = useRef<HTMLElement>(null);
  const controller = useRef<ReturnType<typeof mountBellwake> | null>(null);
  const exit = useRef(onExitPocketGame);
  const [context, setContext] = useState('title');
  const owner = (club?.id ?? 'guest') + ':' + (user?.id ?? 'guest');
  const api = useMemo(() => {
    if (!club?.id || !user?.id) return null;
    const scope = { clubId: club.id, gameKey: BELLWAKE.key, rulesetVersion: BELLWAKE.rulesetVersion };
    // Existing verifiers accept the same request shape and return an unversioned v1 ticket.
    const clientBuild = arcadeClientBuild.slice(0, 80 - BELL_BUILD_SUFFIX.length) + BELL_BUILD_SUFFIX;
    return {
      start: (requestId: string) => arcadeRequest({ ...scope, action: 'start', requestId, clientBuild }),
      step: (runId: string, sequence: number, commands: unknown[]) =>
        arcadeRequest({ ...scope, action: 'step', runId, sequence, commands }, 20000),
      board: () => arcadeRequest({ ...scope, action: 'board' }),
    };
  }, [club?.id, user?.id]);
  useLayoutEffect(() => {
    exit.current = onExitPocketGame;
  }, [onExitPocketGame]);
  useLayoutEffect(() => {
    if (!lcd.current) return;
    const game = mountBellwake(lcd.current, {
      prefix: 'dh:bellwake:v1:' + owner,
      api,
      onContext: setContext,
      onExit: () => exit.current(),
    });
    controller.current = game;
    if (device?.beforePowerOff) device.beforePowerOff.current = game.power;
    return () => {
      if (device?.beforePowerOff.current === game.power) device.beforePowerOff.current = null;
      controller.current = null;
      game.dispose();
    };
  }, [owner, api, device?.beforePowerOff]);
  return (
    <div className="mesomon pocket-menu-frame bw-cartridge" data-movement={movementControl ?? 'joystick'}>
      <main ref={lcd} className="pocket-lcd bw-screen" aria-label="Bellwake game screen" />
      <div className="mm-control-deck">
        <PocketJoystick inputContext={owner + ':' + context} onMove={(v) => controller.current?.movement(v)} />
        <PocketActionKeys
          onConfirm={() => controller.current?.confirm()}
          onBack={() => controller.current?.back()}
          confirmLabel={context.startsWith('playing') ? 'Pause watch' : 'Select'}
          backLabel="Back or pause"
          confirmCaption={context.startsWith('playing') ? 'PAUSE' : 'SELECT'}
        />
      </div>
    </div>
  );
}
