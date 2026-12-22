// DH Club — Onboarding hooks
//
// Three hooks that read & write the onboarding store. All three are
// permission-aware (admin/member) and asset-aware (installed/enabled
// status from useClubAssets), so callers never have to filter manually.
//
//   useClubOnboarding(apps) → first-time club tour state
//   useNewFeatures(apps)    → list of unseen, promptable installed features
//   useFeatureOnboarding(k) → state for a single feature (used by admin preview)

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import {
  type FeatureOnboarding,
  isPromptable,
  resolveOnboarding,
  visibleClubTours,
} from '@/lib/onboarding/registry';
import {
  type ClubOnboardingRecord,
  type OnboardingStatus,
  hasCompletedIntro,
  markFeaturesSeenInBatch,
  readRecord,
  resetOnboarding,
  shouldPromptFeature,
  updateFeatureStatus,
  updateIntroStatus,
} from '@/lib/onboarding/storage';

/**
 * Internal — subscribes to storage record for a (user, club). Re-reads on
 * a tick whenever a sibling mutator runs. We don't subscribe via the
 * Storage event because the same-tab updates we want to react to don't
 * fire it; instead we expose a `bump()` helper that triggers re-read.
 */
function useRecord() {
  const { user } = useAuth();
  const { club } = useClub();
  const [version, setVersion] = useState(0);
  const record = useMemo<ClubOnboardingRecord>(
    () => readRecord(user?.id, club?.id),
    // version bump forces re-read after a mutation
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id, club?.id, version],
  );
  const bump = useCallback(() => setVersion(v => v + 1), []);
  return { record, bump, userId: user?.id, clubId: club?.id };
}

/* ─── useClubOnboarding ─────────────────────────────────────────── */

export interface UseClubOnboardingReturn {
  /** Whether the first-time tour should be shown right now. */
  needsFirstTime: boolean;
  /** Mark the first-time tour completed (user finished it). */
  complete: () => void;
  /** Mark the first-time tour dismissed (user skipped or closed). */
  dismiss: () => void;
  /** Force re-show — used by admin "replay onboarding" surfaces. */
  reset: () => void;
}

// Home already owns a club-scoped snapshot. Fetching two more copies here
// could leave a disabled app in the tour after the dashboard refreshed.
type HomeCatalog = Pick<ReturnType<typeof useClubAssets>, 'installedAssets' | 'loading'>;

export function useClubOnboarding({ installedAssets, loading: assetsLoading }: HomeCatalog): UseClubOnboardingReturn {
  const { record, bump, userId, clubId } = useRecord();
  const { isClubAdmin } = useClub();
  const tours = useMemo(
    () => visibleClubTours(installedAssets, isClubAdmin).map(({ onboarding }) => onboarding),
    [installedAssets, isClubAdmin],
  );

  const finish = useCallback((status: 'completed' | 'dismissed') => {
    if (!userId || !clubId || assetsLoading) return;
    const seen = status === 'completed' ? tours.filter(isPromptable) : tours;
    markFeaturesSeenInBatch(userId, clubId, seen.map(({ featureKey, version }) => ({ featureKey, version })));
    updateIntroStatus(userId, clubId, status);
    bump();
  }, [userId, clubId, assetsLoading, tours, bump]);

  // Existing-user grace: if the user has no record yet AND the club already
  // has assets installed AND they're not a brand-new admin, default the
  // intro to "completed" silently so we don't barrage existing users with a
  // tour for a club they already know.
  useEffect(() => {
    if (record.introStatus === 'not_started' && tours.length >= 3 && !isClubAdmin) {
      finish('completed');
    }
  }, [record.introStatus, tours.length, isClubAdmin, finish]);

  const needsFirstTime = !assetsLoading && !hasCompletedIntro(record);

  const complete = useCallback(() => finish('completed'), [finish]);
  const dismiss = useCallback(() => finish('dismissed'), [finish]);

  const reset = useCallback(() => {
    if (!userId || !clubId) return;
    resetOnboarding(userId, clubId);
    bump();
  }, [userId, clubId, bump]);

  return { needsFirstTime, complete, dismiss, reset };
}

