import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { CheckCircle2, Inbox, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  categories, errorCode, listRequests, reviewRequest, statuses,
  type AppRequest, type Filters, type RequestScope, type RequestStatus,
} from "@/lib/appRequests";

const all: Filters = { app: "", category: "", status: "" };
const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

function Filter({ label, value, options, change }: {
  label: string; value: string; options: Record<string, string>; change: (value: string) => void;
}) {
  return (
    <select aria-label={"Filter by " + label} value={value} onChange={event => change(event.target.value)}>
      <option value="">All {label === "status" ? "statuses" : label + "s"}</option>
      {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  );
}

type Props = { scope: RequestScope; clubId: string | null; userId: string };

export function RequestList({ scope, clubId, userId }: Props) {
  const [filters, setFilters] = useState(all);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [warning, setWarning] = useState("");
  const inbox = scope !== "mine";
  const query = useInfiniteQuery({
    queryKey: ["app-requests", userId, clubId, scope, filters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => listRequests(clubId, scope, filters, pageParam),
    getNextPageParam: page => page.has_more ? page.items.at(-1)?.id : undefined,
    retry: false,
    gcTime: 0,
    networkMode: "always",
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const apps = query.data?.pages[0].apps || [];
  const items = query.data?.pages.flatMap(p => p.items) ?? [];
  const filtering = Object.values(filters).some(Boolean);
  const showFilters = filtering || (inbox ? apps.length > 0 : items.length > 3);
  const denied = errorCode(query.error) === "42501";
  const retry = () => {
    setWarning("");
    setNotice("");
    if (query.isFetchNextPageError) void query.fetchNextPage();
    else void query.refetch();
  };

  function filter(change: Partial<Filters>) {
    setFilters(previous => ({ ...previous, ...change }));
    setNotice("");
    setWarning("");
  }

  async function review(item: AppRequest, status: RequestStatus) {
    if (pending || item.status === status) return;
    setPending(item.id);
    setWarning("");
    setNotice("");
    try {
      await reviewRequest(item, status);
      setNotice(item.app_name + " · " + statuses[status]);
      await query.refetch();
    } catch (cause) {
      const code = errorCode(cause);
      if (code === "40001" || code === "42501") {
        setWarning(code === "40001" ? "Another admin updated this request. Check its latest status." : "Review access has changed.");
        await query.refetch();
      } else setWarning("We couldn’t confirm the update. Refresh to check its status.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section aria-label={inbox ? "Request inbox" : "My requests"} className="request-list">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold">{scope === "platform" ? "All clubs" : inbox ? "Club inbox" : "Your submissions"}</h2>
        <Button variant="ghost" className="h-11 px-3 text-sm" onClick={retry} disabled={query.isFetching || !!pending}>
          <RefreshCw aria-hidden className={query.isFetching ? "motion-safe:animate-spin" : ""} /> Refresh
        </Button>
      </div>
      {!denied && showFilters && (
        <fieldset disabled={!!pending} aria-label="Filter requests" className="request-filters">
          <Filter label="app" value={filters.app} options={Object.fromEntries(apps.map(a => [a.slug, a.name]))}
            change={app => filter({ app })} />
          <Filter label="type" value={filters.category} options={categories} change={category => filter({ category })} />
          <Filter label="status" value={filters.status} options={statuses} change={status => filter({ status })} />
        </fieldset>
      )}
      {notice && <p className="request-confirm" role="status"><CheckCircle2 size={17} aria-hidden />{notice}</p>}
      {(warning || query.isError) && <div className="flex flex-wrap items-center justify-between gap-2 text-sm" role="alert">
        {denied ? "You no longer have access to these requests." : warning || "We couldn’t load your requests."}
        <Button variant="outline" onClick={retry} disabled={query.isFetching}>Retry</Button>
      </div>}
      {query.isPending && <p role="status" className="py-6 text-center text-sm">Loading requests…</p>}
      {!denied && items.map(item => (
        <article key={item.id} className="request-item">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">{item.app_name}</h3>
            <span className="request-status" data-status={item.status}>{statuses[item.status]}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {inbox && <>{item.author_name} · </>}{scope === "platform" && <>{item.club_name} · </>}
            <time dateTime={item.created_at}>{dateFormat.format(new Date(item.created_at))}</time>
          </p>
          <p className="my-3 whitespace-pre-wrap text-[15px] leading-relaxed">{item.details}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
            <span className="text-xs font-semibold text-muted-foreground">{categories[item.category]}</span>
            {inbox && <label className="flex items-center gap-2 text-xs font-medium">
              {pending === item.id ? "Saving…" : "Status"}
              <select aria-label={"Status for " + item.app_name} value={item.status} disabled={!!pending || query.isFetching}
                onChange={event => void review(item, event.target.value as RequestStatus)}>
                {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>}
          </div>
        </article>
      ))}
      {!items.length && query.isSuccess && (
        <div className="request-item flex flex-col items-center gap-3 py-8 text-center">
          <Inbox className="text-muted-foreground" size={28} aria-hidden />
          <p className="text-sm">{filtering ? "No requests match these filters." : inbox ? "Your inbox is empty." : "You haven’t sent a request yet."}</p>
          {filtering && <Button variant="outline" onClick={() => filter(all)}>Clear filters</Button>}
        </div>
      )}
      {query.hasNextPage && !denied && !query.isFetchNextPageError && (
        <Button variant="outline" onClick={() => void query.fetchNextPage()} disabled={query.isFetching || !!pending}>
          {query.isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      )}
    </section>
  );
}
