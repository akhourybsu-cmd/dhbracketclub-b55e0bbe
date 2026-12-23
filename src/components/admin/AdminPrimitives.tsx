import { Link } from 'react-router-dom';
import { ChevronRight, Loader2, RefreshCw, Search, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { AdminTool } from './adminNavigation';

export function AdminSectionCard({ to, icon: Icon, label, description }: AdminTool) {
  return (
    <Link to={to} className="admin-tool group">
      <span className="admin-icon"><Icon size={20} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold leading-tight">{label}</span>
        <span className="mt-1 block text-[13px] leading-snug text-muted-foreground">{description}</span>
      </span>
      <ChevronRight size={17} aria-hidden className="shrink-0 text-muted-foreground group-hover:text-primary" />
    </Link>
  );
}

export function AdminSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block min-w-0 flex-1">
      <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" className="h-11 rounded-xl bg-card pl-10" value={value} aria-label={label}
        placeholder={label} onChange={event => onChange(event.target.value)} />
    </label>
  );
}

export function AdminRefresh({ onClick, loading, disabled }: { onClick: () => void; loading: boolean; disabled?: boolean }) {
  return (
    <Button type="button" variant="outline" onClick={onClick} disabled={disabled || loading} className="page-action bg-card">
      <RefreshCw aria-hidden className={loading ? 'motion-safe:animate-spin' : ''} />Refresh
    </Button>
  );
}

export function AdminMessage({ children, icon: Icon, loading, retry }: {
  children: React.ReactNode;
  icon?: LucideIcon;
  loading?: boolean;
  retry?: () => void;
}) {
  return (
    <div className="admin-panel flex flex-col items-center gap-3 p-5 text-center text-sm text-muted-foreground" role={retry ? 'alert' : 'status'}>
      {loading ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : Icon && <Icon className="text-primary" aria-hidden />}
      {children}
      {retry && <Button className="page-action" variant="outline" onClick={retry}>Try again</Button>}
    </div>
  );
}

/** Portaled confirmation keeps global changes separate from exploratory taps. */
export function AdminConfirm({ children, title, description, action, onConfirm }: {
  children: React.ReactElement;
  title: string;
  description: string;
  action: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto [overflow-wrap:anywhere]">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel>
          <AlertDialogAction className="min-h-11 bg-primary/15 text-primary hover:bg-primary/20" onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
