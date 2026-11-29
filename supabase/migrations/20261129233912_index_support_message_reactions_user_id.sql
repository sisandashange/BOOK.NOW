-- Index the auth.users foreign key for efficient user deletion and cleanup.
create index support_message_reactions_user_id_idx on public.support_message_reactions (user_id);
