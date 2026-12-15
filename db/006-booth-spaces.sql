-- Each exhibitor offer has its own numbered inventory. An empty slot needs no row.
-- A hold reserves capacity. An assignment uses an already confirmed unit.
create table if not exists public.ita_booth_spaces (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  offer_id uuid not null,
  position integer not null check(position between 1 and 100000),
  registration_id uuid references public.ita_registrations(id) on delete cascade,
  updated_by text not null,
  updated_at timestamptz not null default now(),
  foreign key (event_id, offer_id) references public.ita_event_offers(event_id,id),
  unique(offer_id, position)
);
-- statement
create index if not exists ita_booth_assignee on public.ita_booth_spaces(registration_id);
-- statement
alter table public.ita_booth_spaces enable row level security;
-- statement
revoke all on public.ita_booth_spaces from public;
-- statement
create or replace function public.ita_manage_booth(
  event_key uuid, offer_key uuid, slot integer, expected uuid, command text, booking uuid, actor text
) returns void language plpgsql as $$
declare
  offer public.ita_event_offers;
  existing public.ita_booth_spaces;
  quantity int;
begin
  -- Same lock order as checkout. A stale form may never replace another staffer's work.
  perform 1 from public.ita_events where id=event_key for update;
  select * into offer from public.ita_event_offers where id=offer_key and event_id=event_key for update;
  if not found or offer.kind<>'exhibitor' or offer.unit_limit is null or slot not between 1 and offer.unit_limit then
    raise exception using errcode='P0002', message='Unknown booth';
  end if;
  select * into existing from public.ita_booth_spaces where offer_id=offer_key and position=slot for update;
  if existing.id is distinct from expected then
    raise exception using errcode='P0004', message='Booth changed';
  end if;
  if command='release' and existing.id is not null then
    delete from public.ita_booth_spaces where id=expected;
    return;
  elsif command='hold' and existing.id is null and offer.active and booking is null then
    if (select coalesce(sum(units),0) from public.ita_registrations where offer_id=offer_key and status='confirmed')
      + (select count(*) from public.ita_booth_spaces where offer_id=offer_key and registration_id is null) >= offer.unit_limit then
      raise exception using errcode='P0001',message='All units committed';
    end if;
  elsif command='assign' and existing.registration_id is null and booking is not null then
    select units into quantity from public.ita_registrations where id=booking and event_id=event_key
      and offer_id=offer_key and status='confirmed' for update;
    if not found or (select count(*) from public.ita_booth_spaces where registration_id=booking)>=quantity then
      raise exception using errcode='P0004',message='No unassigned units';
    end if;
    delete from public.ita_booth_spaces where id=expected;
  else
    raise exception using errcode='23514',message='Invalid booth operation';
  end if;
  insert into public.ita_booth_spaces(event_id,offer_id,position,registration_id,updated_by)
    values(event_key,offer_key,slot,booking,actor);
end;
$$;
-- statement
revoke execute on function public.ita_manage_booth(uuid,uuid,integer,uuid,text,uuid,text) from public;
-- statement
-- Both staff and guest purchases flow through ita_save_registration under the event lock.
create or replace function public.ita_guard_booth_sale() returns trigger language plpgsql as $$
declare
  capacity int;
  holds int;
begin
  if tg_op='UPDATE' then
    if new.status<>'confirmed' or new.offer_id<>old.offer_id then
      delete from public.ita_booth_spaces where registration_id=old.id;
    elsif new.units<old.units and (select count(*) from public.ita_booth_spaces where registration_id=old.id)>new.units then
      raise exception using errcode='P0006',message='Remove extra booth assignments first';
    end if;
  end if;
  if new.status='confirmed' then
    select count(*) into holds from public.ita_booth_spaces where offer_id=new.offer_id and registration_id is null;
    if holds>0 then
      select unit_limit into capacity from public.ita_event_offers where id=new.offer_id;
      if new.units+holds+(select coalesce(sum(units),0) from public.ita_registrations
          where offer_id=new.offer_id and status='confirmed' and id<>new.id)>capacity then
        raise exception using errcode='P0001',message='Inventory held by staff';
      end if;
    end if;
  end if;
  return new;
end;
$$;
-- statement
create or replace trigger ita_guard_booth_sale before insert or update of offer_id,status,units on public.ita_registrations
  for each row execute function public.ita_guard_booth_sale();
-- statement
create or replace function public.ita_guard_booth_setup() returns trigger language plpgsql as $$
declare
  reserved int;
  highest int;
  holds int;
begin
  if old.kind='exhibitor' or new.kind='exhibitor' then
    select coalesce(sum(units),0) into reserved from public.ita_registrations where offer_id=old.id and status='confirmed';
    select max(position),count(*) filter(where registration_id is null) into highest,holds
      from public.ita_booth_spaces where offer_id=old.id;
    if (new.kind<>old.kind and (reserved>0 or highest is not null)) or
       (highest is not null and (new.unit_limit is null or new.unit_limit<highest)) or
       new.unit_limit<reserved+holds then
      raise exception using errcode='P0006',message='Capacity conflicts with bookings or booth assignments';
    end if;
  end if;
  return new;
end;
$$;
-- statement
create or replace trigger ita_guard_booth_setup before update of kind,unit_limit on public.ita_event_offers
  for each row execute function public.ita_guard_booth_setup();
