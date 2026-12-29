import { Link, Navigate } from "react-router-dom";
import { useClubAssets } from "@/hooks/useClubAssets";
import { useClub } from "@/contexts/ClubContext";
import { canDiscoverAsset } from "@/types/assets";

/**
 * Frontend defense-in-depth guard for asset-gated pages.
 *
 * Blocks navigation to a page when the parent asset is not installed/enabled
 * for the current club. App admins normally bypass so they can audit/manage
 * uninstalled assets. RLS still enforces data access at the DB layer — this
 * is purely a UX/route-leak prevention layer.
 */
export function AssetGuard({
  slug,
  children,
  fallback,
}: {
  slug: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { isInstalled, isVisible, loading, installedAssetsFailed, refresh } = useClubAssets();
  const { isAppAdmin, isClubAdmin } = useClub();

  // Wait for asset list to load before deciding — avoids flicker-redirects
  if (loading) return fallback ?? (slug === "landfall" ? (
    <main role="status" className="grid h-[100dvh] place-items-center bg-[#102e40] text-white">
      Opening Landfall…
    </main>
  ) : null);
  // Everlist reviews are only available to visible installations, including for admins.
  if (slug === "media-lists") {
    if (installedAssetsFailed) return (
      <div className="empty-state" role="alert">
        <p>Couldn’t check your club’s apps.</p>
        <button className="min-h-11 underline" onClick={refresh}>Try again</button>
        <Link className="flex min-h-11 items-center justify-center" to="/dashboard">← Return to DH Club</Link>
      </div>
    );
    return isVisible(slug) ? <>{children}</> : <Navigate to="/dashboard" replace />;
  }
  if (isAppAdmin) return <>{children}</>;
  // Keep the protected game unmounted until the club lookup succeeds.
  if ((slug === "landfall" || slug === "dh-pinball") && installedAssetsFailed) {
    return (
      <main className="grid h-[100dvh] place-content-center gap-3 bg-[#102e40] text-center text-white">
        <p role="alert">Couldn’t load your club’s games.</p>
        <button type="button" className="min-h-11 font-bold text-[#ffda88]" onClick={refresh}>
          Retry loading club games
        </button>
        <Link className="inline-flex min-h-11 items-center justify-center" to="/dh-games">← DH Games</Link>
      </main>
    );
  }
  // A direct cabinet link follows the disc shelf's hidden-game rule too.
  if (slug === "dh-pinball" && !canDiscoverAsset(slug, isVisible(slug), isClubAdmin)) {
    return <Navigate to="/dashboard" replace />;
  }
  if (!isInstalled(slug)) return <Navigate to="/dashboard" replace />;

  return <>{children}</>;
}
