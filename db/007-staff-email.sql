-- Shared across app instances. No addresses, tokens or codes are stored here.
create table if not exists public.ita_staff_email_cooldowns (
  mailbox text primary key,
  sent_at timestamptz not null
);
-- statement
alter table public.ita_staff_email_cooldowns enable row level security;
-- statement
revoke all on public.ita_staff_email_cooldowns from public;
