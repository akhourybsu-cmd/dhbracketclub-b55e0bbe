import { createContext, type MutableRefObject } from "react";
import type { useMesomonFullscreen } from "@/lib/mesomon/useMesomonFullscreen";

interface PocketDeviceState {
  closeDevice?: () => void;
  fullscreen: ReturnType<typeof useMesomonFullscreen>;
  /** A cartridge can return false to keep the device open while it confirms leaving a run. */
  beforePowerOff: MutableRefObject<(() => boolean | void) | null>;
}

export const PocketDeviceContext = createContext<PocketDeviceState | null>(null);
