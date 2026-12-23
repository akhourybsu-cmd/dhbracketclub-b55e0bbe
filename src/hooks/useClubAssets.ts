import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { replaceEqualDeep } from '@tanstack/react-query';
import type { Json } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { useClub } from '@/contexts/ClubContext';
import { useAuth } from '@/contexts/AuthContext';
import type { PlatformAsset, InstalledAsset } from '@/types/assets';
import { canDiscoverAsset, NAV_ASSET_SLUGS } from '@/types/assets';
import { libraryHasGames } from '@/lib/gameLibraries';
import { HYDRATE_TIMEOUT_MS, QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';

interface UseClubAssetsReturn {
  installedAssets: InstalledAsset[];
  allAssets: PlatformAsset[];
  loading: boolean;
  /** The active club's installed asset list could not be loaded. Retry with refresh(). */
  installedAssetsFailed: boolean;
  catalogFailed: boolean;
  /** Asset ids currently being installed — drives per-card inline spinners. */
  pendingInstall: Set<string>;
  /** Installed-row ids currently being uninstalled. */
  pendingUninstall: Set<string>;
  /** Installed-row ids whose enable/visible toggle is in flight. */
  pendingToggle: Set<string>;
  /** True if slug is installed AND enabled for this club */
  isInstalled: (slug: string) => boolean;
  /** True if slug is installed, enabled, AND visible_to_members */
  isVisible: (slug: string) => boolean;
  /** Core navigation is always available. App links require a visible installation. */
  filterNavPaths: (paths: string[]) => string[];
  install: (assetId: string) => Promise<void>;
  uninstall: (installedId: string) => Promise<void>;
  /** Re-insert an asset after an undo — used by the optimistic uninstall flow. */
  restore: (asset: InstalledAsset) => Promise<void>;
  setEnabled: (installedId: string, enabled: boolean) => Promise<void>;
  setVisible: (installedId: string, visible: boolean) => Promise<void>;
  refresh: () => Promise<void>;
}

const addToSet = (s: Set<string>, v: string) => {
  const next = new Set(s); next.add(v); return next;
};
const removeFromSet = (s: Set<string>, v: string) => {
  const next = new Set(s); next.delete(v); return next;
};

// The shell, drawer, home and route guards can mount independently. Share the
// current request, never a cached result from another account or club.
function loadCatalog(clubId: string) {
  return withTimeout(
    Promise.allSettled([
      withTimeout(
        supabase.from('platform_assets')
          .select('*')
          .eq('is_active', true)
          .order('sort_order'),
        QUERY_TIMEOUT_MS,
        'platform assets',
      ),
      withTimeout(
        supabase.from('club_installed_assets')
          .select('*, asset:platform_assets(*)')
          .eq('club_id', clubId)
          .order('sort_order'),
        QUERY_TIMEOUT_MS,
        'club installed assets',
      ),
    ]),
    HYDRATE_TIMEOUT_MS,
    'club assets hydrate',
  );
}

const reads = new Map<string, ReturnType<typeof loadCatalog>>();
function readCatalog(scope: string, clubId: string) {
  const active = reads.get(scope);
  if (active) return active;
  const request = loadCatalog(clubId).finally(() => {
    if (reads.get(scope) === request) reads.delete(scope);
  });
  reads.set(scope, request);
  return request;
}

type Refresh = (background: boolean) => Promise<void>;
type Edit = (rows: InstalledAsset[]) => InstalledAsset[];
interface Reader { refresh: Refresh; edit: (change: Edit) => void }
const readers = new Map<string, Set<Reader>>();

// Publish committed edits to mounted views immediately. Only re-read when
// there was a pending request that might have captured the previous value.
function installationsChanged(scope: string, apply: Edit) {
  const superseded = reads.delete(scope);
  readers.get(scope)?.forEach(reader => {
    reader.edit(apply);
    if (superseded) void reader.refresh(true);
  });
}

function upsert(row: InstalledAsset): Edit {
  return rows => rows.some(item => item.asset_id === row.asset_id)
    ? rows.map(item => item.asset_id === row.asset_id ? row : item)
    : [...rows, row];
}

export function useClubAssets(): UseClubAssetsReturn {
  const { club, isClubAdmin } = useClub();
  const clubId = club?.id;
  const { user } = useAuth();
  const scope = user && clubId ? `${user.id}:${clubId}` : '';
  const [loadedScope, setLoadedScope] = useState('');
  const [installedAssets, setInstalledAssets] = useState<InstalledAsset[]>([]);
  // Inactive catalog rows can be visible to platform admins or null under member RLS.
  // Neither is a playable installation, even if its club flag is still enabled.
  const clubAssets = useMemo(() => installedAssets.filter(row =>
    loadedScope === scope && row.club_id === clubId && row.asset && row.asset.is_active !== false,
  ), [installedAssets, clubId, loadedScope, scope]);
  const [allAssets, setAllAssets] = useState<PlatformAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [failedClubId, setFailedClubId] = useState<string | null>(null);
  // Transient "pending" sets — drive per-asset spinners without freezing the UI.
  const [pendingInstall, setPendingInstall] = useState<Set<string>>(new Set());
  const [pendingUninstall, setPendingUninstall] = useState<Set<string>>(new Set());
  const [pendingToggle, setPendingToggle] = useState<Set<string>>(new Set());

  // Mirror current state in a ref so callbacks captured by toasts (or any
  // long-lived consumer) always see the latest installedAssets without
  // having to be in the useCallback dependency list. Without this, the
  // Undo toast's onClick captures a stale array and the dedup early-return
  // misfires.
  const installedRef = useRef<InstalledAsset[]>(clubAssets);
  useEffect(() => { installedRef.current = clubAssets; }, [clubAssets]);
  const latestRequest = useRef<symbol>();
  const readyScope = useRef<string>();

  const fetchAssets = useCallback(async (quiet: boolean) => {
    // A second subscriber may join the first request during hydration. Its
    // refresh must not turn our initial failure into a silent empty state.
    const background = quiet && readyScope.current === scope;
    const request = Symbol();
    latestRequest.current = request;
    if (!scope || !clubId) {
      setCatalogFailed(false);
      readyScope.current = undefined;
      setLoadedScope(''); setFailedClubId(null); setInstalledAssets([]); setAllAssets([]); setLoading(false);
      return;
    }
    if (!background) {
      readyScope.current = undefined;
      setLoading(true);
      setFailedClubId(null);
    }
    try {
      const [platformResult, installedResult] = await readCatalog(scope, clubId);
      if (request !== latestRequest.current) return;
      const platformResponse = platformResult.status === 'fulfilled' ? platformResult.value : null;
      const installedResponse = installedResult.status === 'fulfilled' ? installedResult.value : null;
      if (platformResult.status === 'rejected') {
        console.error('[useClubAssets] platform_assets fetch failed:', platformResult.reason);
      }
      if (installedResult.status === 'rejected') {
        console.error('[useClubAssets] club_installed_assets fetch failed:', installedResult.reason);
      }
      if (platformResponse?.error) {
        console.error('[useClubAssets] platform_assets fetch error:', platformResponse.error.message, platformResponse.error.code);
      }
      if (installedResponse?.error) {
        console.error('[useClubAssets] club_installed_assets fetch error:', installedResponse.error.message, installedResponse.error.code);
      }
      // A failed background refresh must not eject someone from an active game.
      if (!background || (platformResponse && !platformResponse.error)) {
        setCatalogFailed(!platformResponse || !!platformResponse.error);
        setAllAssets(previous => replaceEqualDeep(previous, (platformResponse?.data as PlatformAsset[]) ?? []));
      }
      const failed = installedResult.status === 'rejected' || !!installedResponse?.error;
      if (!background || !failed) {
        setFailedClubId(failed ? clubId : null);
        setInstalledAssets(previous => replaceEqualDeep(previous, (installedResponse?.data as InstalledAsset[]) ?? []));
      }
    } catch (err) {
      if (request !== latestRequest.current) return;
      console.error('[useClubAssets] unexpected fetch error:', err);
      if (background) return;
      setCatalogFailed(true);
      setFailedClubId(clubId);
      setAllAssets([]);
      setInstalledAssets([]);
    } finally {
      if (request === latestRequest.current) {
        readyScope.current = scope;
        setLoadedScope(scope);
        setLoading(false);
      }
    }
  }, [clubId, scope]);

  const refresh = useCallback(async () => {
    const active = readers.get(scope);
    if (active) await Promise.all(Array.from(active, reader => reader.refresh(reader.refresh !== fetchAssets)));
  }, [scope, fetchAssets]);

  useEffect(() => {
    const active = readers.get(scope) ?? new Set<Reader>();
    const reader = { refresh: fetchAssets, edit: setInstalledAssets };
    readers.set(scope, active);
    active.add(reader);
    void refresh();
    let lastFocus = -Infinity;
    const resume = () => {
      if (document.hidden || Date.now() - lastFocus < 15_000) return;
      lastFocus = Date.now();
      void fetchAssets(true);
    };
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      latestRequest.current = undefined;
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
      active.delete(reader);
      if (!active.size) { readers.delete(scope); reads.delete(scope); }
    };
  }, [scope, fetchAssets, refresh]);

  const isInstalled = useCallback((slug: string) =>
    clubAssets.some(ia => ia.asset?.slug === slug && ia.enabled),
    [clubAssets]);

  const isVisible = useCallback((slug: string) => {
    const ia = clubAssets.find(ia => ia.asset?.slug === slug);
    if (!ia) return false; // not installed = not visible
    return ia.enabled && ia.visible_to_members;
  }, [clubAssets]);

  const filterNavPaths = useCallback((paths: string[]) => {
    return paths.filter(p => {
      if (p === '/dh-pocket' || p === '/dh-games') {
        return libraryHasGames(p, slug => isInstalled(slug) && canDiscoverAsset(slug, isVisible(slug), isClubAdmin));
      }
      if (p.startsWith('/dh-pocket?game=')) {
        const game = p.slice('/dh-pocket?game='.length);
        return libraryHasGames('/dh-pocket', slug => slug === game && isInstalled(slug) && canDiscoverAsset(slug, isVisible(slug), isClubAdmin));
      }
      const slug = NAV_ASSET_SLUGS[p];
      if (!slug) return true; // non-asset paths always pass (dashboard, compete, profile…)
      return isVisible(slug);
    });
  }, [isClubAdmin, isInstalled, isVisible]);

  /**
   * Optimistic install. Inserts a temporary InstalledAsset row into local
   * state immediately so the UI updates without waiting on the network. The
   * server INSERT runs with `.select(..)` so we can replace the temp row
   * with the real one in a single round-trip. Any error rolls back the
   * temp row and rethrows for the caller's toast handler.
   */
  const install = useCallback(async (assetId: string) => {
    if (!club || !user) {
      throw new Error('Club or user not loaded');
    }
    // Guard against duplicates — if the asset is already installed for this
    // club, just no-op silently. The DB has a unique(club_id, asset_id)
    // constraint anyway; this catches the case before the network call.
    // Use the ref so toast/long-lived callers see latest state.
    if (installedRef.current.some(ia => ia.asset_id === assetId)) return;

    const asset = allAssets.find(a => a.id === assetId);
    const tempId = `temp-${assetId}-${Date.now()}`;
    const nowIso = new Date().toISOString();
    if (asset) {
      const optimistic: InstalledAsset = {
        id: tempId,
        club_id: club.id,
        asset_id: assetId,
        installed_by: user.id,
        installed_at: nowIso,
        enabled: true,
        visible_to_members: true,
        configuration_json: {},
        sort_order: 0,
        created_at: nowIso,
        updated_at: nowIso,
        asset,
      };
      setInstalledAssets(prev => [...prev, optimistic]);
    }
    setPendingInstall(prev => addToSet(prev, assetId));

    try {
      const { data, error } = await withTimeout(supabase
        .from('club_installed_assets')
        .insert({
          club_id: club.id,
          asset_id: assetId,
          installed_by: user.id,
          enabled: true,
          visible_to_members: true,
        })
        .select('*, asset:platform_assets(*)')
        .single(), QUERY_TIMEOUT_MS, 'Save installation');
      if (error) throw error;
      installationsChanged(scope, upsert(data as InstalledAsset));
    } catch (err) {
      console.error('[useClubAssets] install failed:', err);
      // Rollback the optimistic insert.
      setInstalledAssets(prev => prev.filter(ia => ia.id !== tempId));
      throw err;
    } finally {
      setPendingInstall(prev => removeFromSet(prev, assetId));
    }
  }, [club, user, allAssets, scope]);

  /**
   * Optimistic uninstall. Captures the row first so we can restore it on
   * failure (or via an Undo toast). Rejects with the original row attached
   * to err.cause so callers can grab it for undo without re-querying.
   */
  const uninstall = useCallback(async (installedId: string) => {
    const target = installedRef.current.find(ia => ia.id === installedId);
    if (!target) throw new Error('This app has already been removed. Refresh the library.');
    setInstalledAssets(prev => prev.filter(ia => ia.id !== installedId));
    setPendingUninstall(prev => addToSet(prev, installedId));
    try {
      const { error, count } = await withTimeout(supabase
        .from('club_installed_assets')
        .delete({ count: 'exact' })
        .eq('id', installedId), QUERY_TIMEOUT_MS, 'Remove app');
      if (error) throw error;
      if (count === 0) throw new Error('This installation changed. Refresh the library.');
      installationsChanged(scope, rows => rows.filter(row => row.id !== installedId));
    } catch (err) {
      console.error('[useClubAssets] uninstall failed:', err);
      // Rollback — restore the row.
      setInstalledAssets(upsert(target));
      throw err;
    } finally {
      setPendingUninstall(prev => removeFromSet(prev, installedId));
    }
  }, [scope]);

  /**
   * Re-insert a previously-uninstalled asset, used by the Undo toast flow.
   * Idempotent if the asset is already back in place.
   */
  const restore = useCallback(async (asset: InstalledAsset) => {
    if (!club || !user || asset.club_id !== club.id) throw new Error('Club unavailable');
    if (installedRef.current.some(ia => ia.asset_id === asset.asset_id)) return;
    // Optimistic re-add.
    setInstalledAssets(prev => [...prev, asset]);
    try {
      const { data, error } = await withTimeout(supabase
        .from('club_installed_assets')
        .insert({
          club_id: club.id,
          asset_id: asset.asset_id,
          installed_by: user.id,
          enabled: asset.enabled,
          visible_to_members: asset.visible_to_members,
          configuration_json: asset.configuration_json as NonNullable<Json>,
          sort_order: asset.sort_order,
        })
        .select('*, asset:platform_assets(*)')
        .single(), QUERY_TIMEOUT_MS, 'Save installation');
      if (error) throw error;
      installationsChanged(scope, upsert(data as InstalledAsset));
    } catch (err) {
      console.error('[useClubAssets] restore failed:', err);
      setInstalledAssets(prev => prev.filter(ia => ia.id !== asset.id));
      throw err;
    }
  }, [club, user, scope]);

  // A zero-row write (stale installation or changed permissions) must never
  // produce an enabled receipt. Roll back only the field this edit touched.
  const toggle = useCallback(async (
    installedId: string, field: 'enabled' | 'visible_to_members', value: boolean,
  ) => {
    const target = installedRef.current.find(row => row.id === installedId);
    if (!target) throw new Error('This installation changed. Refresh the library.');
    const patch = (next: boolean): Edit => rows =>
      rows.map(row => row.id === installedId ? { ...row, [field]: next } : row);
    setInstalledAssets(patch(value));
    setPendingToggle(prev => addToSet(prev, installedId));
    try {
      const { error, count } = await withTimeout(supabase
        .from('club_installed_assets')
        .update(field === 'enabled' ? { enabled: value } : { visible_to_members: value }, { count: 'exact' })
        .eq('id', installedId), QUERY_TIMEOUT_MS, 'Update app');
      if (error) throw error;
      if (count === 0) throw new Error('This installation changed. Refresh the library.');
      installationsChanged(scope, patch(value));
    } catch (err) {
      setInstalledAssets(patch(target[field]));
      throw err;
    } finally {
      setPendingToggle(prev => removeFromSet(prev, installedId));
    }
  }, [scope]);

  const setEnabled = useCallback((id: string, value: boolean) => toggle(id, 'enabled', value), [toggle]);
  const setVisible = useCallback((id: string, value: boolean) => toggle(id, 'visible_to_members', value), [toggle]);

  return {
    installedAssets: clubAssets,
    allAssets: loadedScope === scope ? allAssets : [],
    loading: loading || loadedScope !== scope,
    catalogFailed: loadedScope === scope && catalogFailed,
    installedAssetsFailed: !!clubId && loadedScope === scope && failedClubId === clubId,
    pendingInstall, pendingUninstall, pendingToggle,
    isInstalled, isVisible, filterNavPaths,
    install, uninstall, restore, setEnabled, setVisible,
    refresh,
  };
}
