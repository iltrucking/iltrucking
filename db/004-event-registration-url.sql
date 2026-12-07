alter table public.ita_events add column if not exists external_registration_url text
  check (external_registration_url like 'https://%' and char_length(external_registration_url) <= 2000);
