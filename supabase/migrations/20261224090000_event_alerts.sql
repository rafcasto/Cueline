-- "Tell me when the next event is up": an email address left on a room that has nothing
-- scheduled. It buys exactly one email, sent when the room's next event is listed on Explore,
-- and the row is deleted once that email is accepted, so the table only ever holds people who
-- are still waiting.
--
-- Nobody reads it through the API: visitors write through /api/alerts and hosts are shown a
-- count, because the address was left for one email and not for the host's own list.
create table public.event_alerts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  email text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  -- pending -> sending (claimed by one run) -> deleted; back to pending to retry, failed when given up on.
  status text not null default 'pending' check (status in ('pending', 'sending', 'failed')),
  attempts int not null default 0,
  claimed_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  unique (room_id, email)
);
create index event_alerts_status_idx on public.event_alerts (status, room_id);

alter table public.event_alerts enable row level security;
revoke all on public.event_alerts from anon, authenticated;
grant all on public.event_alerts to service_role;
