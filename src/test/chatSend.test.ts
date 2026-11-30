import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatSendIntents, sendChatMessage } from "@/lib/chatSend";
import { qa } from "../../scripts/fixtures/chat-backend";

vi.mock("@/integrations/supabase/client", async () => await import("../../scripts/fixtures/chat-backend"));

const payload = { club_id: "club", user_id: "member", channel_id: "general", content: "Same text", reply_to_id: null };
afterEach(() => sessionStorage.clear());

describe("retryable chat sends", () => {
  it("recovers a committed send by primary key after the sending page reloads", async () => {
    const intent = new ChatSendIntents().begin(payload);
    const initial = await sendChatMessage(intent);
    expect(initial.inserted).toBe(true);
    // The original page never receives its acknowledgment.
    const pending = new ChatSendIntents();
    const retry = pending.begin(payload);
    expect(retry).toEqual(intent);
    const recovered = await sendChatMessage(retry);
    expect(recovered.inserted).toBe(false);
    expect(recovered.message.id).toBe(intent.id);
    expect(qa.tables.messages.filter(row => row.id === intent.id)).toHaveLength(1);
    pending.complete(retry);
    expect(pending.begin(payload).id).not.toBe(intent.id);
  });

  it("isolates retry identities by member, club, channel, text and reply", () => {
    const pending = new ChatSendIntents();
    const original = pending.begin(payload);
    for (const update of [
      { user_id: "other" }, { club_id: "other" }, { channel_id: "sports" },
      { content: "Changed" }, { reply_to_id: "another-message" },
    ]) expect(pending.begin({ ...payload, ...update }).id).not.toBe(original.id);
  });

  it("rejects a conflict with different saved contents", async () => {
    const intent = new ChatSendIntents().begin(payload);
    await sendChatMessage(intent);
    await expect(sendChatMessage({ ...intent, content: "Differing text" })).rejects.toMatchObject({ code: "23505" });
  });
});
