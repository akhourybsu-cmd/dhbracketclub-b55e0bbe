import { useEffect, useState } from 'react';
import { HYDRATE_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { memberErrorMessage } from '@/lib/memberData';

// Each section reads on demand. Keep private data local to its mounted tab
// and ignore replies that arrive after a retry, tab switch or club change.
export function useClubSection<T, Key extends string | number>(key: Key, read: (key: Key) => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setData(undefined);
    setError(undefined);
    withTimeout(read(key), HYDRATE_TIMEOUT_MS, 'Load club settings').then(
      value => { if (current) setData(value); },
      reason => { if (current) setError(memberErrorMessage(reason)); },
    );
    return () => { current = false; };
  }, [key, read, attempt]);

  return { data, setData, error, retry: () => setAttempt(value => value + 1) };
}
