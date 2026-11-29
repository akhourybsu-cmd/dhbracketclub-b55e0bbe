import { BookOpen, CalendarClock, LockKeyhole, Target, Trophy, Users, Medal } from 'lucide-react';
import { ReportHeader, ReportLink } from '@/components/pickem/PickemReport';

const rules = [
  { icon: Target, title: 'Pick a winner', body: 'Choose one team per matchup. Each winning pick earns one point. A game that ends in a tie awards no points.' },
  { icon: CalendarClock, title: 'Change your pick', body: 'You can change a saved pick while that game is open. Each matchup normally closes 48 hours before its own kickoff.' },
  { icon: LockKeyhole, title: 'Check the deadline', body: 'A postponement keeps the earlier deadline. A commissioner can briefly reopen a scheduled matchup. Live games and finals stay closed.' },
  { icon: Users, title: 'See club picks', body: 'Club percentages appear once that matchup closes. Picks for games still open stay private.' },
  { icon: Medal, title: 'Break a weekly tie', body: 'Predict the combined score of the featured game before its deadline. The player with the most correct picks wins. If players tie, the closer prediction wins. If those match too, the players share the rank.' },
  { icon: Trophy, title: 'Win the season', body: 'Season standings count correct picks as games finish. Ties go to the best average weekly rank, then to the most weekly wins. Those tiebreakers count completed weeks.' },
];

export default function PickemRulesPage() {
  return <div className="pk-report">
    <ReportHeader title="Pick’em rules" icon={BookOpen} />
    <div className="pk-report-rules">{rules.map(({ icon: Icon, title, body }) =>
      <section key={title} className="pk-report-panel pk-report-rule">
        <Icon size={19} aria-hidden /><div><h2>{title}</h2><p>{body}</p></div>
      </section>)}</div>
    <div><ReportLink to="/pickem">Open Pick’em</ReportLink></div>
  </div>;
}
