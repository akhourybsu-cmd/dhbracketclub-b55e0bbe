export function isRunePuzzleRoute(pathname: string): boolean {
  const path = pathname.toLowerCase().replace(/\/+$/, '');
  return (
    path === "/rune-delve" ||
    path === "/rune-delve/journey" ||
    path === "/rune-delve/guide" ||
    path.startsWith("/rune-delve/chamber/")
  );
}
