import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { ClubAssetLibrary } from '@/components/clubAssets/ClubAssetLibrary';

export default function ClubAssetsPage() {
  const { club } = useClub();
  const { user } = useAuth();
  // A change of club or account must also discard any open confirmation.
  return <ClubAssetLibrary key={`${club?.id}:${user?.id}`} />;
}
