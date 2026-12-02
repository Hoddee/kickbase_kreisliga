-- Verlauf aller Buchungen (nur anhängen): Jede Aktion, jede Korrektur und Anpfiff/Abpfiff/Speichern landen hier
-- als eigene Zeile – damit man ein verlorenes Spiel jederzeit von Hand nachtragen kann.
-- Schreiben darf jeder (wie bei spiele, Speichern ohne Anmeldung ist gewollt), lesen nur Admins.
-- Ändern oder löschen geht nicht (Verlauf bleibt vollständig); alte Zeilen räumt man bei Bedarf per SQL auf.

create table if not exists public.buchungen (
  id         bigserial primary key,
  zeit       timestamptz not null default now(),   -- Zeitpunkt der Buchung auf dem Handy (vom Gerät, s. u.)
  angelegt   timestamptz not null default now(),   -- Eingang in der Datenbank
  spiel      text not null check (length(spiel) <= 64),
  spieler    text check (length(spieler) <= 80),
  name       text check (length(name) <= 80),
  art        text not null check (art in ('add', 'del', 'move', 'start', 'end', 'save', 'discard', 'fix')),
  aktion     text check (length(aktion) <= 16),
  label      text check (length(label) <= 80),
  punkte     integer check (punkte between -500 and 500),
  minute     integer check (minute between 0 and 200),
  info       text check (length(info) <= 120),
  von        text check (length(von) <= 60)
);
create index if not exists buchungen_zeit on public.buchungen (zeit desc);

alter table public.buchungen enable row level security;

drop policy if exists "buchungen anlegen" on public.buchungen;
create policy "buchungen anlegen" on public.buchungen for insert to anon, authenticated
  with check (zeit > now() - interval '3 days' and zeit < now() + interval '1 hour');

drop policy if exists "buchungen lesen" on public.buchungen;
create policy "buchungen lesen" on public.buchungen for select to authenticated using (public.is_admin());

grant insert on public.buchungen to anon, authenticated;
grant select on public.buchungen to authenticated;
grant usage, select on sequence public.buchungen_id_seq to anon, authenticated;

select 'buchungen bereit' as status;
