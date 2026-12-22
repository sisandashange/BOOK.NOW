-- Add covering indexes for the remaining support-chat foreign keys.
-- These keep deletes/updates efficient as the support history grows.

CREATE INDEX IF NOT EXISTS support_message_user_deletions_conversation_id_idx
  ON public.support_message_user_deletions (conversation_id);

CREATE INDEX IF NOT EXISTS support_messages_deleted_for_everyone_by_idx
  ON public.support_messages (deleted_for_everyone_by);

CREATE INDEX IF NOT EXISTS support_messages_sender_id_idx
  ON public.support_messages (sender_id);
