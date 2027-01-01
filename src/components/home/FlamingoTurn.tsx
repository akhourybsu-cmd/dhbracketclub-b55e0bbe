import { ArrowRight, Clapperboard } from 'lucide-react';
import { Link } from 'react-router-dom';
import cover from '@/assets/club/narrative-rpg.webp';
import { onStage, spotlight } from '@/games/flamingo/spotlight';
import { partName } from '@/games/flamingo/table';
import type { HomeTurn } from '@/hooks/useHomeStories';
import './flamingoTurn.css';

function prompt(turn: HomeTurn) {
  const { focus, vacant, invited, heading } = spotlight(turn);
  const { mine, reserved, seats, scene } = turn;
  const name = partName(turn, focus);
  if (vacant) {
    const canFill = !mine && (focus === 'all'
      ? scene.cast.some(id => !seats[id] && (!reserved || reserved === id))
      : !reserved || reserved === focus);
    return {
      heading: 'Open seat',
      title: focus === 'all' ? 'No players onstage' : focus === 'gm' ? 'The table needs a game master' : name + ' needs a player',
      action: canFill ? 'Choose a part' : 'View scene',
      cast: canFill,
    };
  }
  if (focus === 'all') {
    return {
      heading,
      title: 'Anyone in this scene can speak',
      action: invited && mine ? 'Reply as ' + partName(turn, mine) : 'View scene',
    };
  }
  if (invited) {
    return { heading, title: mine === 'gm' ? 'Continue the scene' : 'Reply as ' + name, action: 'Enter scene' };
  }
  return {
    heading,
    title: focus === 'gm' ? seats.gm + ' · Game master' : seats[focus] + ' as ' + name,
    action: 'View scene',
  };
}

export function FlamingoTurn({ turn }: { turn: HomeTurn }) {
  const { heading, title, action, cast } = prompt(turn);
  const { last, scene, mine } = turn;
  const offstage = mine && !onStage(turn);
  return (
    <section className="home-flamingo" aria-label="The Flamingo Protocol">
      <Link to={cast ? '/narrative?view=cast' : '/narrative?view=scene'}>
        <img src={cover} alt="" decoding="async" width="1536" height="1024" />
        <h2><Clapperboard size={16} aria-hidden />The Flamingo Protocol</h2>
        <div className="home-flamingo-cue" aria-live="polite" aria-atomic="true">
          <span>{heading}</span>
          <strong>{title}</strong>
        </div>
        <p>{last ? <><b>{last.speaker}</b> · {last.body}</> : scene.question}</p>
        <div className="home-flamingo-foot">
          <span>{action} <ArrowRight size={16} aria-hidden /></span>
          <small>{offstage ? 'You’re offstage' : scene.place}</small>
        </div>
      </Link>
    </section>
  );
}
