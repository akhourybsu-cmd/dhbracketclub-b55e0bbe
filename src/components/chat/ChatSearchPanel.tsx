import { useMemo, useRef } from 'react';
import { ArrowUpRight, Hash, Loader2, RotateCw, Search, SearchX, X } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { UserAvatar } from './UserAvatar';
import type { Channel, Message } from './types';
import { chatMessagePreview } from '@/lib/chatExperience';

export type ChatSearchScope = 'channel' | 'all';

interface ChatSearchPanelProps {
  query: string;
  onQueryChange: (value: string) => void;
  scope: ChatSearchScope;
  onScopeChange: (scope: ChatSearchScope) => void;
  currentChannel: Channel;
  channels: Channel[];
  results: Message[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectResult: (message: Message) => void;
  onClose: () => void;
}

function HighlightedSnippet({ content, query }: { content: string; query: string }) {
  const text = chatMessagePreview(content, Infinity);
  const needle = query.trim();
  const index = text.toLowerCase().indexOf(needle.toLowerCase());
  // Keep the matching phrase near the front so mobile line-clamping can't bury it.
  const start = Math.max(0, index - 32);
  const end = Math.min(text.length, Math.max(start + 200, index + needle.length));
  if (index < 0 || !needle) return <>{text.slice(0, end)}{end < text.length && '…'}</>;
  return (
    <>
      {start > 0 && '…'}{text.slice(start, index)}
      <mark className="rounded-sm bg-primary/15 font-semibold text-foreground">{text.slice(index, index + needle.length)}</mark>
      {text.slice(index + needle.length, end)}{end < text.length && '…'}
    </>
  );
}

export function ChatSearchPanel({
  query, onQueryChange, scope, onScopeChange, currentChannel, channels,
  results, loading, error, onRetry, onSelectResult, onClose,
}: ChatSearchPanelProps) {
  const channelNames = useMemo(() => new Map(channels.map(channel => [channel.id, channel.name])), [channels]);
  const inputRef = useRef<HTMLInputElement>(null);
  const needle = query.trim();
  const ready = needle.length >= 2;

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label="Search chat messages">
      <div className="border-b border-border/50 bg-card/40 px-3 py-3 sm:px-5">
        <div className="mx-auto w-full max-w-[760px]">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={inputRef}
                type="search"
                value={query}
                onChange={event => onQueryChange(event.target.value)}
                placeholder="Search messages"
                aria-label="Search messages"
                autoFocus
                className="chat-mobile-input h-11 rounded-xl border-border/70 bg-background pl-10 pr-11 text-base [&::-webkit-search-cancel-button]:appearance-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => { onQueryChange(''); inputRef.current?.focus(); }}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Close search"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-2 flex w-fit max-w-full gap-0.5 rounded-xl bg-muted/50 p-0.5" role="group" aria-label="Search scope">
            {([
              ['channel', '#' + currentChannel.name],
              ['all', 'All channels'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => onScopeChange(value)}
                className={cn(
                  'min-h-11 min-w-0 truncate rounded-[10px] px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  scope === value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
                aria-pressed={scope === value}
              >{label}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5">
        <div className="mx-auto w-full max-w-[760px]">
          {!ready && (
            <div className="flex flex-col items-center px-4 py-10 text-center sm:py-16">
              <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-muted/60"><Search className="h-5 w-5 text-muted-foreground" /></span>
              <h3 className="text-sm font-semibold">Find a message</h3>
              <p className="mt-1 text-xs text-muted-foreground" role="status">
                {needle ? 'Type one more character to search.' : 'Enter at least two characters.'}
              </p>
            </div>
          )}
          {ready && loading && (
            <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> Searching messages…
            </div>
          )}
          {ready && !loading && error && (
            <div role="alert" className="py-10 text-center">
              <p className="text-sm text-foreground">{error}</p>
              {onRetry && <button className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring" type="button" onClick={onRetry}><RotateCw size={15} /> Retry search</button>}
            </div>
          )}
          {ready && !loading && !error && results.length === 0 && (
            <div role="status" className="py-10 text-center">
              <SearchX className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
              <h3 className="text-sm font-semibold">No messages found</h3>
              {scope === 'channel' && <button className="inline-flex min-h-11 items-center rounded-xl px-4 text-xs font-semibold text-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring" type="button" onClick={() => onScopeChange('all')}>Search all channels</button>}
            </div>
          )}
          {ready && !loading && !error && results.length > 0 && (
            <>
              <div className="mb-1 flex items-center justify-between px-2 text-xs text-muted-foreground">
                <p role="status">{results.length} result{results.length === 1 ? '' : 's'}</p><p>Newest first</p>
              </div>
              <ul className="divide-y divide-border/40">
                {results.map(message => (
                  <li key={message.id}>
                    <button
                      type="button"
                      onClick={() => onSelectResult(message)}
                      className="group flex w-full items-start gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-muted/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-muted/70"
                    >
                      <span aria-hidden="true"><UserAvatar userId={message.user_id} name={message.profiles?.display_name || '?'} avatarUrl={message.profiles?.avatar_url} size={34} /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="break-words text-[13px] font-bold text-foreground">{message.profiles?.display_name || 'Member'}</span>
                          <time dateTime={message.created_at} className="text-[11px] text-muted-foreground">{format(new Date(message.created_at), 'MMM d, yyyy · h:mm a')}</time>
                        </div>
                        {scope === 'all' && (
                          <span className="mt-0.5 inline-flex max-w-full items-center gap-0.5 text-[11px] font-semibold text-muted-foreground">
                            <Hash className="h-3 w-3 shrink-0" /><span className="truncate">{channelNames.get(message.channel_id) || 'channel'}</span>
                          </span>
                        )}
                        <p className="mt-1 line-clamp-3 break-words text-sm leading-snug text-foreground/85">
                          <HighlightedSnippet content={message.content} query={query} />
                        </p>
                      </div>
                      <ArrowUpRight aria-hidden="true" size={15} className="mt-1 shrink-0 text-muted-foreground/60 group-hover:text-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
