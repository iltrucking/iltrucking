-- Existing offers keep their names, prices, inventory and accounting mappings.
alter table public.ita_event_offers add column if not exists description text not null default ''
  check (char_length(description) <= 2000);
-- statement
-- Sales lock the offer in ita_save_registration. Check capacity on edits too,
-- including the case where a booking arrived after the editor was opened.
create or replace function public.ita_guard_offer_inventory() returns trigger language plpgsql as $$
declare
  booked bigint;
begin
  if old.kind='exhibitor' or new.kind='exhibitor' then
    return new; -- ita_guard_booth_setup checks holds, assignments and sales.
  end if;
  select coalesce(sum(units),0) into booked from public.ita_registrations
    where offer_id=old.id and status='confirmed';
  if new.unit_limit is not null and new.unit_limit < booked then
    raise exception using errcode='P0007', message='Quantity is below confirmed bookings';
  end if;
  if old.kind<>new.kind and 'sponsorship' in (old.kind,new.kind) and booked>0 then
    raise exception using errcode='P0008', message='Cannot reclassify booked sponsorships';
  end if;
  return new;
end;
$$;
-- statement
create or replace trigger ita_guard_offer_inventory before update of unit_limit,kind on public.ita_event_offers
  for each row execute function public.ita_guard_offer_inventory();
