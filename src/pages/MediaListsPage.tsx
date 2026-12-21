import { Link } from "react-router-dom";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useClub } from "@/contexts/ClubContext";
import { MemberLoadError } from "@/components/member/MemberLoadError";
import { getEntries, removePick, savePick } from "@/features/mediaLists/api";
import { clubLibrary, directory } from "@/features/mediaLists/library";
import MediaLists from "@/features/mediaLists/MediaLists";
import type { RankAction } from "@/features/mediaLists/forms";
import { fromMedia, type Media } from "@/features/mediaLists/model";
import { MemberDataError, memberErrorMessage } from "@/lib/memberData";
import "@/features/mediaLists/everlist.css";
import "@/features/mediaLists/viewport.css";
import "@/features/mediaLists/discover.css";
import "@/features/mediaLists/selection.css";
import "@/features/mediaLists/ranking.css";

function Opening({ unavailable, error, retry }: { unavailable?: boolean; error?: string; retry?: () => void }) {
  return <main className="dh-media ml-opening">
    <div className="ml-entry-mark" aria-hidden><i /><i /><i /></div>
    <h1>Everlist</h1>
    {error && retry ? <MemberLoadError message={error} onRetry={retry} /> :
      <p role={unavailable ? "alert" : "status"}>
        {unavailable ? "Everlist isn’t available in this club." : "Loading your club’s lists…"}
      </p>}
    <Link className="soft" to="/dashboard" replace>Return to DH Club</Link>
  </main>;
}

export default function MediaListsPage() {
  const { user } = useAuth();
  const { club, membership, loading } = useClub();
  // The existing route AssetGuard checks visibility for every role.
  if (loading) return <Opening />;
  if (!user || !club || membership?.club_id !== club.id || club.status !== "active")
    return <Opening unavailable />;
  return <ClubLists key={club.id + "/" + user.id} userId={user.id} clubId={club.id} />;
}

function ClubLists({ userId, clubId }: { userId: string; clubId: string }) {
  const options = {
    gcTime: 0, retry: false, refetchOnWindowFocus: true, networkMode: "always",
  } as const;
  const entries = useQuery({
    ...options, queryKey: ["media-lists", clubId, userId],
    queryFn: () => getEntries(clubId), refetchInterval: 90_000,
  });
  const revoked = entries.error instanceof MemberDataError && ["42501", "PGRST301"].includes(entries.error.code ?? "");
  const roster = useQuery({
    ...options, queryKey: ["media-members", clubId, userId],
    queryFn: () => directory(clubId), enabled: !!entries.data && !revoked, staleTime: 60_000,
  });
  const data = useMemo(() => clubLibrary(userId, entries.data ?? [], roster.data ?? []),
    [userId, entries.data, roster.data]);

  if (revoked) return <Opening unavailable />;
  if (entries.isPending) return <Opening />;
  if (entries.isError && !entries.data) {
    return <Opening error={memberErrorMessage(entries.error)} retry={() => entries.refetch()} />;
  }
  async function commit(action: RankAction, media: Media) {
    if (media.id !== action.pick) throw Error("Check the title and try again.");
    const existing = data.ratings.some(r => r.person === userId && r.pick === media.id);
    const item = fromMedia(media);
    try {
      if (action.action === "remove") {
        await removePick(clubId, item);
      } else {
        await savePick(clubId, item, action.score, action.review, !existing);
      }
    } catch {
      throw Error(action.action === "remove" ? "Couldn’t remove this pick. Check your connection and try again." :
        existing ? "Couldn’t save your changes. Please try again." :
          "Couldn’t verify and save that release. Retry or choose another edition.");
    }
    // A successful write is final even if the follow-up read loses connectivity.
    await entries.refetch();
  }
  return (
    <main className="dh-media" aria-label="Everlist">
        {(entries.isError || roster.isError) && <div className="alert" role="status">
          {entries.isError ? "Couldn’t refresh these picks." : "Some member profiles may be missing."}
          <button className="link" onClick={() => entries.isError ? entries.refetch() : roster.refetch()}>Retry</button>
        </div>}
        <MediaLists data={data} commit={commit} loadingPeople={roster.isPending} />
    </main>
  );
}
