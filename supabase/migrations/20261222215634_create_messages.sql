-- Message log of the bot: every text message of a user and every reply of the bot (docs/specs/05-message-log.md).
create table public.messages (
    id bigint generated always as identity primary key,
    -- Telegram chat (the dialog) and the message number inside it
    chat_id bigint not null,
    message_id bigint not null,
    -- Author, as in the APIs of language models: user or assistant (the bot)
    role text not null,
    -- Name of the user from Telegram; empty for the bot's replies
    first_name text,
    last_name text,
    username text,
    text text not null,
    -- When the message was sent, by the Telegram clock
    sent_at timestamptz not null,
    -- When the row was saved
    created_at timestamptz not null default now(),

    constraint messages_role_check check (role in ('user', 'assistant')),
    constraint messages_user_has_name_check check (role = 'assistant' or first_name is not null),
    -- Telegram numbers messages inside a chat: a redelivered message cannot be saved twice
    constraint messages_chat_id_message_id_key unique (chat_id, message_id)
);

-- Pages of one dialog and of all dialogs, newest first
create index messages_chat_id_sent_at_idx on public.messages (chat_id, sent_at desc, id desc);
create index messages_sent_at_idx on public.messages (sent_at desc, id desc);

-- Only the Edge functions (service_role) reach the log; the public API roles have no access
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated, service_role;
grant select, insert on public.messages to service_role;
