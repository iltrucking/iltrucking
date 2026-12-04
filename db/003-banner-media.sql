create table if not exists public.ita_banner_media (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  payload bytea not null check (octet_length(payload) between 1 and 1500000),
  created_at timestamptz not null default now(),
  created_by text not null
);
-- statement
alter table public.ita_banner_media enable row level security;
-- statement
revoke all on table public.ita_banner_media from public;
