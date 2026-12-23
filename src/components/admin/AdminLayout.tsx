import { useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Check, LayoutGrid, ShieldCheck } from 'lucide-react';
import { useClub } from '@/contexts/ClubContext';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { getAdminNavigation } from './adminNavigation';
import './adminPortal.css';

function SectionMenu({ close }: { close?: () => void }) {
  const { groups, clubGroup } = getAdminNavigation(useClub());
  return (
    <nav aria-label="Admin sections" className="admin-sections">
      <NavLink end to="/admin" onClick={close}><LayoutGrid aria-hidden />Overview</NavLink>
      {[...groups, ...(clubGroup ? [clubGroup] : [])].map(group => (
        <div key={group.tools[0].to}>
          <p className="admin-kicker">{group === clubGroup ? 'Club · ' : ''}{group.label}</p>
          {group.tools.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} end to={to} onClick={close}>
              {({ isActive }) => <>
                <Icon aria-hidden />{label}
                {isActive && <Check className="ml-auto" aria-hidden />}
                {group === clubGroup && <ArrowUpRight aria-hidden className="ml-auto text-muted-foreground" />}
              </>}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

function SectionSheet() {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button className="page-action bg-card" variant="outline"><LayoutGrid aria-hidden />All tools</Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="flex flex-col gap-1 overflow-hidden px-4"
        onOpenAutoFocus={event => {
          const current = list.current?.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
          if (current) {
            event.preventDefault();
            current.focus({ preventScroll: true });
            current.scrollIntoView?.({ block: 'nearest' });
          }
        }}>
        <SheetTitle className="mx-auto w-full max-w-xl pr-10 font-extrabold">Admin Portal</SheetTitle>
        <SheetDescription className="sr-only">Choose an admin section.</SheetDescription>
        <div ref={list} className="mx-auto min-h-0 w-full max-w-xl overflow-y-auto overscroll-contain p-1">
          <SectionMenu close={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function AdminLayout({ title, subtitle, children }: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const desktop = useMediaQuery('(min-width: 1200px)');
  const { groups } = getAdminNavigation(useClub());
  const section = groups.flatMap(group => group.tools).find(tool => tool.to === pathname.replace(/\/$/, ''));
  const Icon = section?.icon ?? ShieldCheck;
  return (
    <div className="member-page admin-portal">
      <div className="page-toolbar">
        <Link to="/admin" className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-bold text-muted-foreground hover:text-primary">
          <ArrowLeft size={17} aria-hidden />Admin Portal
        </Link>
        {!desktop && <SectionSheet />}
      </div>
      <div className="grid items-start gap-6 min-[1200px]:grid-cols-[13.5rem_minmax(0,1fr)]">
        {desktop && <aside className="admin-panel p-2"><SectionMenu /></aside>}
        <div className="min-w-0">
          <header className="page-header">
            <span className="page-header-icon"><Icon aria-hidden size={22} /></span>
            <div>
              <h1 className="page-header-title">{title}</h1>
              {(subtitle || section) && <p className="mt-1 text-sm leading-snug text-muted-foreground">{subtitle || section?.description}</p>}
            </div>
          </header>
          {children}
        </div>
      </div>
    </div>
  );
}
