// Local only. No authentication provider or production data.
import React, { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { TiltworksGame } from "@/components/tiltworks/TiltworksGame";
import "@/index.css";

export function Fixture() {
  const [playing, setPlaying] = useState(true);
  if (!playing) return <button onClick={() => setPlaying(true)}>Re-enter</button>;
  return <TiltworksGame member="local" club="qa" onExit={() => setPlaying(false)} />;
}

createRoot(document.getElementById("root")!).render(<StrictMode><Fixture /></StrictMode>);
