-- Guest input lives on an order until staff resolve the billing company.
-- The catalog is a single read-only sandbox snapshot. Nothing here posts to Intuit.
create table if not exists public.ita_qbo_catalog (
  singleton boolean primary key default true check(singleton),
  realm text not null unique,
  refreshed_at timestamptz not null default now()
);
-- statement
create table if not exists public.ita_qbo_customers (
  id text primary key,
  name text not null,
  city text not null default '',
  region text not null default '',
  active boolean not null default true
);
-- statement
create table if not exists public.ita_qbo_items (
  id text primary key,
  name text not null,
  income_id text not null,
  income_name text not null,
  active boolean not null default true
);
-- statement
alter table public.ita_companies
  add column if not exists directory_id uuid not null default gen_random_uuid() unique,
  add column if not exists listed boolean not null default false,
  add column if not exists usdot text unique check (usdot ~ '^[1-9][0-9]{0,9}$'),
  add column if not exists customer_id text unique references public.ita_qbo_customers(id),
  add column if not exists follow_up text not null default 'New' check(follow_up in ('New','Contacted','Interested','Follow up','Closed')),
  add column if not exists follow_date date,
  add column if not exists follow_note text not null default '';
-- statement
create or replace function public.ita_company_key(label text) returns text language sql immutable strict as $$
  select regexp_replace(trim(regexp_replace(lower(replace(label,'&',' and ')), '[^[:alnum:]]+', ' ', 'g')),
    '( (incorporated|inc|corporation|corp|limited|ltd|llc|l l c|co|company))+$', '');
$$;
-- statement
create index if not exists ita_company_names on public.ita_companies(public.ita_company_key(name));
-- statement
create table if not exists public.ita_company_aliases (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ita_companies(id),
  name text not null check(char_length(trim(name)) between 1 and 180),
  key text generated always as (public.ita_company_key(name)) stored unique check(key<>''),
  created_at timestamptz not null default now(),
  created_by text not null
);
-- statement
-- Serialize the staff form and review queue on the same key, including concurrent approvals.
-- Existing duplicates are left untouched so they can be resolved by staff.
create or replace function public.ita_check_company() returns trigger language plpgsql as $$
declare
  k text := public.ita_company_key(new.name);
  owner_id uuid;
begin
  if k='' then raise exception using errcode='23514',message='Enter a company name'; end if;
  perform pg_advisory_xact_lock(hashtext('ita-company:'||k));
  if tg_table_name='ita_company_aliases' then
    owner_id := new.company_id;
    if exists(select 1 from public.ita_companies where public.ita_company_key(name)=k and id<>owner_id) then
      raise exception using errcode='23505',message='Another company uses this name';
    end if;
  else
    if tg_op='UPDATE' and new.name=old.name and new.city=old.city and new.region=old.region then return new; end if;
    if exists(select 1 from public.ita_companies c where public.ita_company_key(c.name)=k and c.id<>new.id
         and (c.city='' or new.city='' or (lower(trim(c.city))=lower(trim(new.city)) and
         (c.region='' or new.region='' or lower(trim(c.region))=lower(trim(new.region))))))
       or exists(select 1 from public.ita_company_aliases where key=k and company_id<>new.id) then
      raise exception using errcode='23505',message='Review the existing company or alias';
    end if;
  end if;
  return new;
end;
$$;
-- statement
create or replace trigger ita_company_check before insert or update of name,city,region on public.ita_companies
for each row execute function public.ita_check_company();
-- statement
create or replace trigger ita_alias_check before insert or update on public.ita_company_aliases
for each row execute function public.ita_check_company();
-- statement
alter table public.ita_event_offers add column if not exists item_id text references public.ita_qbo_items(id);
-- statement
create table if not exists public.ita_orders (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  event_id uuid not null references public.ita_events(id),
  created_at timestamptz not null default now(),
  submitted_name text not null check(char_length(trim(submitted_name)) between 1 and 180),
  selected_company uuid references public.ita_companies(id),
  company_id uuid references public.ita_companies(id),
  purchaser_name text not null,
  purchaser_email text not null,
  billing_email text not null,
  city text not null,
  region text not null,
  usdot text,
  phone text not null,
  payment text not null check(payment in ('free','simulated')),
  total_cents bigint not null default 0 check(total_cents>=0),
  reviewed_at timestamptz,
  reviewed_by text,
  decision text check(decision in ('link','alias','create')),
  cancelled_by text,
  cancelled_at timestamptz,
  unique(event_id,id)
);
-- statement
alter table public.ita_orders add column if not exists submission_digest text;
-- statement
create index if not exists ita_order_queue on public.ita_orders(created_at) where company_id is null and cancelled_at is null;
-- statement
alter table public.ita_registrations
  add column if not exists order_id uuid,
  add column if not exists booked_name text,
  add column if not exists booked_kind text,
  add column if not exists item_id text,
  add column if not exists income_id text;
