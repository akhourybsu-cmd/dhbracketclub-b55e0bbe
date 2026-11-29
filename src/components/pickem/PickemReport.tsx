import type { ReactNode } from 'react';
import { ChevronRight, RefreshCw, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import './pickemReports.css';

export function ReportHeader({ title, subtitle, icon: Icon, children }: {
  title: string; subtitle?: string; icon: LucideIcon; children?: ReactNode;
}) {
  return <header className="pk-report-header">
    <div className="pk-report-title"><Icon size={24} aria-hidden /><div>
      {subtitle && <p>{subtitle}</p>}<h1>{title}</h1>
    </div></div>
    {children}
  </header>;
}

export function ReportNotice({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return <div className="pk-report-notice" role={retry ? 'alert' : 'status'}><span>{children}</span>
    {retry && <button type="button" onClick={retry}><RefreshCw size={15} aria-hidden />Retry</button>}
  </div>;
}

export function ReportLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="pk-report-link">{children}<ChevronRight size={16} aria-hidden /></Link>;
}

export function ReportStats({ stats }: { stats: ReadonlyArray<[string, string | number]> }) {
  return <dl className="pk-report-stats">{stats.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
