import { Megaphone } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminMessage } from '@/components/admin/AdminPrimitives';

export default function AdminAnnouncementsPage() {
  return (
    <AdminLayout title="Announcements">
      <AdminMessage icon={Megaphone}>Platform-wide announcements aren’t available yet.</AdminMessage>
    </AdminLayout>
  );
}
