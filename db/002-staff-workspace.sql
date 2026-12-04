alter table public.ita_events add column if not exists seat_limit integer check (seat_limit > 0);
-- statement
create table if not exists public.ita_companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  member_number text unique,
  member_type text not null default '',
  member_status text not null default 'prospect' check (member_status in ('prospect','active','lapsed','inactive')),
  renewal_date date,
  email text not null default '',
  phone text not null default '',
  website text not null default '',
  street text not null default '',
  city text not null default '',
  region text not null default '',
  postal_code text not null default '',
  notes text not null default '',
  revision integer not null default 1,
  updated_by text not null,
  updated_at timestamptz not null default now()
);
-- statement
create table if not exists public.ita_contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ita_companies(id),
  first_name text not null,
  last_name text not null,
  job_title text not null default '',
  email text not null default '',
  phone text not null default '',
  is_primary boolean not null default false,
  active boolean not null default true,
  revision integer not null default 1,
  updated_by text not null,
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);
-- statement
create index if not exists ita_contacts_company_idx on public.ita_contacts (company_id, active, last_name);
-- statement
create unique index if not exists ita_contacts_primary_idx on public.ita_contacts (company_id) where is_primary and active;
-- statement
create table if not exists public.ita_event_offers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.ita_events(id),
  name text not null,
  kind text not null check (kind in ('attendee','table or team','sponsorship','exhibitor')),
  seats_per_unit integer not null check (seats_per_unit between 0 and 100),
  unit_limit integer check (unit_limit > 0),
  price_cents integer check (price_cents >= 0),
  active boolean not null default true,
  revision integer not null default 1,
  updated_by text not null,
  unique (event_id, id)
);
-- statement
create unique index if not exists ita_event_offers_name_idx on public.ita_event_offers (event_id, lower(name));
-- statement
create table if not exists public.ita_registrations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  event_id uuid not null references public.ita_events(id),
  offer_id uuid not null,
  company_id uuid references public.ita_companies(id),
  contact_id uuid,
  purchaser_name text not null,
  purchaser_email text not null default '',
  units integer not null check (units between 1 and 100),
  seats_per_unit integer not null check (seats_per_unit between 0 and 100),
  unit_price_cents integer check (unit_price_cents >= 0),
  status text not null check (status in ('confirmed','waitlisted','cancelled')),
  notes text not null default '',
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_by text not null,
  updated_at timestamptz not null default now(),
  foreign key (event_id, offer_id) references public.ita_event_offers(event_id, id),
  foreign key (company_id, contact_id) references public.ita_contacts(company_id, id),
  check (contact_id is null or company_id is not null)
);
-- statement
create index if not exists ita_registration_roster_idx on public.ita_registrations (event_id, status, offer_id);
-- statement
create index if not exists ita_registration_company_idx on public.ita_registrations (company_id, event_id);
-- statement
create table if not exists public.ita_attendees (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  registration_id uuid not null references public.ita_registrations(id),
  name text not null,
  email text not null default '',
  checked_in_at timestamptz,
  revision integer not null default 1,
  updated_by text not null
);
-- statement
create index if not exists ita_attendees_roster_idx on public.ita_attendees (registration_id);
-- statement
create or replace function public.ita_save_registration(
  event_key uuid, registration_key uuid, expected_revision integer, submission_key uuid, input jsonb, actor text
) returns uuid language plpgsql as $$
declare
  event_row public.ita_events;
  existing public.ita_registrations;
  offer public.ita_event_offers;
  selected_offer uuid := (input->>'offer_id')::uuid;
  unit_count integer := (input->>'units')::integer;
  next_status text := input->>'status';
  seats integer;
  rate integer;
  taken integer;
  result_id uuid;