-- statement
do $$ begin
 if not exists (select from pg_constraint where conname='ita_order_event_fk' and conrelid='public.ita_registrations'::regclass) then
   alter table public.ita_registrations add constraint ita_order_event_fk foreign key(event_id,order_id) references public.ita_orders(event_id,id);
 end if;
end $$;
-- statement
create unique index if not exists ita_order_line on public.ita_registrations(order_id,offer_id);
-- statement
-- All lines and seats succeed or roll back together. The event row serializes
-- capacity checks with the existing staff registration function.
create or replace function public.ita_checkout(event_slug text, submission uuid, input jsonb, rehearsal boolean)
returns table(reference uuid,total bigint,payment_mode text) language plpgsql as $$
declare
  evt public.ita_events;
  purchase public.ita_orders;
  offer public.ita_event_offers;
  line jsonb;
  selected uuid;
  booking uuid;
  income text;
  attendee text;
  i integer := 0;
  quantity integer;
begin
  select * into evt from public.ita_events where slug=event_slug and status='published'
    and external_registration_url is null and end_date>=(now() at time zone 'America/Chicago')::date for update;
  if not found then raise exception using errcode='P0002', message='Event closed'; end if;
  select * into purchase from public.ita_orders where request_id=submission;
  if found then
    if purchase.event_id<>evt.id or purchase.cancelled_at is not null or purchase.submission_digest is distinct from md5(input::text) then
      raise exception using errcode='P0004', message='Used checkout';
    end if;
    return query select purchase.id,purchase.total_cents,purchase.payment;
    return;
  end if;
  if coalesce(jsonb_array_length(input->'lines'),0) not between 1 and 40 or
     coalesce(public.ita_company_key(input->>'company_name'),'')='' then
    raise exception using errcode='23514',message='Missing company or selection';
  end if;
  -- Directory IDs are hints only. A guest can never choose a billing customer.
  select id into selected from public.ita_companies where listed and directory_id=(input->>'directory_id')::uuid
    and name=input->>'company_name';
  insert into public.ita_orders(request_id,submission_digest,event_id,submitted_name,selected_company,purchaser_name,purchaser_email,
    billing_email,city,region,usdot,phone,payment) values
    (submission,md5(input::text),evt.id,input->>'company_name',selected,input->>'purchaser_name',input->>'purchaser_email',
     input->>'billing_email',input->>'city',input->>'region',input->>'usdot',input->>'phone','free')
    returning * into purchase;
  for line in select value from jsonb_array_elements(input->'lines') loop
    select * into offer from public.ita_event_offers
      where id=(line->>'id')::uuid and event_id=evt.id and active and revision=(line->>'revision')::int for update;
    if not found or offer.price_cents is null then
      raise exception using errcode='P0002',message='Offer changed';
    end if;
    income := null;
    if offer.price_cents>0 then
      select income_id into income from public.ita_qbo_items where id=offer.item_id and active;
      if rehearsal is not true or not found then
        raise exception using errcode='P0005',message='Payment unavailable';
      end if;
    end if;
    quantity := (line->>'units')::int;
    booking := public.ita_save_registration(evt.id,null,null,gen_random_uuid(),
      jsonb_build_object('offer_id',offer.id,'units',quantity,'purchaser_name',purchase.purchaser_name,
      'purchaser_email',purchase.purchaser_email,'status','confirmed','notes',''),'public-registration');
    update public.ita_registrations set order_id=purchase.id,booked_kind=offer.kind,booked_name=offer.name,
      item_id=offer.item_id,income_id=income where id=booking;
    purchase.total_cents := purchase.total_cents+offer.price_cents::bigint*quantity;
    for j in 1..least(quantity*offer.seats_per_unit,coalesce(jsonb_array_length(input->'attendees'),0)-i) loop
      attendee := input->'attendees'->>i;
      perform public.ita_save_attendee(evt.id,booking,null,null,gen_random_uuid(),attendee,'',false,'public-registration');
      i:=i+1;
    end loop;
  end loop;
  if i<jsonb_array_length(input->'attendees') then raise exception using errcode='P0003',message='Extra names'; end if;
  update public.ita_orders set total_cents=purchase.total_cents,
    payment=case when purchase.total_cents>0 then 'simulated' else 'free' end where id=purchase.id returning * into purchase;
  return query select purchase.id,purchase.total_cents,purchase.payment;
end;
$$;
-- statement
create or replace function public.ita_review_order(order_key uuid, choice text, company_key uuid, actor text, add_contact boolean)
returns uuid language plpgsql as $$
declare
  purchase public.ita_orders;
  result uuid;
  person uuid;
  alias_key text;
