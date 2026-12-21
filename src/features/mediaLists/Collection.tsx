import { useState } from 'react';
import { ArrowUpRight, ChevronRight, Edit3, ImageOff } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { categories, formatScore, type Entry, type Filter, type Item } from './model';

export function Categories({ value, onChange, all = true }: {
  value: Filter; onChange(value: Filter): void; all?: boolean;
}) {
  return <div className="el-categories" role="group" aria-label="Category">
    {(Object.keys(categories) as Filter[]).filter(k => all || k !== 'all').map(key => {
      const [label, Icon] = categories[key];
      return <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
        <Icon size={18} aria-hidden />{label}
      </button>;
    })}
  </div>;
}

export function Cover({ item }: { item: Item }) {
  const [broken, setBroken] = useState('');
  return <span className={'el-cover el-' + item.category}>
    {broken === item.artwork ? <ImageOff size={19} aria-label="Artwork unavailable" />
      : <img src={item.artwork} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        onError={() => setBroken(item.artwork)} />}
  </span>;
}

export function Person({ person }: { person: Entry }) {
  return <span className="el-person">
    <Avatar className="size-8">
      {person.avatar_url && <AvatarImage src={person.avatar_url} alt="" />}
      <AvatarFallback>{person.display_name.slice(0, 1)}</AvatarFallback>
    </Avatar>
    <b>{person.display_name}</b>
  </span>;
}

export function Source({ item }: { item: Item }) {
  const host = new URL(item.url).hostname.replace(/^www\./, '');
  return <a className="el-source" href={item.url} target="_blank" rel="noopener noreferrer">
    {host} <ArrowUpRight size={15} aria-hidden />
  </a>;
}

export function ItemInfo({ item }: { item: Item }) {
  return <span className="el-info"><strong>{item.title}</strong><small>{item.subtitle || categories[item.category][0]}</small></span>;
}

export function ListedPick({ entry, rank, myScore, onOpen, onEdit }: {
  entry: Entry; rank?: number; myScore?: number; onOpen(): void; onEdit?: () => void;
}) {
  return <article className="el-row">
    <button className="el-row-main" onClick={onOpen}>
      {rank ? <span className="el-rank" data-top={rank <= 3}>#{rank}</span> : null}
      <Cover item={entry} />
      <span className="el-info">
        {!rank && <Person person={entry} />}
        <strong>{entry.title}</strong>
        <small>{entry.subtitle || categories[entry.category][0]}</small>
        {entry.review && <span className="el-excerpt">{entry.review}</span>}
      </span>
      <span className="el-scores">
        <span className="el-score">{formatScore(entry.score)}</span>
        {myScore != null && <small>You {formatScore(myScore)}</small>}
      </span>
      {!onEdit && <ChevronRight aria-hidden className="el-go" size={15} />}
    </button>
    {onEdit && <button className="el-icon" aria-label={'Edit ' + entry.title} onClick={onEdit}><Edit3 size={17} /></button>}
  </article>;
}