begin
  select * into event_row from public.ita_events where id=event_key for update;
  if not found then raise exception using errcode='P0002', message='Event not found'; end if;

  if registration_key is not null then
    select * into existing from public.ita_registrations where id=registration_key and event_id=event_key for update;
    if not found or existing.revision<>expected_revision then
      raise exception using errcode='P0004', message='Registration has changed';
    end if;
  else
    select id into result_id from public.ita_registrations where request_id=submission_key and event_id=event_key;
    if found then return result_id; end if;
  end if;

  select * into offer from public.ita_event_offers where id=selected_offer and event_id=event_key for update;
  if not found or (not offer.active and (
    existing.id is null or existing.offer_id<>selected_offer or unit_count>existing.units or
    (next_status='confirmed' and existing.status<>'confirmed')
  )) then raise exception using errcode='P0002', message='Registration type is unavailable'; end if;

  if existing.offer_id=selected_offer then
    seats := existing.seats_per_unit;
    rate := existing.unit_price_cents;
  else
    seats := offer.seats_per_unit;
    rate := offer.price_cents;
  end if;

  if existing.id is not null and (
    select count(*) from public.ita_attendees where registration_id=existing.id
  ) > seats*unit_count then
    raise exception using errcode='P0003', message='Registration already has more named attendees than seats';
  end if;

  if next_status='confirmed' then
    if offer.unit_limit is not null then
      select coalesce(sum(units),0) into taken from public.ita_registrations
      where offer_id=selected_offer and status='confirmed' and id is distinct from registration_key;
      if taken+unit_count>offer.unit_limit then raise exception using errcode='P0001', message='Registration type is full'; end if;
    end if;
    if event_row.seat_limit is not null then
      select coalesce(sum(units*seats_per_unit),0) into taken from public.ita_registrations
      where event_id=event_key and status='confirmed' and id is distinct from registration_key;
      if taken+unit_count*seats>event_row.seat_limit then
        raise exception using errcode='P0001', message='Event has reached its seat limit';
      end if;
    end if;
  end if;

  if registration_key is null then
    insert into public.ita_registrations
      (request_id,event_id,offer_id,company_id,contact_id,purchaser_name,purchaser_email,units,seats_per_unit,unit_price_cents,status,notes,updated_by)
    values
      (submission_key,event_key,selected_offer,(input->>'company_id')::uuid,(input->>'contact_id')::uuid,
       input->>'purchaser_name',input->>'purchaser_email',unit_count,seats,rate,next_status,input->>'notes',actor)
    returning id into result_id;
    return result_id;
  end if;

  update public.ita_registrations set
    offer_id=selected_offer, company_id=(input->>'company_id')::uuid, contact_id=(input->>'contact_id')::uuid,
    purchaser_name=input->>'purchaser_name', purchaser_email=input->>'purchaser_email', units=unit_count,
    seats_per_unit=seats, unit_price_cents=rate, status=next_status, notes=input->>'notes',
    updated_by=actor, updated_at=now(), revision=revision+1
  where id=registration_key returning id into result_id;
  return result_id;
end;
$$;
-- statement
create or replace function public.ita_save_attendee(
  event_key uuid, registration_key uuid, attendee_key uuid, expected_revision integer, submission_key uuid,
  attendee_name text, attendee_email text, checked_in boolean, actor text
) returns uuid language plpgsql as $$
declare
  registration public.ita_registrations;
  result_id uuid;
begin
  select * into registration from public.ita_registrations where id=registration_key and event_id=event_key for update;
  if not found or registration.status='cancelled' or (checked_in and registration.status<>'confirmed') then
    raise exception using errcode='P0002', message='Registration is unavailable for this attendee action';
  end if;

  if attendee_key is null then
    select id into result_id from public.ita_attendees where request_id=submission_key and registration_id=registration_key;
    if found then return result_id; end if;
    if (select count(*) from public.ita_attendees where registration_id=registration_key)>=registration.units*registration.seats_per_unit then
      raise exception using errcode='P0003', message='All seats already have named attendees';
    end if;
    insert into public.ita_attendees (request_id,registration_id,name,email,checked_in_at,updated_by)
    values (submission_key,registration_key,attendee_name,attendee_email,case when checked_in then now() end,actor)
    returning id into result_id;
  else
    update public.ita_attendees set name=attendee_name,email=attendee_email,
      checked_in_at=case when checked_in then coalesce(checked_in_at,now()) end,updated_by=actor,revision=revision+1
    where id=attendee_key and registration_id=registration_key and revision=expected_revision
    returning id into result_id;
    if not found then raise exception using errcode='P0004', message='Attendee has changed'; end if;
  end if;
  return result_id;
end;
$$;
-- statement
create table if not exists public.ita_content_pages (
  path text primary key,
  draft jsonb not null default '{}'::jsonb,
  published jsonb not null default '{}'::jsonb,
  revision integer not null default 0,
  last_published_at timestamptz,
  updated_at timestamptz,
  updated_by text
);
-- statement
create table if not exists public.ita_content_history (
  path text not null references public.ita_content_pages(path),
  revision integer not null,
  content jsonb not null,
  published_at timestamptz not null default now(),
  published_by text not null,
  primary key(path, revision)
);
-- statement
do $$
declare
  name text;
begin
  foreach name in array array[
    'ita_companies','ita_contacts','ita_event_offers','ita_registrations','ita_attendees','ita_content_pages','ita_content_history'
  ] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on table public.%I from public', name);
  end loop;
end;
$$;
-- statement
revoke execute on function public.ita_save_registration(uuid, uuid, integer, uuid, jsonb, text) from public;
-- statement
revoke execute on function public.ita_save_attendee(uuid, uuid, uuid, integer, uuid, text, text, boolean, text) from public;
