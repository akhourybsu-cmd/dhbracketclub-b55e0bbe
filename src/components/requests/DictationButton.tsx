import { useEffect, useId, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

// The browser owns audio capture and transcription. The form receives only text.
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => Recognition;
type Props = {
  onTranscript: (text: string) => void;
  onListeningChange: (listening: boolean) => void;
  disabled?: boolean;
  compact?: boolean;
};

const privacy = "Your browser may process speech online. DH Club receives only text.";
const silence = "No speech detected. Try again or keep typing.";

function failure(code: string) {
  switch (code) {
    case "NotAllowedError":
    case "SecurityError":
    case "not-allowed":
    case "service-not-allowed":
      return "Allow microphone access and dictation in your browser settings, or keep typing.";
    case "audio-capture":
      return "Check your microphone or use your keyboard to dictate.";
    case "no-speech":
      return silence;
    case "network":
      return "Dictation lost its connection. Try again or keep typing.";
    default:
      return "Dictation is unavailable. Type or use your keyboard’s mic.";
  }
}

export function DictationButton({ onTranscript, onListeningChange, disabled, compact }: Props) {
  const browser = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  const Recognizer = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const [phase, setPhase] = useState<"idle" | "listening" | "finishing">("idle");
  const [error, setError] = useState("");
  const description = useId();
  const active = useRef<{ stop(): void; cancel(): void } | null>(null);
  const callbacks = useRef({ onTranscript, onListeningChange });
  callbacks.current = { onTranscript, onListeningChange };

  useEffect(() => {
    const onHide = () => { if (document.hidden) active.current?.cancel(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      active.current?.cancel();
    };
  }, []);

  useEffect(() => {
    if (disabled) active.current?.cancel();
  }, [disabled]);

  if (!Recognizer) {
    if (compact) return <small className="dictation-fallback">Dictate with your keyboard mic</small>;
    return <span className="text-right text-xs text-muted-foreground">Use your keyboard’s mic to dictate.</span>;
  }

  function start() {
    if (disabled || active.current) return;
    let mic: Recognition;
    try {
      mic = new Recognizer();
    } catch {
      setError(failure("unsupported"));
      return;
    }

    let finished = false;
    let lastFinal = -1;
    let timer: number | undefined;
    const finish = (message = "", cancel = false) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      active.current = null;
      mic.onresult = mic.onerror = mic.onend = null;
      if (cancel) {
        try { mic.abort(); } catch { /* The browser already closed the mic. */ }
      }
      setPhase("idle");
      setError(message);
      callbacks.current.onListeningChange(false);
    };

    mic.lang = navigator.language;
    mic.continuous = true;
    mic.interimResults = false;
    mic.onresult = ({ resultIndex, results }) => {
      if (finished) return;
      // The results list is cumulative. A final slot can be reported more than once.
      for (let i = Math.max(resultIndex, lastFinal + 1); i < results.length; i++) {
        const text = results[i][0]?.transcript.trim();
        if (!results[i].isFinal || !text) continue;
        lastFinal = i;
        callbacks.current.onTranscript(text);
      }
    };
    mic.onerror = event => finish(failure(event.error));
    mic.onend = () => finish(lastFinal < 0 ? silence : "");
    active.current = {
      cancel: () => finish("", true),
      stop: () => {
        // stop() can deliver the last phrase asynchronously before onend.
        setPhase("finishing");
        timer = window.setTimeout(() => finish("Check the last phrase before sending.", true), 5000);
        try { mic.stop(); } catch { finish(failure("stop"), true); }
      },
    };
    setError("");
    setPhase("listening");
    callbacks.current.onListeningChange(true);
    try { mic.start(); } catch (cause) {
      finish(failure(cause instanceof Error ? cause.name : "start"), true);
    }
  }

  const idle = phase === "idle";
  const label = idle ? "Dictate" : phase === "listening" ? "Stop dictation" : "Finishing…";
  if (compact) return <>
    <button type="button" className="dictation-toggle" title={label} aria-label={label}
      disabled={disabled || phase === "finishing"} aria-pressed={!idle} aria-describedby={description}
      onClick={idle ? start : () => active.current?.stop()}>
      {idle ? <Mic aria-hidden/> : <Square aria-hidden fill="currentColor"/>}
    </button>
    <span id={description} className="sr-only">{privacy}</span>
    {!idle && <span role="status">{phase === "listening" ? "Listening… Tap stop when you’re done." : "Finishing dictation…"}</span>}
    {error && <span role="alert">{error}</span>}
  </>;
  return (
    <div className="flex min-w-0 max-w-full flex-col items-end gap-1 text-right">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 rounded-full text-foreground aria-pressed:border-destructive/50 aria-pressed:bg-destructive/10"
        disabled={disabled || phase === "finishing"}
        aria-pressed={!idle}
        aria-describedby={description}
        title={privacy}
        onClick={idle ? start : () => active.current?.stop()}
      >
        {idle ? <Mic aria-hidden /> : <Square aria-hidden className="fill-destructive text-destructive" />}
        {label}
      </Button>
      <span id={description} className={idle ? "sr-only" : "max-w-52 text-xs text-muted-foreground"}>{privacy}</span>
      {error && <span role="alert" className="max-w-56 text-xs text-foreground">{error}</span>}
    </div>
  );
}
