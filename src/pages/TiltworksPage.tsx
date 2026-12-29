import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useClub } from "@/contexts/ClubContext";
import { CABINETS } from "@/lib/tiltworks/registry";
import { useClubRun } from "@/components/tiltworks/clubRun";
import { TiltworksGame } from "@/components/tiltworks/TiltworksGame";

// Access is checked by ProtectedPage for both the disc and a direct table URL.
const machines: Record<typeof CABINETS[number]["id"], typeof TiltworksGame> = {
  "switchyard-13": TiltworksGame,
};

export default function TiltworksPage() {
  const { user } = useAuth();
  const { club } = useClub();
  const { cabinetId } = useParams();
  const navigate = useNavigate();
  const exit = () => navigate("/dh-games", { replace: true });
  if (!user || !club) return null;
  const selected = cabinetId ? CABINETS.find(c => c.id === cabinetId)
    : CABINETS.length === 1 ? CABINETS[0] : undefined;
  if (!selected) {
    return <main className="tw-root tw-shelf">
      <h1>Tiltworks</h1>
      <p>{cabinetId ? "This cabinet is unavailable." : "Choose a cabinet"}</p>
      {CABINETS.map(c => <button className="tw-play" key={c.id} onClick={() => navigate("/pinball/" + c.id)}>{c.title}</button>)}
      <button onClick={exit}>Back to DH Games</button>
    </main>;
  }
  return <ClubCabinet key={user.id + ":" + club.id + ":" + selected.id}
    cabinet={selected.id} member={user.id} club={club.id} onExit={exit} />;
}

function ClubCabinet({ cabinet, member, club, onExit }: {
  cabinet: keyof typeof machines; member: string; club: string; onExit: () => void;
}) {
  const Machine = machines[cabinet];
  const ranking = useClubRun(club, member);
  return <Machine member={member} club={club} onExit={onExit} ranking={ranking} />;
}
