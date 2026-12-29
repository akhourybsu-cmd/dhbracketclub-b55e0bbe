// Warm only the title the member actually launched. These match the lazy route
// chunks in App. AssetGuard and lazyWithRetry still own access and recovery.
const entries: Record<string, () => Promise<unknown>> = {
  '/call-sheet': () => import('@/pages/CallSheetPage'),
  '/nexus': () => Promise.all([import('@/components/nexus/NexusLayout'), import('@/pages/NexusHomePage')]),
  '/rune-delve': () => Promise.all([import('@/components/runedelve/RuneDelveLayout'), import('@/pages/RunePuzzleHomePage')]),
  '/deep-claim': () => import('@/pages/DeepClaimPage'),
  '/vacancy-colony': () => import('@/pages/VacancyPage'),
  '/landfall': () => import('@/pages/LandfallPage'),
  '/showdown': () => import('@/pages/ShowdownPage'),
  '/vaultbound': () => import('@/pages/LockboxPage'),
  '/readshift': () => Promise.all([import('@/components/readshift/ReadshiftLayout'), import('@/pages/ReadshiftListPage')]),
  '/narrative': () => import('@/pages/NarrativeCampaignsPage'),
  '/journey': () => import('@/pages/journey/JourneyHomePage'),
  '/pinball': () => import('@/pages/TiltworksPage'),
};

export function warmGame(path: string) {
  void entries[path]?.().catch(() => undefined);
}
