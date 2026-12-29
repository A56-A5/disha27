-- DISHA ’27 schema. Run once in the Supabase SQL editor.

create extension if not exists pgcrypto;

-- One row per invited person. `token` is the secret in their personal link (?t=TOKEN).
create table invitees (
  id uuid primary key default gen_random_uuid(),
  token text unique not null default encode(gen_random_bytes(16), 'hex'),
  name text not null,
  email text,
  phone text,
  org text,
  designation text,
  category text,
  created_at timestamptz not null default now()
);

-- One RSVP per invitee. Re-submitting updates it.
create table rsvps (
  invitee_id uuid primary key references invitees(id) on delete cascade,
  attending boolean not null,
  guests int not null default 0,
  food text,
  allergy text,
  diet text,
  access text,
  updates boolean,
  source text,
  notes text,
  consent boolean,
  responded_at timestamptz not null default now()
);

-- People allowed into the admin panel (must also exist in Authentication > Users).
create table admins (email text primary key);

alter table invitees enable row level security;
alter table rsvps enable row level security;
alter table admins enable row level security;

-- Admins can do everything; the public (anon key) has NO direct table access.
create policy admin_all on invitees for all
  using (exists (select 1 from admins a where a.email = auth.jwt() ->> 'email'))
  with check (exists (select 1 from admins a where a.email = auth.jwt() ->> 'email'));
create policy admin_all on rsvps for all
  using (exists (select 1 from admins a where a.email = auth.jwt() ->> 'email'))
  with check (exists (select 1 from admins a where a.email = auth.jwt() ->> 'email'));
create policy admin_self on admins for select
  using (email = auth.jwt() ->> 'email');

-- Public functions: the token is the only key, and each call touches just that one person.
create or replace function get_invitee(p_token text) returns json
language sql security definer set search_path = public as $$
  select json_build_object(
    'name', i.name, 'org', i.org, 'designation', i.designation, 'phone', i.phone,
    'rsvp', to_json(r))
  from invitees i left join rsvps r on r.invitee_id = i.id
  where i.token = p_token
$$;

create or replace function submit_rsvp(p_token text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from invitees where token = p_token;
  if v_id is null then raise exception 'Invalid invite'; end if;

  if nullif(p_data->>'phone','') is not null then
    update invitees set phone = p_data->>'phone' where id = v_id;
  end if;

  insert into rsvps (invitee_id, attending, guests, food, allergy, diet, access, updates, source, notes, consent, responded_at)
  values (v_id,
    (p_data->>'attending')::boolean,
    coalesce((p_data->>'guests')::int, 0),
    p_data->>'food', p_data->>'allergy', p_data->>'diet', p_data->>'access',
    (p_data->>'updates')::boolean, p_data->>'source', p_data->>'notes',
    (p_data->>'consent')::boolean, now())
  on conflict (invitee_id) do update set
    attending = excluded.attending, guests = excluded.guests, food = excluded.food,
    allergy = excluded.allergy, diet = excluded.diet, access = excluded.access,
    updates = excluded.updates, source = excluded.source, notes = excluded.notes,
    consent = excluded.consent, responded_at = now();
end $$;

revoke all on function get_invitee(text), submit_rsvp(text, jsonb) from public;
grant execute on function get_invitee(text), submit_rsvp(text, jsonb) to anon, authenticated;

-- After creating your admin user in Authentication > Users:
-- insert into admins (email) values ('you@example.com');
