import { Link } from "react-router-dom";

export function CallSheetEntry({ failed = false }: { failed?: boolean }) {
  return (
    <main className="grid min-h-[100dvh] place-content-center gap-4 bg-[#101e18] px-6 text-center text-[#f4f1e8]">
      <div className="font-bold uppercase tracking-[0.18em] text-[#e5f4a6]">Call Sheet Football</div>
      {failed ? (
        <div role="alert" className="grid gap-3">
          <p>The clubhouse couldn’t open.</p>
          <button className="min-h-11 rounded border border-current" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      ) : (
        <p role="status">Opening the clubhouse…</p>
      )}
      <Link className="grid min-h-11 place-items-center underline underline-offset-4" to="/dh-games">
        Return to DH Games
      </Link>
    </main>
  );
}
