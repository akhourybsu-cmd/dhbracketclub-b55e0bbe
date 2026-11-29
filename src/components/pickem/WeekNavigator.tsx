import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NflWeek } from '@/hooks/usePickem';

type Props = {
  weeks: NflWeek[];
  currentWeek: number;
  basePath: string;
};

export function WeekNavigator({ weeks, currentWeek, basePath }: Props) {
  const [search] = useSearchParams();
  const scoped = search.has('weekId');
  const toWeek = (week: NflWeek) => `${basePath}/${week.week_number}${scoped ? `?weekId=${encodeURIComponent(week.id)}` : ''}`;
  const ordered = [...weeks].sort((a, b) => a.week_number - b.week_number);
  const index = ordered.findIndex(week => week.week_number === currentWeek);
  const previous = ordered[index - 1];
  const next = index >= 0 ? ordered[index + 1] : undefined;
  const rail = useRef<HTMLDivElement>(null);
  const selected = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const strip = rail.current;
    const item = selected.current;
    if (!strip || !item) return;
    const { left, right } = strip.getBoundingClientRect();
    const bounds = item.getBoundingClientRect();
    if (bounds.left < left || bounds.right > right) {
      strip.scrollLeft += bounds.left - left - (strip.clientWidth - item.offsetWidth) / 2;
    }
  }, [currentWeek, index]);

  return <nav className="nfl-week-navigator space-y-1" aria-label="Choose a week">
    <div className="flex items-center justify-between gap-2">
      {previous ? <Link to={toWeek(previous)} aria-label={`Previous week: ${previous.label}`} className="flex min-h-11 items-center gap-1 text-xs font-bold">
        <ChevronLeft size={16} aria-hidden />{previous.label}</Link> : <span />}
      {next ? <Link to={toWeek(next)} aria-label={`Next week: ${next.label}`} className="flex min-h-11 items-center gap-1 text-xs font-bold">
        {next.label}<ChevronRight size={16} aria-hidden /></Link> : <span />}
    </div>
    <div ref={rail} className="flex gap-1.5 overflow-x-auto px-1 pb-1.5 scrollbar-none snap-x">
      {ordered.map(week => {
        const active = week.week_number === currentWeek;
        return <Link key={week.id} ref={active ? selected : undefined} to={toWeek(week)}
          aria-label={week.label || `Week ${week.week_number}`} aria-current={active ? 'page' : undefined}
          className={cn('nfl-week-button relative shrink-0 min-w-11 h-11 px-3 flex items-center justify-center text-xs font-extrabold snap-start',
            active ? 'text-gold' : 'bg-muted/40 text-muted-foreground hover:bg-muted/60 hover:text-foreground')}>
          {active && <span className="absolute inset-0 nfl-week-active" aria-hidden />}
          <span className="relative tabular-nums">{week.week_number}</span>
        </Link>;
      })}
    </div>
  </nav>;
}
