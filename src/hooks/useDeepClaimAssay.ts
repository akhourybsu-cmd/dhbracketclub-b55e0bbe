import { useEffect, useState } from 'react';
import type { CompanyPlanScope } from '@/lib/deepClaim/companyPlan';
import {
  assayKey, EMPTY_ASSAY, LAMP_LENSES, lensUnlocked, readAssay, storeAssay, type AssayRecord,
} from '@/lib/deepClaim/prospecting';

export function useDeepClaimAssay(scope: CompanyPlanScope | null, rank: number) {
  const key = scope ? assayKey(scope) : '';
  const [state, setState] = useState(() => ({ key, value: key ? readAssay(key) : EMPTY_ASSAY, failed: false }));
  useEffect(() => {
    if (!key) return;
    const load = () => setState({ key, value: readAssay(key), failed: false });
    load();
    const sync = (event: StorageEvent) => { if (event.key === key) load(); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key]);
  const record = state.key === key ? state.value : EMPTY_ASSAY;
  const lamp = LAMP_LENSES.find(item => item.name === record.lamp && lensUnlocked(item, rank, record.solved)) ?? LAMP_LENSES[0];
  function save(value: AssayRecord) {
    const saved = storeAssay(key, value);
    setState({ key, value: saved ?? value, failed: !saved });
  }
  return { record, lamp, save, failed: state.failed };
}
