import { createContext, useContext } from "react";
import { publicAttachmentAccess } from "@/lib/chatAttachments";

export const ChatAttachmentAccessContext = createContext(publicAttachmentAccess);

export function useChatAttachmentAccess() {
  return useContext(ChatAttachmentAccessContext);
}
