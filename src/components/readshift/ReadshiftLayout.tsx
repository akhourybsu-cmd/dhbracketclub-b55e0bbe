import { ReactNode } from 'react';
import { Link, useMatch } from 'react-router-dom';
import { ArrowLeft, VenetianMask } from 'lucide-react';

export function ReadshiftLayout({ children }: { children: ReactNode }) {
  const atTitle = useMatch('/readshift');
  return (
    <div className="rs-mode rs-shell relative min-h-[100dvh] overflow-x-clip">
      <span aria-hidden className="rs-mote" style={{ top: '18%', left: '12%' }} />
      <span aria-hidden className="rs-mote rs-mote-2" style={{ top: '30%', right: '14%' }} />
      <span aria-hidden className="rs-mote rs-mote-3" style={{ top: '62%', left: '22%' }} />
      <main className="relative z-10 max-w-[560px] mx-auto px-3.5"
        style={{
          paddingTop: 'calc(1rem + env(safe-area-inset-top, 0px))',
          paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
          paddingInline: 'max(.875rem, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px))',
        }}
      >
        {atTitle && (
          <header className="mb-4 flex items-center justify-between gap-2">
            <Link to="/dh-games" className="rs-back" aria-label="Exit to DH Games" title="Exit to DH Games">
              <ArrowLeft size={19} />
            </Link>
            <div className="rs-wordmark text-base sm:text-lg">READSHIFT</div>
            <span className="rs-page-icon" aria-hidden><VenetianMask size={21} /></span>
          </header>
        )}
        {children}
      </main>
    </div>
  );
}
