-- Bind private file reads to the published message. The uploader's folder also
-- contains unsent drafts, and their current membership can change after posting.
CREATE TABLE public.chat_attachment_references (
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  object_path text NOT NULL,
  PRIMARY KEY (object_path, message_id)
);
CREATE INDEX chat_attachment_references_message_idx ON public.chat_attachment_references(message_id);
ALTER TABLE public.chat_attachment_references ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chat_attachment_references FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.chat_attachment_references TO authenticated;

CREATE POLICY "Read references in visible messages" ON public.chat_attachment_references
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.messages m
      JOIN public.channels ch ON ch.id = m.channel_id AND ch.club_id = m.club_id
      WHERE m.id = chat_attachment_references.message_id
        -- Match Chat's channel directory. Club managers include club and app admins.
        AND (ch.channel_type <> 'admin_only' OR public.is_club_manager((SELECT auth.uid()), ch.club_id))
    )
  );

-- Match the original attachment writer and parser, including old image URLs and
-- file labels in #n= fragments. Only the uploader can publish one of their files.
CREATE FUNCTION public.chat_authored_attachment_paths(body text, author uuid)
RETURNS SETOF text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path = '' AS $$
  SELECT DISTINCT matched[1]
  FROM regexp_matches(body, 'lovable-private://chat-attachments-private/([^#[:space:]<]+)', 'g') AS matched
  WHERE split_part(matched[1], '/', 1) = author::text
    AND strpos(matched[1], '/') > 0
    -- A real Storage key fits within 1,024 bytes. A pasted URL can be any length.
    AND octet_length(matched[1]) <= 1024
$$;
REVOKE ALL ON FUNCTION public.chat_authored_attachment_paths(text, uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.chat_sync_attachment_references()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (OLD.club_id, OLD.channel_id, OLD.user_id) IS DISTINCT FROM (NEW.club_id, NEW.channel_id, NEW.user_id) THEN
      DELETE FROM public.chat_attachment_references WHERE message_id = NEW.id;
    ELSIF OLD.content IS NOT DISTINCT FROM NEW.content THEN
      RETURN NULL;
    ELSIF strpos(OLD.content, 'lovable-private://chat-attachments-private/') > 0 THEN
      -- Moderation may remove links or edit a caption while retaining a file.
      DELETE FROM public.chat_attachment_references
      WHERE message_id = NEW.id AND object_path NOT IN (
        SELECT public.chat_authored_attachment_paths(NEW.content, NEW.user_id)
      );
    END IF;
  END IF;
  IF strpos(NEW.content, 'lovable-private://chat-attachments-private/') = 0 THEN
    RETURN NULL;
  END IF;

  IF auth.role() = 'service_role' OR (
    auth.uid() = NEW.user_id AND (
      public.current_user_club_id() = NEW.club_id OR public.is_platform_owner(auth.uid())
    )
  ) THEN
    INSERT INTO public.chat_attachment_references (message_id, object_path)
    SELECT NEW.id, p.path FROM public.chat_authored_attachment_paths(NEW.content, NEW.user_id) p(path)
    WHERE EXISTS (SELECT 1 FROM public.channels ch WHERE ch.id = NEW.channel_id AND ch.club_id = NEW.club_id)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION public.chat_sync_attachment_references() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER chat_sync_attachment_references
AFTER INSERT OR UPDATE OF content, user_id, channel_id, club_id ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.chat_sync_attachment_references();

-- Seed existing posts using their recorded authors and clubs, including uploads
-- from members who have since left. Preview metadata alone grants no file access.
INSERT INTO public.chat_attachment_references (message_id, object_path)
SELECT m.id, p.path
FROM public.messages m
JOIN public.channels ch ON ch.id = m.channel_id AND ch.club_id = m.club_id
CROSS JOIN LATERAL public.chat_authored_attachment_paths(m.content, m.user_id) p(path)
WHERE strpos(m.content, 'lovable-private://chat-attachments-private/') > 0
ON CONFLICT DO NOTHING;

DROP POLICY IF EXISTS "Auth users read private chat attachments" ON storage.objects;
DROP POLICY IF EXISTS "chat-attachments-private owner read" ON storage.objects;
DROP POLICY IF EXISTS "chat-attachments-private club read" ON storage.objects;
CREATE POLICY "Read own or published chat attachments" ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'chat-attachments-private' AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR EXISTS (
        SELECT 1 FROM public.chat_attachment_references r WHERE r.object_path = storage.objects.name
      )
    )
  );
