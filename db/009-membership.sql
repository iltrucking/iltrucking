-- A roster can include non-members who are not sales prospects.
alter table public.ita_companies
  drop constraint if exists ita_companies_member_status_check,
  add constraint ita_companies_member_status_check check (
    member_status in ('prospect','active','lapsed','inactive','non-member')
  );
-- statement
create table if not exists public.ita_company_activity (
  company_id uuid not null references public.ita_companies(id),
  revision integer not null,
  kind text not null check (kind in ('Note','Call','Email','Meeting')),
  note text not null default '',
  stage text not null,
  next_date date,
  occurred_at timestamptz not null default now(),
  actor text not null,
  primary key(company_id, revision)
);
-- statement
alter table public.ita_company_activity enable row level security;
-- statement
revoke all on public.ita_company_activity from public;
-- statement
-- Retain notes from the original single-note editor on the first upgrade.
insert into public.ita_company_activity(company_id,revision,kind,note,stage,next_date,occurred_at,actor)
select id,revision,'Note',follow_note,follow_up,follow_date,updated_at,updated_by
from public.ita_companies c
where follow_note<>'' and not exists (select 1 from public.ita_company_activity a where a.company_id=c.id)
on conflict do nothing;
