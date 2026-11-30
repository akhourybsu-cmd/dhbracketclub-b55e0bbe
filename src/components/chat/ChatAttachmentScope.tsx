import { useMemo, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useClub } from "@/contexts/ClubContext";
import { ChatAttachmentAccessContext } from "@/hooks/useChatAttachmentAccess";
import { createChatAttachmentAccess, publicAttachmentAccess } from "@/lib/chatAttachments";

export function ChatAttachmentScope({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { club, isClubAdmin } = useClub();
  const scope = user && club ? `${user.id}:${club.id}:${isClubAdmin}` : "";
  const access = useMemo(() => scope ? createChatAttachmentAccess() : publicAttachmentAccess, [scope]);
  return (
    <ChatAttachmentAccessContext.Provider key={scope} value={access}>
      {children}
    </ChatAttachmentAccessContext.Provider>
  );
}
