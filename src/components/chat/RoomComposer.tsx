import {
  forwardRef,
  useEffect,
  useSyncExternalStore,
  type ComponentPropsWithoutRef,
} from "react";
import { MessageComposer, type MessageComposerHandle } from "./MessageComposer";
import type { ChatDraft } from "@/lib/chatDraft";

type Props = Omit<
  ComponentPropsWithoutRef<typeof MessageComposer>,
  "value" | "onChange" | "onSend"
> & {
  draft: ChatDraft;
  onSend: (text: string, attachments?: string[]) => Promise<boolean>;
};

export const RoomComposer = forwardRef<MessageComposerHandle, Props>(
  function RoomComposer({ draft, onSend, ...props }, ref) {
    const text = useSyncExternalStore(draft.subscribe, draft.getSnapshot);
    useEffect(() => {
      function whenHidden() {
        if (document.hidden) draft.flush();
      }
      document.addEventListener("visibilitychange", whenHidden);
      window.addEventListener("pagehide", draft.flush);
      return () => {
        document.removeEventListener("visibilitychange", whenHidden);
        window.removeEventListener("pagehide", draft.flush);
        draft.flush();
      };
    }, [draft]);
    return (
      <MessageComposer
        {...props}
        ref={ref}
        value={text}
        onChange={draft.set}
        onSend={(attachments) => onSend(text, attachments)}
      />
    );
  },
);
