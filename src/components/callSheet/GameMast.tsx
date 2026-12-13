import { useRef, useState } from "react";
import { ArrowLeft, BookOpen, ChevronRight, Eye, EyeOff, LogOut, Menu, Play } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { StadiumSoundButton } from "./StadiumSound";
import { FootballMark } from "./Sideline";

export function GameMast({
  clubName,
  hideScores,
  onToggleScores,
  onGuide,
  onReplay,
  guideAvailable,
}: {
  clubName: string;
  hideScores: boolean;
  onToggleScores: () => void;
  onGuide: () => void;
  onReplay: () => void;
  guideAvailable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const next = useRef<"guide" | "replay" | null>(null);
  return (
    <header className="csf-mast">
      <Link to="/dh-games" aria-label="Return to DH Games">
        <ArrowLeft size={17} />
        <span>DH Games</span>
      </Link>
      <span className="csf-wordmark">
        <span className="csf-mast-emblem" aria-hidden="true"><FootballMark /></span>
        <span>Call Sheet <b>Football</b></span>
      </span>
      <div className="csf-mast-controls">
        <StadiumSoundButton />
        <button
          aria-label={hideScores ? "Show results" : "Hide results"}
          aria-pressed={hideScores}
          onClick={onToggleScores}
        >
          {hideScores ? <EyeOff size={17} /> : <Eye size={17} />}
          <span>{hideScores ? "Scores hidden" : "Scores shown"}</span>
        </button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <button id="csf-game-menu" aria-label="Game menu">
              <Menu size={19} aria-hidden="true" />
              <span>Menu</span>
            </button>
          </DialogTrigger>
          <DialogContent
            className="csf-game-menu"
            onCloseAutoFocus={(event) => {
              const action = next.current;
              if (!action) return;
              event.preventDefault();
              next.current = null;
              if (action === "guide") onGuide();
              else onReplay();
            }}
          >
            <div className="csf-game-menu-heading">
              <FootballMark />
              <div>
                <DialogTitle>Game menu</DialogTitle>
                <DialogDescription>{clubName}</DialogDescription>
              </div>
            </div>
            <div className="csf-game-menu-list">
              <DialogClose asChild>
                <button
                  disabled={!guideAvailable}
                  onClick={() => {
                    next.current = "guide";
                  }}
                >
                  <BookOpen />
                  <span>First-season guide</span>
                  <ChevronRight />
                </button>
              </DialogClose>
              <DialogClose asChild>
                <button
                  onClick={() => {
                    next.current = "replay";
                  }}
                >
                  <Play />
                  <span>Replay opening</span>
                  <ChevronRight />
                </button>
              </DialogClose>
              <Link to="/dh-games">
                <LogOut />
                <span>Return to DH Games</span>
                <ChevronRight />
              </Link>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
}
