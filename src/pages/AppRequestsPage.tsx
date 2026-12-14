import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useClub } from "@/contexts/ClubContext";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { ScreenHeader } from "@/components/mobile/ScreenHeader";
import { RequestForm } from "@/components/requests/RequestForm";
import { RequestList } from "@/components/requests/RequestList";
import "@/components/requests/appRequests.css";

export default function AppRequestsPage({ platform = false }: { platform?: boolean }) {
  const { user } = useAuth();
  const { club, isClubAdmin, isAppAdmin, isPlatformOwner } = useClub();
  const globalAdmin = isAppAdmin || isPlatformOwner;
  if (!user) return null;
  if (platform && globalAdmin) return (
    <AdminLayout title="App requests">
      <div className="app-requests">
        <RequestList key={user.id} scope="platform" clubId={null} userId={user.id} />
      </div>
    </AdminLayout>
  );
  if (!club) return (
    <div className="member-page">
      <h1 className="sr-only lg:hidden">App requests</h1>
      <ScreenHeader title="App requests" backTo="/dashboard" className="hidden lg:flex" />
      <p>Join an active club to send a request.</p>
      {globalAdmin && <Link to="/admin/requests" className="inline-flex min-h-11 items-center font-semibold">Review all clubs <ArrowUpRight size={18} /></Link>}
    </div>
  );
  return <MemberRequests key={user.id + ":" + club.id} clubId={club.id} userId={user.id}
    isAdmin={isClubAdmin} globalAdmin={globalAdmin} />;
}

function MemberRequests({ clubId, userId, isAdmin, globalAdmin }: {
  clubId: string; userId: string; isAdmin: boolean; globalAdmin: boolean;
}) {
  const [view, setView] = useState<"new" | "mine" | "club">("new");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const canReview = isAdmin || globalAdmin;
  const active = !canReview && view === "club" ? "mine" : view;
  return (
    <div className="member-page app-requests mx-auto max-w-2xl">
      <h1 className="sr-only lg:hidden">App requests</h1>
      <ScreenHeader title="App requests" backTo="/dashboard" className="hidden lg:flex" />
      <div role="group" aria-label="Request views" className="request-tabs">
        {(["new", "mine", "club"] as const).map(tab => tab === "club" && !canReview ? null : (
          <button key={tab} aria-pressed={active === tab} disabled={sending}
            onClick={() => { setView(tab); setSent(false); }}>
            {tab === "new" ? "New request" : tab === "mine" ? "My requests" : "Inbox"}
          </button>
        ))}
      </div>
      <RequestForm clubId={clubId} isAdmin={isAdmin} active={active === "new"}
        sending={sending} setSending={setSending} onSent={() => { setSent(true); setView("mine"); }} />
      {sent && active === "mine" && <p role="status" className="request-confirm">
        <CheckCircle2 size={18} aria-hidden />Request sent. You can track it here.
      </p>}
      {active === "club" && globalAdmin && <Link to="/admin/requests" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold">
        Review all clubs <ArrowUpRight size={16} aria-hidden />
      </Link>}
      {active !== "new" && <RequestList key={active} clubId={clubId} userId={userId} scope={active} />}
    </div>
  );
}
