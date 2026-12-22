-- One row per dialog: its last message (from anyone) and the name from the last message of the user.
-- supabase-js cannot build DISTINCT ON itself, so it reads this view like a table (docs/specs/06-admin-chat-history.md, FR-1).
create view public.dialogs with (security_invoker = true) as
select distinct on (last_message.chat_id)
    last_message.chat_id,
    last_message.id as last_message_id,
    last_message.role as last_role,
    last_message.text as last_text,
    last_message.sent_at as last_sent_at,
    author.first_name,
    author.last_name,
    author.username
from public.messages as last_message
left join lateral (
    select m.first_name, m.last_name, m.username
    from public.messages as m
    where m.chat_id = last_message.chat_id and m.role = 'user'
    order by m.sent_at desc, m.id desc
    limit 1
) as author on true
order by last_message.chat_id, last_message.sent_at desc, last_message.id desc;

revoke all on public.dialogs from anon, authenticated, service_role;
grant select on public.dialogs to service_role;
