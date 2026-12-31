export function stored(key: string) {
  try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; }
}
export function remember(key: string, n: number) {
  try { localStorage.setItem(key,String(n)); } catch { /* Reading also works without storage. */ }
}
export function bookmark(key: string, total: number) {
  const n = stored(key);
  return Number.isInteger(n) && n > 0 && n <= total ? n : 0;
}
