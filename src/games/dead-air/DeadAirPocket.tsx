import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { PocketActionKeys, PocketDpad, type PocketDirection } from '@/components/pocket/PocketHandheld';
import type { PocketGameProps } from '@/components/pocket/cartridges';
import { PocketDeviceContext } from '@/components/pocket/deviceContext';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useSoundSettings } from '@/hooks/useSoundSettings';
import { createOpening, type OpeningView } from './controller';
import { HEIGHT, WIDTH } from './engine.js';
import { chapterView } from './chapterOne';
import './deadAirPocket.css';

export default function DeadAirPocket({ onExitPocketGame }: PocketGameProps) {
  const { user } = useAuth();
  const { club } = useClub();
  if (!user?.id || !club?.id) {
    return (
      <div className="mesomon pocket-menu-frame dead-air">
        <main className="pocket-lcd da-access">
          <p>Open Dead Air from your club to play.</p>
          <button type="button" onClick={onExitPocketGame}>Return to cartridges</button>
        </main>
      </div>
    );
  }
  const scope = [club.id, user.id].map(encodeURIComponent).join(':');
  return <CameraTwo key={scope} scope={scope} onExitPocketGame={onExitPocketGame} />;
}

function CameraTwo({ scope, onExitPocketGame }: PocketGameProps & { scope: string }) {
  const [view, setView] = useState<OpeningView | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const keepProgressButton = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const controller = useRef<ReturnType<typeof createOpening> | null>(null);
  const powerGuard = useContext(PocketDeviceContext)?.beforePowerOff;
  const { settings: soundSettings } = useSoundSettings();
  const paused = view?.paused ?? false;
  const mode = view?.mode ?? 'title';
  const room = mode === 'room';
  const chapter = view?.chapter;
  const scene = chapter ? chapterView(chapter) : undefined;
  const chapterName = chapter?.section === 'continuity' ? 'Continuity' : 'Stand By';

  useLayoutEffect(() => {
    function moveChoice(direction: PocketDirection) {
      const container = menu.current?.open ? menu.current : actions.current;
      const buttons = Array.from(container?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
      if (!buttons.length) return;
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = direction === 'up' || direction === 'left' ? -1 : 1;
      buttons[index < 0 ? (step > 0 ? 0 : buttons.length - 1) : (index + step + buttons.length) % buttons.length].focus();
    }
    function activateChoice() {
      const active = document.activeElement;
      const container = menu.current?.open ? menu.current : actions.current;
      if (active instanceof HTMLButtonElement && container?.contains(active)) {
        active.click();
        return true;
      }
      return false;
    }
    const current = createOpening(canvas.current!, scope, setView, moveChoice, activateChoice);
    controller.current = current;
    if (powerGuard) powerGuard.current = current.prepareExit;
    return () => {
      if (powerGuard?.current === current.prepareExit) powerGuard.current = null;
      controller.current = null;
      current.dispose();
    };
  }, [powerGuard, scope]);

  useLayoutEffect(() => {
    const dialog = menu.current;
    if (!dialog) return;
    if (paused && !dialog.open) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      resumeButton.current?.focus();
    } else if (paused) {
      (view?.confirmRestart ? keepProgressButton.current : resumeButton.current)?.focus();
    } else if (dialog.open) {
      dialog.close();
      const active = previousFocus.current;
      (active?.isConnected && active !== document.body ? active : menuButton.current)?.focus();
    }
  }, [paused, view?.confirmRestart]);

  function eject() {
    controller.current?.prepareExit();
    onExitPocketGame();
  }

  const pictureDescription = chapter
    ? `${chapterName}. ${view?.feed === 'tape' ? 'Tape, 1986' : 'House, 2026'}. ${view?.line}`
    : room
    ? 'Studio A. Nell stands between the entrance monitor, a pit with two overlapping versions of the studio, and an edit booth on the right.'
    : mode === 'title'
      ? 'Dead Air. An illuminated television transmitter stands over a dark station.'
      : 'Bellwether station footage. Dialogue appears below.';
  const soundOff = view?.muted || !soundSettings.master || !soundSettings.categories.ambient;
  const onConfirm = () => controller.current?.activate('a');

  return (
    <div className="mesomon pocket-menu-frame dead-air" data-dead-air-screen={mode}
      data-dead-air-room={chapter?.section ?? 'studio-a'} data-dead-air-checkpoint={view?.checkpoint} data-da-reduced={view?.reduced || undefined}>
      <main className="pocket-lcd da-lcd" aria-label="Dead Air · Camera Two">
        <div className="da-picture-area">
          <div className="da-picture">
            <canvas ref={canvas} width={WIDTH} height={HEIGHT} role="img" aria-label={pictureDescription} />
            {(room || chapter) && (
              <div className="da-osd" data-da-feed={view?.feed}>
                <span>{chapter ? chapterName.toUpperCase() : 'FIND MY MARK'}</span><span>{view?.feed === 'tape' ? 'TAPE / 1986' : 'HOUSE / 2026'}</span>
              </div>
            )}
            {!!view?.wipe && !view.reduced && <span key={view.wipe} className="da-wipe" aria-hidden="true" />}
          </div>
        </div>
        <div className="da-caption">
          <div className="da-copy" aria-live="polite" aria-atomic="true">
            <span className="da-speaker">{view?.speaker}</span>
            <p>{view?.line}</p>
          </div>
          <div className="da-actions" ref={actions}>
            {view?.action && (
              <button type="button" className="da-primary" onClick={view.action.invoke}>{view.action.label}</button>
            )}
            {view?.secondary && <button type="button" onClick={view.secondary.invoke}>{view.secondary.label}</button>}
            {(mode === 'title' || mode === 'end') && (
              <button type="button" onClick={eject}>Return to cartridges</button>
            )}
          </div>
        </div>
      </main>
      <section className="mm-control-deck" aria-label="Handheld controls">
        <PocketDpad browseLabel={chapter ? 'Explore the set' : 'Choose an action'} directionLabels={scene ? {
          left: scene.previousLabel ? 'Left — ' + scene.previousLabel : 'Left',
          right: scene.nextLabel ? 'Right — ' + scene.nextLabel : 'Right',
          up: 'Up — ' + scene.actionLabel, down: scene.secondaryLabel ? 'Down — ' + scene.secondaryLabel : 'Down',
        } : room ? { up: 'Inspect' } : undefined}
          onDirection={direction => controller.current?.direction(direction)}
          hold={room && !paused ? {
            direction: view.held,
            start: direction => controller.current?.startHold(direction),
            stop: released => controller.current?.stopHold(released),
          } : undefined}
        />
        <div className="mm-quick-actions da-menu-key">
          <button ref={menuButton} type="button" className="mm-start-key" aria-label="Open pause menu"
            onClick={() => controller.current?.pause()}>Menu</button>
        </div>
        <PocketActionKeys onConfirm={onConfirm} onBack={() => controller.current?.activate('b')}
          confirmLabel={room ? 'Jump' : view?.action?.label ?? 'Advance'}
          backLabel={room || chapter ? 'Tune channel' : mode === 'still' ? 'Back to studio' : 'Menu'}
          confirmCaption={room ? 'JUMP' : chapter ? 'ACT' : 'OK'} backCaption={room || chapter ? 'TUNE' : mode === 'still' ? 'BACK' : 'MENU'}
          fireOnPointerDown={room}
        />
      </section>
      <dialog ref={menu} className="da-dialog" aria-labelledby="da-menu-title" onCancel={event => {
        event.preventDefault();
        controller.current?.closeMenu();
      }}>
        <div className="da-menu-band" />
        <h2 id="da-menu-title">{view?.confirmRestart ? 'Start a new game?' : mode === 'title' ? 'Cartridge menu' : 'Paused'}</h2>
        {view?.confirmRestart ? (
          <div className="da-menu-actions">
            <p>Starting Studio A again will replace your saved progress.</p>
            <button ref={keepProgressButton} type="button" className="da-primary"
              onClick={() => controller.current?.keepProgress()}>Keep progress</button>
            <button type="button" onClick={() => controller.current?.restart()}>Start over</button>
          </div>
        ) : <div className="da-menu-actions">
          <button ref={resumeButton} type="button" className="da-primary" onClick={() => controller.current?.closeMenu()}>Resume</button>
          {!chapter && <><button type="button" aria-label="Cue assist" aria-pressed={view?.assist ?? false}
            onClick={() => controller.current?.toggleAssist()}>Cue assist <strong>{view?.assist ? 'On' : 'Off'}</strong></button>
          <p>At the striped edge, A jumps right and tunes for you. On the camera platform, A carries the next jump right.</p></>}
          <button type="button" aria-pressed={!soundOff} disabled={!soundSettings.master || !soundSettings.categories.ambient}
            onClick={() => controller.current?.toggleSound()}>{soundOff ? 'Sound off' : 'Sound on'}</button>
          {(!soundSettings.master || !soundSettings.categories.ambient) && <p>Sound is muted in DH Club settings.</p>}
          {(room || chapter) && <button type="button" onClick={() => controller.current?.hint()}>Show a hint</button>}
          {view?.hint && <p aria-live="polite">{view.hint}</p>}
          {mode === 'title' && view?.canRestart && (
            <button type="button" onClick={() => controller.current?.askRestart()}>New game</button>
          )}
          {mode !== 'title' && <button type="button" onClick={() => controller.current?.backToTitle()}>Back to title</button>}
          <button type="button" onClick={eject}>Return to cartridges</button>
        </div>}
      </dialog>
    </div>
  );
}