/* ─── useNewFeatures ────────────────────────────────────────────── */

export interface UseNewFeaturesReturn {
  /** Installed assets the user hasn't seen onboarding for. Sorted by importance. */
  newFeatures: FeatureOnboarding[];
  /** Mark a single feature as seen / completed / dismissed / remind-later. */
  setStatus: (featureKey: string, version: number, status: OnboardingStatus) => void;
  /** Convenience — mark every current new feature as seen at once. */
  dismissAll: () => void;
}

const IMPORTANCE_RANK: Record<string, number> = {
  critical: 0,
  important: 1,
  standard: 2,
  minor: 3,
};

export function useNewFeatures({ installedAssets, loading: assetsLoading }: HomeCatalog): UseNewFeaturesReturn {
  const { record, bump, userId, clubId } = useRecord();
  const { isClubAdmin } = useClub();

  const newFeatures = useMemo<FeatureOnboarding[]>(() => {
    if (assetsLoading) return [];
    if (!hasCompletedIntro(record)) return []; // suppressed until intro is resolved
    return visibleClubTours(installedAssets, isClubAdmin)
      .map(({ onboarding }) => onboarding)
      .filter(isPromptable)
      .filter(o => shouldPromptFeature(record, o.featureKey, o.version))
      .sort((a, b) => (IMPORTANCE_RANK[a.importance] ?? 9) - (IMPORTANCE_RANK[b.importance] ?? 9));
  }, [installedAssets, assetsLoading, record, isClubAdmin]);

  const setStatus = useCallback(
    (featureKey: string, version: number, status: OnboardingStatus) => {
      updateFeatureStatus(userId, clubId, featureKey, version, status);
      bump();
    },
    [userId, clubId, bump],
  );

  const dismissAll = useCallback(() => {
    if (!userId || !clubId) return;
    markFeaturesSeenInBatch(
      userId, clubId,
      newFeatures.map(o => ({ featureKey: o.featureKey, version: o.version })),
    );
    bump();
  }, [userId, clubId, newFeatures, bump]);

  return { newFeatures, setStatus, dismissAll };
}

/* ─── useFeatureOnboarding ──────────────────────────────────────── */

export interface UseFeatureOnboardingReturn {
  onboarding: FeatureOnboarding | undefined;
  status: OnboardingStatus;
  markSeen: () => void;
  markCompleted: () => void;
  markDismissed: () => void;
  markRemindLater: () => void;
}

/**
 * State for a single feature's onboarding. Used by the admin preview
 * surface in the Asset Library and by deep-linked tutorial routes.
 */
export function useFeatureOnboarding(featureKey: string | undefined): UseFeatureOnboardingReturn {
  const { record, bump, userId, clubId } = useRecord();
  const { allAssets } = useClubAssets();

  const onboarding = useMemo<FeatureOnboarding | undefined>(() => {
    if (!featureKey) return undefined;
    const asset = allAssets.find(a => a.slug === featureKey);
    if (asset) return resolveOnboarding(asset);
    return undefined;
  }, [featureKey, allAssets]);

  const status = onboarding ? (record.features[onboarding.featureKey]?.status ?? 'not_started') : 'not_started';

  const setStatus = useCallback(
    (next: OnboardingStatus) => {
      if (!onboarding) return;
      updateFeatureStatus(userId, clubId, onboarding.featureKey, onboarding.version, next);
      bump();
    },
    [onboarding, userId, clubId, bump],
  );

  return {
    onboarding,
    status,
    markSeen: () => setStatus('seen'),
    markCompleted: () => setStatus('completed'),
    markDismissed: () => setStatus('dismissed'),
    markRemindLater: () => setStatus('remind_later'),
  };
}
