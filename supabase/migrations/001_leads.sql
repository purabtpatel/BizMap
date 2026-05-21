create table leads (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users not null,
  place_id     text not null,
  place_name   text not null,
  address      text not null,
  lat          double precision not null,
  lng          double precision not null,
  type         text check (type in ('business', 'residential')) not null,
  status       text check (status in (
                 'planned','no_answer','not_interested',
                 'follow_up','converted','do_not_contact'
               )) not null,
  notes        text,
  route_order  int,
  team_id      uuid,
  updated_at   timestamptz default now()
);

alter table leads enable row level security;

create policy "users own their leads"
  on leads for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