begin
  select * into purchase from public.ita_orders where id=order_key and cancelled_at is null and company_id is null for update;
  if not found then raise exception using errcode='P0004',message='Review already resolved'; end if;
  if choice='create' and company_key is null then
    insert into public.ita_companies (name,city,region,usdot,phone,updated_by)
      values(purchase.submitted_name,purchase.city,purchase.region,purchase.usdot,purchase.phone,actor) returning id into result;
  elsif choice in ('link','alias') then
    select id into result from public.ita_companies where id=company_key for update;
    if not found then raise exception using errcode='P0002',message='Missing company'; end if;
    if choice='alias' then
      alias_key:=public.ita_company_key(purchase.submitted_name);
      if exists(select from public.ita_company_aliases where key=alias_key and company_id<>result) then
        raise exception using errcode='23505',message='Alias in use';
      end if;
      insert into public.ita_company_aliases(company_id,name,created_by) values(result,purchase.submitted_name,actor)
        on conflict(key) do update set name=excluded.name where ita_company_aliases.company_id=excluded.company_id;
      if not found then raise exception using errcode='23505',message='Alias collision'; end if;
    end if;
  else raise exception using errcode='23514',message='Invalid review'; end if;
  if add_contact then
    select id into person from public.ita_contacts where company_id=result and active
      and lower(email)=lower(purchase.purchaser_email) order by is_primary desc,id limit 1;
    if person is null then
      insert into public.ita_contacts(company_id,first_name,last_name,email,updated_by)
      values(result,split_part(purchase.purchaser_name,' ',1),
        trim(substr(purchase.purchaser_name,length(split_part(purchase.purchaser_name,' ',1))+1)),
        purchase.purchaser_email,actor) returning id into person;
    end if;
  end if;
  update public.ita_orders set company_id=result,reviewed_at=now(),reviewed_by=actor,decision=choice where id=order_key;
  update public.ita_registrations set company_id=result,contact_id=person,updated_by=actor,updated_at=now(),
    revision=revision+1 where order_id=order_key;
  return result;
end;
$$;
-- statement
create or replace function public.ita_cancel_order(order_key uuid, actor text) returns void language plpgsql as $$
begin
  update public.ita_orders set cancelled_at=now(),cancelled_by=actor where id=order_key and cancelled_at is null
    and payment in ('free','simulated');
  if not found then raise exception using errcode='P0004',message='Order unavailable'; end if;
  update public.ita_registrations set status='cancelled',revision=revision+1,updated_by=actor,updated_at=now()
    where order_id=order_key;
end;
$$;
-- statement
do $$
declare t text;
begin
  foreach t in array array['ita_orders','ita_company_aliases','ita_qbo_catalog','ita_qbo_customers','ita_qbo_items'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public',t);
  end loop;
  revoke execute on function public.ita_checkout(text,uuid,jsonb,boolean) from public;
  revoke execute on function public.ita_review_order(uuid,text,uuid,text,boolean) from public;
  revoke execute on function public.ita_cancel_order(uuid,text) from public;
end;
$$;
-- statement
-- Replace the entire catalog only after every page has been retrieved.
-- Refuse to reuse links for a different QuickBooks company file.
create or replace function public.ita_refresh_catalog(snapshot jsonb)
returns void language plpgsql as $$
begin
  if coalesce(snapshot->>'realm','') !~ '^[0-9]+$' or coalesce(jsonb_array_length(snapshot->'companies'),0)=0
    or coalesce(jsonb_array_length(snapshot->'items'),0)=0 then
    raise exception using errcode='23514', message='Invalid sandbox catalog';
  end if;
  insert into public.ita_qbo_catalog(realm) values(snapshot->>'realm')
    on conflict(singleton) do update set refreshed_at=now() where ita_qbo_catalog.realm=excluded.realm;
  if not found then raise exception using errcode='23514', message='Sandbox realm mismatch'; end if;
  update public.ita_qbo_customers set active=false where active;
  insert into public.ita_qbo_customers(id,name,city,region)
    select id,name,city,region from jsonb_to_recordset(snapshot->'companies') as x(id text,name text,city text,region text)
    on conflict(id) do update set name=excluded.name,city=excluded.city,region=excluded.region,active=true;
  update public.ita_qbo_items set active=false where active;
  insert into public.ita_qbo_items(id,name,income_id,income_name)
    select id,name,income_id,income_name from jsonb_to_recordset(snapshot->'items') as x(id text,name text,income_id text,income_name text)
    on conflict(id) do update set name=excluded.name,income_id=excluded.income_id,income_name=excluded.income_name,active=true;
end;
$$;
-- statement
revoke execute on function public.ita_refresh_catalog(jsonb) from public;
