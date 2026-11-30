-- Old clients omit club_id. Resolve it from the message, including in clubs
-- created after the original default club. The private-session guard still
-- runs after this trigger and sees the actual destination.
ALTER TABLE public.message_reactions ALTER COLUMN club_id DROP DEFAULT;
DROP TRIGGER IF EXISTS trg_set_club_id ON public.message_reactions;

CREATE FUNCTION public.chat_bind_reaction_club()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  parent_club uuid;
BEGIN
  SELECT m.club_id INTO parent_club
  FROM public.messages m
  JOIN public.channels ch ON ch.id = m.channel_id AND ch.club_id = m.club_id
  WHERE m.id = NEW.message_id;

  IF parent_club IS NULL OR (NEW.club_id IS NOT NULL AND NEW.club_id <> parent_club) THEN
    RAISE EXCEPTION 'Reaction target unavailable' USING ERRCODE = '42501';
  END IF;
  NEW.club_id := parent_club;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.chat_bind_reaction_club() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER chat_bind_reaction_club
  BEFORE INSERT OR UPDATE OF message_id, club_id ON public.message_reactions
  FOR EACH ROW EXECUTE FUNCTION public.chat_bind_reaction_club();

-- The predicate runs with the reader's privileges so additional restrictive
-- policies on messages or channels also restrict nested reaction queries.
CREATE FUNCTION public.chat_reaction_target_visible(p_message uuid, p_club uuid, p_open_only boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.messages m
    JOIN public.channels ch ON ch.id = m.channel_id AND ch.club_id = m.club_id
    WHERE m.id = p_message AND m.club_id = p_club
      AND (NOT p_open_only OR ch.archived_at IS NULL)
      AND (ch.channel_type <> 'admin_only' OR public.is_club_manager((SELECT auth.uid()), ch.club_id))
  )
$$;
REVOKE ALL ON FUNCTION public.chat_reaction_target_visible(uuid,uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_reaction_target_visible(uuid,uuid,boolean) TO authenticated;

-- The original ALL policy allowed any member to modify another member's row.
-- Keep existing private visibility policies, private write guards, service
-- grants, the unique member/message/emoji constraint and FK cascades.
DROP POLICY IF EXISTS "Reactions viewable by authenticated" ON public.message_reactions;
DROP POLICY IF EXISTS "Users can add reactions" ON public.message_reactions;
DROP POLICY IF EXISTS "Users can remove own reactions" ON public.message_reactions;
DROP POLICY IF EXISTS "MessageReactions: club read" ON public.message_reactions;
DROP POLICY IF EXISTS "MessageReactions: club write" ON public.message_reactions;
REVOKE ALL ON public.message_reactions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.message_reactions TO authenticated;

CREATE POLICY chat_reactions_read ON public.message_reactions
  FOR SELECT TO authenticated USING (
    (club_id = (SELECT public.current_user_club_id()) OR (SELECT public.is_platform_owner(auth.uid())))
    AND public.chat_reaction_target_visible(message_id, club_id, false)
  );
CREATE POLICY chat_reactions_add ON public.message_reactions
  FOR INSERT TO authenticated WITH CHECK (
    user_id = (SELECT auth.uid()) AND club_id = (SELECT public.current_user_club_id())
    AND public.chat_reaction_target_visible(message_id, club_id, true)
  );
CREATE POLICY chat_reactions_remove ON public.message_reactions
  FOR DELETE TO authenticated USING (
    user_id = (SELECT auth.uid()) AND club_id = (SELECT public.current_user_club_id())
    AND public.chat_reaction_target_visible(message_id, club_id, false)
  );
