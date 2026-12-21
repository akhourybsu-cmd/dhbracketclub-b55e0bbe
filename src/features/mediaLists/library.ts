import { supabase } from "@/integrations/supabase/client";
import { memberData } from "@/lib/memberData";
import { categoryOf, toMedia, type Entry, type Library, type Media, type Person, type Rating } from "./model";

// This directory already filters club membership and private profiles. Read it
// only after the ratings RPC has confirmed access to this installation.
export async function directory(clubId: string) {
  return memberData(supabase.rpc("dh_presence_directory", { p_club_id: clubId }), "Club members");
}

export function clubLibrary(
  userId: string, entries: Entry[], roster: Awaited<ReturnType<typeof directory>> = [],
): Library {
  const members = new Map<string, Person>();
  for (const p of roster) {
    members.set(p.id, { id: p.id, name: p.display_name?.trim() || "Member", avatar: p.avatar_url, bio: "" });
  }
  const items = new Map<string, Media>();
  const ratings: Rating[] = [];
  const supported = new Set(Object.values(categoryOf));
  for (const row of entries) {
    if (!supported.has(row.category)) continue;
    // Entries include their own authorized profile. Reviews remain available
    // if the optional directory cannot be refreshed.
    if (!members.has(row.user_id)) {
      members.set(row.user_id, {
        id: row.user_id, name: row.display_name, avatar: row.avatar_url, bio: "",
      });
    }
    const m = toMedia(row);
    items.set(m.id, m);
    ratings.push({
      pick: m.id, person: row.user_id, score: row.score, review: row.review,
      updated: Date.parse(row.updated_at),
    });
  }
  const me = members.get(userId) ?? { id: userId, name: "You", avatar: null, bio: "" };
  return {
    me, people: [...members.values()].sort((a,b) => a.name.localeCompare(b.name)),
    ratings: ratings.sort((a,b) => b.updated - a.updated), media: [...items.values()],
  };
}
