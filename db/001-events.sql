create table if not exists public.ita_events (
  id uuid primary key default gen_random_uuid(),
  source_id text unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '',
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  start_time time,
  end_time time,
  venue text not null default '',
  city text not null default '',
  legacy_event_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  revision integer not null default 1,
  updated_by text,
  updated_at timestamptz not null default now(),
  check (start_time is null or end_time is null or start_date < end_date or start_time < end_time)
);
