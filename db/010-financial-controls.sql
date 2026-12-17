-- A session is opened only by the verified staff email flows. No cookies,
-- provider tokens, or staff addresses are stored in either table.
create table if not exists public.ita_staff_sessions (
  session_hash text primary key,
  mailbox_hash text not null,
  actor text,
  last_active_at timestamptz not null default now()
);
-- statement
create index if not exists ita_staff_sessions_activity on public.ita_staff_sessions(last_active_at);
-- statement
create table if not exists public.ita_financial_audit (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  actor text not null,
  mailbox_hash text,
  action text not null,
  record_id uuid,
  event_id uuid,
  label text not null,
  before_values jsonb not null default '{}',
  after_values jsonb not null default '{}'
);
-- statement
create index if not exists ita_financial_audit_actions on public.ita_financial_audit(action,id desc);
-- statement
alter table public.ita_staff_sessions enable row level security;
-- statement
alter table public.ita_financial_audit enable row level security;
-- statement
revoke all on public.ita_staff_sessions, public.ita_financial_audit from public;
-- statement
create or replace function public.ita_guard_audit() returns trigger language plpgsql as $$
begin
  if tg_op<>'INSERT' then
    raise exception 'Financial history is append-only';
  end if;
  select mailbox_hash into new.mailbox_hash from public.ita_staff_sessions
    where actor=new.actor order by last_active_at desc limit 1;
  return new;
end $$;
-- statement
create or replace trigger ita_audit_insert before insert on public.ita_financial_audit
  for each row execute function public.ita_guard_audit();
-- statement
create or replace trigger ita_audit_protect before update or delete or truncate on public.ita_financial_audit
  for each statement execute function public.ita_guard_audit();
-- statement
-- Keep only the fields needed for financial review. Never store whole rows,
-- contact details, checkout query strings or payment data in the audit log.
create or replace function public.ita_record_financial_change() returns trigger language plpgsql as $$
declare
  source jsonb := to_jsonb(new);
  prior jsonb := case when tg_op='INSERT' then '{}'::jsonb else to_jsonb(old) end;
  who text := source->>'updated_by';
  category text;
  subject text;
  keys text[];
  record_key uuid := (source->>'id')::uuid;
  event_key uuid := (source->>'event_id')::uuid;
  was jsonb;
  became jsonb;
begin
  case tg_table_name
    when 'ita_event_offers' then
      category := 'pricing';
      subject := new.name;
      keys := array['name','kind','price_cents','active','unit_limit','seats_per_unit','item_id'];
    when 'ita_companies' then
      if prior->>'customer_id' is not distinct from source->>'customer_id' then return new; end if;
      category := 'customer';
      subject := new.name;
      keys := array['customer_id'];
    when 'ita_orders' then
      category := 'order';
      subject := coalesce(new.submitted_name,'Order');
      who := case when new.cancelled_at is not null then new.cancelled_by else new.reviewed_by end;
      keys := array['company_id','decision','payment','total_cents','cancelled_at'];
    when 'ita_registrations' then
      category := 'registration';
      subject := coalesce(new.booked_name,(select name from public.ita_event_offers where id=new.offer_id),'Registration');
      keys := array['status','units','unit_price_cents','company_id','offer_id','order_id','item_id','income_id'];
    when 'ita_events' then
      if prior->>'external_registration_url' is not distinct from source->>'external_registration_url' then return new; end if;
      category := 'checkout';
      event_key := new.id;
      subject := new.title;
      keys := array['destination'];
      prior := jsonb_build_object('destination',substring(prior->>'external_registration_url' from '^https://[^/?#]+'));
      source := jsonb_build_object('destination',substring(source->>'external_registration_url' from '^https://[^/?#]+'));
    when 'ita_qbo_catalog' then
      category := 'catalog';
      who := 'catalog-sync';
      subject := 'Sandbox catalog refresh';
      keys := array['refreshed_at'];
    else raise exception 'Unexpected audit source';
  end case;
  select coalesce(jsonb_object_agg(key,value),'{}') into was from jsonb_each(prior) where key=any(keys);
  select coalesce(jsonb_object_agg(key,value),'{}') into became from jsonb_each(source) where key=any(keys);
  if was=became and category<>'checkout' then return new; end if;
  insert into public.ita_financial_audit(actor,action,record_id,event_id,label,before_values,after_values)
    values(coalesce(who,'checkout'),category,record_key,event_key,subject,was,became);
  return new;
end $$;
-- statement
create or replace trigger ita_audit_offers after insert or update on public.ita_event_offers
  for each row execute function public.ita_record_financial_change();
-- statement
create or replace trigger ita_audit_company after insert or update of customer_id on public.ita_companies
  for each row execute function public.ita_record_financial_change();
-- statement
create or replace trigger ita_audit_orders after insert or update on public.ita_orders
  for each row execute function public.ita_record_financial_change();
-- statement
create or replace trigger ita_audit_registrations after insert or update on public.ita_registrations
  for each row execute function public.ita_record_financial_change();
-- statement
create or replace trigger ita_audit_events after insert or update of external_registration_url on public.ita_events
  for each row execute function public.ita_record_financial_change();
-- statement
create or replace trigger ita_audit_catalog after insert or update on public.ita_qbo_catalog
  for each row execute function public.ita_record_financial_change();
-- statement
revoke execute on function public.ita_record_financial_change(),public.ita_guard_audit() from public;
