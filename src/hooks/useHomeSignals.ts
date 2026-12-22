import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useClub } from "@/contexts/ClubContext";
import { supabase } from "@/integrations/supabase/client";
import { QUERY_TIMEOUT_MS, withTimeout } from "@/lib/asyncGuards";
import { readCoreRun } from "@/lib/nexus/core/persistence";
import {
  nexusHomeCheckpoint,
  type HomeDrop,
  type HomePortfolio,
  type HomeProgress,
  type HomeSignals,
} from "@/lib/home/signals";

async function load<T>(
  query: PromiseLike<{ data: unknown; error: { message: string } | null }>,
  label: string,
): Promise<T> {
  const { data, error } = await withTimeout(query, QUERY_TIMEOUT_MS, label);
  if (error) throw new Error(error.message);
  return data as T;
}
export function useHomeSignals(installed: Set<string>) {
  const { user } = useAuth(),
    { club } = useClub(),
    cache = useQueryClient(),
    uid = user?.id,
    cid = club?.id;
  const root = ["home-signals", uid, cid],
    ready = !!uid && !!cid;
  const [checkpoint, setCheckpoint] = useState<HomeSignals["checkpoint"]>(null);
  const nexusEnabled = ready && installed.has("nexus-defense");
  const dropEnabled = ready && installed.has("daily-find");
  const portfolioEnabled = ready && installed.has("portfolio-wars");
  const forgeEnabled = ready && installed.has("workout-competition");
  useEffect(() => {
    const read = () =>
      setCheckpoint(
        nexusEnabled ? nexusHomeCheckpoint(readCoreRun(uid, cid)) : null,
      );
    read();
    window.addEventListener("focus", read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("focus", read);
      window.removeEventListener("storage", read);
    };
  }, [uid, cid, nexusEnabled]);
  const progress = useQuery({
    queryKey: [...root, "progress"],
    enabled: ready,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: 1,
    queryFn: async () => {
      const data = await load<HomeProgress>(
        supabase.rpc("dh_home_progress" as never, { p_club_id: cid } as never),
        "Home progress",
      );
      cache.setQueryData(["dh-score", uid, cid], {
        score: data.score,
        unlocked: data.unlocked,
      });
      return data;
    },
  });
  const drop = useQuery({
    queryKey: [...root, "drop"],
    enabled: dropEnabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: 1,
    queryFn: () =>
      load<HomeDrop[]>(
        supabase
          .from("daily_finds" as never)
          .select("id,title,kind,created_at,profiles:user_id(display_name)")
          .eq("club_id", cid)
          .order("created_at", { ascending: false })
          .limit(3),
        "Home Drop",
      ),
  });
  const portfolio = useQuery({
    queryKey: [...root, "portfolio"],
    enabled: portfolioEnabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: 1,
    queryFn: async () => {
      const row = await load<{
        id: string;
        total_value: number;
        valued_at: string | null;
        season: HomePortfolio["season"];
      } | null>(
        supabase
          .from("pw_portfolios" as never)
          .select(
            "id,total_value,valued_at,season:pw_seasons!inner(starting_cash,status)",
          )
          .eq("club_id", cid)
          .eq("user_id", uid)
          .eq("season.status", "active")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        "Home portfolio",
      );
      if (!row) return null;
      const history = await load<HomePortfolio["history"]>(
        supabase
          .from("pw_daily_values" as never)
          .select("value,trading_date")
          .eq("club_id", cid)
          .eq("portfolio_id", row.id)
          .order("trading_date", { ascending: false })
          .limit(7),
        "Home portfolio history",
      ).catch(() => []);
      return { ...row, history: (history || []).slice().reverse() };
    },
  });
  const forge = useQuery({
    queryKey: [...root, "forge"],
    enabled: forgeEnabled,
    staleTime: 30_000,
    retry: 1,
    queryFn: () =>
      load<{ id: string; title: string | null } | null>(
        supabase
          .from("workout_log_sessions" as never)
          .select("id,title")
          .eq("club_id", cid)
          .eq("user_id", uid)
          .eq("status", "in_progress")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        "Home FORGE",
      ),
  });
  // Disabled queries still expose their cache. Drop that data before a
  // previous installation can surface in a widget or the home editor.
  const signal = <T>(q: { data: T; isLoading: boolean; isError: boolean }, enabled: boolean) => ({
    data: enabled ? q.data : undefined,
    loading: enabled && q.isLoading,
    error: enabled && q.isError,
  });
  return {
    data: {
      progress: signal(progress, ready),
      drop: signal(drop, dropEnabled),
      portfolio: signal(portfolio, portfolioEnabled),
      forge: signal(forge, forgeEnabled),
      checkpoint: nexusEnabled ? checkpoint : null,
    } satisfies HomeSignals,
    refresh: () =>
      Promise.allSettled([
        ...(ready ? [progress.refetch()] : []),
        ...(dropEnabled ? [drop.refetch()] : []),
        ...(portfolioEnabled ? [portfolio.refetch()] : []),
        ...(forgeEnabled ? [forge.refetch()] : []),
      ]),
    refreshing:
      (ready && progress.isFetching) ||
      (dropEnabled && drop.isFetching) ||
      (portfolioEnabled && portfolio.isFetching) ||
      (forgeEnabled && forge.isFetching),
  };
}
