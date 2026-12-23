import { Inbox } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminMessage, AdminSectionCard } from '@/components/admin/AdminPrimitives';

export default function AdminNotesPage() {
  return (
    <AdminLayout title="Polish Notes">
      <div className="space-y-4">
        <AdminMessage>Shared admin notes aren’t available yet.</AdminMessage>
        <div className="admin-panel">
          <AdminSectionCard to="/admin/requests" icon={Inbox} label="App requests" description="Review member feedback about the app" />
        </div>
      </div>
    </AdminLayout>
  );
}
