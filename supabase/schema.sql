-- =====================================================================================
--  EGEMONIA — schema Supabase (Postgres 15+)
--
--  * Il client non scrive mai direttamente: nessuna policy INSERT/UPDATE/DELETE, nessun grant di scrittura.
--    Ogni mutazione passa da RPC SECURITY DEFINER che bloccano la partita (FOR UPDATE) e validano le regole.
--  * Dadi, distribuzione, obiettivi, mazzo e bot sono gestiti qui. Carte e obiettivi altrui restano nascosti.
--  * Le regole replicano src/engine (stessi codici d'errore); la parità è verificata da tests/sql.test.ts.
--  * Il file si può rieseguire per aggiornare. Alla prima esecuzione rimuove le tabelle della versione
--    precedente (Frangimarea), che non sono compatibili.
-- =====================================================================================

-- -------------------------------------------------------------------------------------
-- Pulizia: versione precedente e funzioni da ricreare
-- -------------------------------------------------------------------------------------
do $$
declare r record;
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'players' and column_name = 'energy') then
    drop table if exists public.pacts, public.game_log, public.territories, public.player_secrets,
      public.game_secrets, public.players, public.games, public.map_links, public.map_territories,
      public.map_regions cascade;
  end if;
  for r in
    select p.oid::regprocedure as sig from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'is_game_member', 'create_game', 'join_game', 'leave_lobby', 'set_ready', 'kick_player', 'update_settings',
      'add_bot', 'peek_game', 'get_snapshot', 'start_game', 'place_troops', 'trade_cards', 'begin_attack', 'attack',
      'occupy', 'begin_fortify', 'fortify', 'end_turn', 'claim_timeout', 'bot_play', 'attack_roll', 'defend_roll', 'claim_defense',
      'use_protocol', 'propose_pact', 'respond_pact', 'break_pact')
  loop
    execute 'drop function ' || r.sig || ' cascade';
  end loop;
end $$;

drop schema if exists private cascade;
create schema private;
revoke all on schema private from public;

-- -------------------------------------------------------------------------------------
-- Mappa e carte (statiche)
-- -------------------------------------------------------------------------------------
create table if not exists public.map_continents (
  id    text primary key,
  name  text not null,
  bonus int  not null check (bonus >= 0)
);

create table if not exists public.map_territories (
  id           text primary key,
  name         text not null,
  continent_id text not null references public.map_continents(id)
);

-- Ogni collegamento è memorizzato in entrambe le direzioni
create table if not exists public.map_links (
  a    text not null references public.map_territories(id),
  b    text not null references public.map_territories(id),
  kind text not null check (kind in ('land', 'sea')),
  primary key (a, b)
);

create table if not exists public.map_cards (
  id           int primary key,
  territory_id text references public.map_territories(id),
  symbol       text not null check (symbol in ('fante', 'cavaliere', 'cannone', 'jolly'))
);

-- @@MAP_SEED_BEGIN@@ (generato da `npm run gen:map-sql`, non modificare a mano)
do $$ begin
  if to_regclass('public.games') is not null
     and exists (select 1 from public.map_territories where id not in ('alaska', 'artico', 'groenlandia', 'pacifica', 'pianure', 'laurenziana', 'atlantica', 'messico', 'colombia', 'amazzonia', 'ande', 'brasile', 'conosud', 'islanda', 'britannia', 'scandinavia', 'iberia', 'francia', 'centrale', 'balcani', 'russia', 'maghreb', 'occidentale', 'nilo', 'corno', 'centrafrica', 'australe', 'medioriente', 'persia', 'urali', 'siberia', 'jacuzia', 'kamchatka', 'mongolia', 'cina', 'india', 'indocina', 'giappone', 'insulindia', 'nuovaguinea', 'australia', 'nuovazelanda')) then
    delete from public.games where true;
  end if;
end $$;
delete from public.map_links where true;
delete from public.map_cards where true;
delete from public.map_territories where id not in ('alaska', 'artico', 'groenlandia', 'pacifica', 'pianure', 'laurenziana', 'atlantica', 'messico', 'colombia', 'amazzonia', 'ande', 'brasile', 'conosud', 'islanda', 'britannia', 'scandinavia', 'iberia', 'francia', 'centrale', 'balcani', 'russia', 'maghreb', 'occidentale', 'nilo', 'corno', 'centrafrica', 'australe', 'medioriente', 'persia', 'urali', 'siberia', 'jacuzia', 'kamchatka', 'mongolia', 'cina', 'india', 'indocina', 'giappone', 'insulindia', 'nuovaguinea', 'australia', 'nuovazelanda');

insert into public.map_continents (id, name, bonus) values
  ('NA', 'Nord America', 5),
  ('SA', 'Sud America', 3),
  ('EU', 'Europa', 5),
  ('AF', 'Africa', 4),
  ('AS', 'Asia', 7),
  ('OC', 'Oceania', 2)
on conflict (id) do update set name = excluded.name, bonus = excluded.bonus;

insert into public.map_territories (id, name, continent_id) values
  ('alaska', 'Alaska', 'NA'),
  ('artico', 'Artico Canadese', 'NA'),
  ('groenlandia', 'Groenlandia', 'NA'),
  ('pacifica', 'Costa Pacifica', 'NA'),
  ('pianure', 'Grandi Pianure', 'NA'),
  ('laurenziana', 'Canada Orientale', 'NA'),
  ('atlantica', 'Stati Uniti Orientali', 'NA'),
  ('messico', 'Messico e Centroamerica', 'NA'),
  ('colombia', 'Grande Colombia', 'SA'),
  ('amazzonia', 'Amazzonia', 'SA'),
  ('ande', 'Ande', 'SA'),
  ('brasile', 'Brasile Atlantico', 'SA'),
  ('conosud', 'Cono Sud', 'SA'),
  ('islanda', 'Islanda', 'EU'),
  ('britannia', 'Isole Britanniche', 'EU'),
  ('scandinavia', 'Scandinavia', 'EU'),
  ('iberia', 'Iberia', 'EU'),
  ('francia', 'Francia e Benelux', 'EU'),
  ('centrale', 'Europa Centrale', 'EU'),
  ('balcani', 'Italia e Balcani', 'EU'),
  ('russia', 'Russia Europea', 'EU'),
  ('maghreb', 'Maghreb', 'AF'),
  ('occidentale', 'Africa Occidentale', 'AF'),
  ('nilo', 'Valle del Nilo', 'AF'),
  ('corno', 'Corno d''Africa', 'AF'),
  ('centrafrica', 'Africa Centrale', 'AF'),
  ('australe', 'Africa Australe', 'AF'),
  ('medioriente', 'Medio Oriente', 'AS'),
  ('persia', 'Persia e Asia Centrale', 'AS'),
  ('urali', 'Siberia Occidentale', 'AS'),
  ('siberia', 'Siberia Centrale', 'AS'),
  ('jacuzia', 'Jacuzia e Amur', 'AS'),
  ('kamchatka', 'Kamchatka', 'AS'),
  ('mongolia', 'Mongolia e Bajkal', 'AS'),
  ('cina', 'Cina', 'AS'),
  ('india', 'Subcontinente Indiano', 'AS'),
  ('indocina', 'Indocina', 'AS'),
  ('giappone', 'Giappone', 'AS'),
  ('insulindia', 'Insulindia', 'OC'),
  ('nuovaguinea', 'Nuova Guinea', 'OC'),
  ('australia', 'Australia', 'OC'),
  ('nuovazelanda', 'Nuova Zelanda', 'OC')
on conflict (id) do update set name = excluded.name, continent_id = excluded.continent_id;

insert into public.map_links (a, b, kind) values
  ('alaska', 'artico', 'land'),
  ('artico', 'alaska', 'land'),
  ('alaska', 'pacifica', 'land'),
  ('pacifica', 'alaska', 'land'),
  ('artico', 'pacifica', 'land'),
  ('pacifica', 'artico', 'land'),
  ('artico', 'pianure', 'land'),
  ('pianure', 'artico', 'land'),
  ('pacifica', 'pianure', 'land'),
  ('pianure', 'pacifica', 'land'),
  ('pacifica', 'messico', 'land'),
  ('messico', 'pacifica', 'land'),
  ('pianure', 'laurenziana', 'land'),
  ('laurenziana', 'pianure', 'land'),
  ('pianure', 'atlantica', 'land'),
  ('atlantica', 'pianure', 'land'),
  ('pianure', 'messico', 'land'),
  ('messico', 'pianure', 'land'),
  ('laurenziana', 'atlantica', 'land'),
  ('atlantica', 'laurenziana', 'land'),
  ('artico', 'laurenziana', 'sea'),
  ('laurenziana', 'artico', 'sea'),
  ('artico', 'groenlandia', 'sea'),
  ('groenlandia', 'artico', 'sea'),
  ('groenlandia', 'laurenziana', 'sea'),
  ('laurenziana', 'groenlandia', 'sea'),
  ('colombia', 'amazzonia', 'land'),
  ('amazzonia', 'colombia', 'land'),
  ('colombia', 'ande', 'land'),
  ('ande', 'colombia', 'land'),
  ('amazzonia', 'ande', 'land'),
  ('ande', 'amazzonia', 'land'),
  ('amazzonia', 'brasile', 'land'),
  ('brasile', 'amazzonia', 'land'),
  ('ande', 'brasile', 'land'),
  ('brasile', 'ande', 'land'),
  ('ande', 'conosud', 'land'),
  ('conosud', 'ande', 'land'),
  ('brasile', 'conosud', 'land'),
  ('conosud', 'brasile', 'land'),
  ('scandinavia', 'centrale', 'land'),
  ('centrale', 'scandinavia', 'land'),
  ('scandinavia', 'russia', 'land'),
  ('russia', 'scandinavia', 'land'),
  ('iberia', 'francia', 'land'),
  ('francia', 'iberia', 'land'),
  ('francia', 'centrale', 'land'),
  ('centrale', 'francia', 'land'),
  ('francia', 'balcani', 'land'),
  ('balcani', 'francia', 'land'),
  ('centrale', 'balcani', 'land'),
  ('balcani', 'centrale', 'land'),
  ('centrale', 'russia', 'land'),
  ('russia', 'centrale', 'land'),
  ('balcani', 'russia', 'land'),
  ('russia', 'balcani', 'land'),
  ('islanda', 'britannia', 'sea'),
  ('britannia', 'islanda', 'sea'),
  ('islanda', 'scandinavia', 'sea'),
  ('scandinavia', 'islanda', 'sea'),
  ('britannia', 'scandinavia', 'sea'),
  ('scandinavia', 'britannia', 'sea'),
  ('britannia', 'francia', 'sea'),
  ('francia', 'britannia', 'sea'),
  ('maghreb', 'occidentale', 'land'),
  ('occidentale', 'maghreb', 'land'),
  ('maghreb', 'nilo', 'land'),
  ('nilo', 'maghreb', 'land'),
  ('occidentale', 'nilo', 'land'),
  ('nilo', 'occidentale', 'land'),
  ('occidentale', 'centrafrica', 'land'),
  ('centrafrica', 'occidentale', 'land'),
  ('nilo', 'corno', 'land'),
  ('corno', 'nilo', 'land'),
  ('nilo', 'centrafrica', 'land'),
  ('centrafrica', 'nilo', 'land'),
  ('corno', 'centrafrica', 'land'),
  ('centrafrica', 'corno', 'land'),
  ('centrafrica', 'australe', 'land'),
  ('australe', 'centrafrica', 'land'),
  ('medioriente', 'persia', 'land'),
  ('persia', 'medioriente', 'land'),
  ('persia', 'urali', 'land'),
  ('urali', 'persia', 'land'),
  ('persia', 'cina', 'land'),
  ('cina', 'persia', 'land'),
  ('persia', 'india', 'land'),
  ('india', 'persia', 'land'),
  ('urali', 'siberia', 'land'),
  ('siberia', 'urali', 'land'),
  ('urali', 'mongolia', 'land'),
  ('mongolia', 'urali', 'land'),
  ('urali', 'cina', 'land'),
  ('cina', 'urali', 'land'),
  ('siberia', 'jacuzia', 'land'),
  ('jacuzia', 'siberia', 'land'),
  ('siberia', 'mongolia', 'land'),
  ('mongolia', 'siberia', 'land'),
  ('jacuzia', 'kamchatka', 'land'),
  ('kamchatka', 'jacuzia', 'land'),
  ('jacuzia', 'mongolia', 'land'),
  ('mongolia', 'jacuzia', 'land'),
  ('jacuzia', 'cina', 'land'),
  ('cina', 'jacuzia', 'land'),
  ('kamchatka', 'cina', 'land'),
  ('cina', 'kamchatka', 'land'),
  ('mongolia', 'cina', 'land'),
  ('cina', 'mongolia', 'land'),
  ('cina', 'india', 'land'),
  ('india', 'cina', 'land'),
  ('cina', 'indocina', 'land'),
  ('indocina', 'cina', 'land'),
  ('india', 'indocina', 'land'),
  ('indocina', 'india', 'land'),
  ('giappone', 'kamchatka', 'sea'),
  ('kamchatka', 'giappone', 'sea'),
  ('giappone', 'cina', 'sea'),
  ('cina', 'giappone', 'sea'),
  ('insulindia', 'nuovaguinea', 'sea'),
  ('nuovaguinea', 'insulindia', 'sea'),
  ('insulindia', 'australia', 'sea'),
  ('australia', 'insulindia', 'sea'),
  ('nuovaguinea', 'australia', 'sea'),
  ('australia', 'nuovaguinea', 'sea'),
  ('australia', 'nuovazelanda', 'sea'),
  ('nuovazelanda', 'australia', 'sea'),
  ('messico', 'colombia', 'land'),
  ('colombia', 'messico', 'land'),
  ('russia', 'persia', 'land'),
  ('persia', 'russia', 'land'),
  ('russia', 'urali', 'land'),
  ('urali', 'russia', 'land'),
  ('russia', 'medioriente', 'land'),
  ('medioriente', 'russia', 'land'),
  ('balcani', 'medioriente', 'land'),
  ('medioriente', 'balcani', 'land'),
  ('nilo', 'medioriente', 'land'),
  ('medioriente', 'nilo', 'land'),
  ('groenlandia', 'islanda', 'sea'),
  ('islanda', 'groenlandia', 'sea'),
  ('brasile', 'occidentale', 'sea'),
  ('occidentale', 'brasile', 'sea'),
  ('iberia', 'maghreb', 'sea'),
  ('maghreb', 'iberia', 'sea'),
  ('balcani', 'maghreb', 'sea'),
  ('maghreb', 'balcani', 'sea'),
  ('corno', 'medioriente', 'sea'),
  ('medioriente', 'corno', 'sea'),
  ('indocina', 'insulindia', 'sea'),
  ('insulindia', 'indocina', 'sea'),
  ('alaska', 'kamchatka', 'sea'),
  ('kamchatka', 'alaska', 'sea');

insert into public.map_cards (id, territory_id, symbol) values
  (0, 'alaska', 'fante'),
  (1, 'artico', 'cavaliere'),
  (2, 'groenlandia', 'cannone'),
  (3, 'pacifica', 'fante'),
  (4, 'pianure', 'cavaliere'),
  (5, 'laurenziana', 'cannone'),
  (6, 'atlantica', 'fante'),
  (7, 'messico', 'cavaliere'),
  (8, 'colombia', 'cannone'),
  (9, 'amazzonia', 'fante'),
  (10, 'ande', 'cavaliere'),
  (11, 'brasile', 'cannone'),
  (12, 'conosud', 'fante'),
  (13, 'islanda', 'cavaliere'),
  (14, 'britannia', 'cannone'),
  (15, 'scandinavia', 'fante'),
  (16, 'iberia', 'cavaliere'),
  (17, 'francia', 'cannone'),
  (18, 'centrale', 'fante'),
  (19, 'balcani', 'cavaliere'),
  (20, 'russia', 'cannone'),
  (21, 'maghreb', 'fante'),
  (22, 'occidentale', 'cavaliere'),
  (23, 'nilo', 'cannone'),
  (24, 'corno', 'fante'),
  (25, 'centrafrica', 'cavaliere'),
  (26, 'australe', 'cannone'),
  (27, 'medioriente', 'fante'),
  (28, 'persia', 'cavaliere'),
  (29, 'urali', 'cannone'),
  (30, 'siberia', 'fante'),
  (31, 'jacuzia', 'cavaliere'),
  (32, 'kamchatka', 'cannone'),
  (33, 'mongolia', 'fante'),
  (34, 'cina', 'cavaliere'),
  (35, 'india', 'cannone'),
  (36, 'indocina', 'fante'),
  (37, 'giappone', 'cavaliere'),
  (38, 'insulindia', 'cannone'),
  (39, 'nuovaguinea', 'fante'),
  (40, 'australia', 'cavaliere'),
  (41, 'nuovazelanda', 'cannone'),
  (42, null, 'jolly'),
  (43, null, 'jolly')
on conflict (id) do update set territory_id = excluded.territory_id, symbol = excluded.symbol;
-- @@MAP_SEED_END@@

-- -------------------------------------------------------------------------------------
-- Costanti (specchio di src/engine/constants.ts)
-- -------------------------------------------------------------------------------------
create or replace function private.cfg(k text) returns int
language sql immutable as $$
  select case k
    when 'min_players' then 2
    when 'max_players' then 6
    when 'setup_batch' then 3
    when 'defense_seconds' then 20
    when 'bot_defense_seconds' then 1
    when 'fortify_seconds' then 30
    when 'battle_animation_seconds' then 4
    when 'starting_troops_2' then 40
    when 'starting_troops_3' then 35
    when 'starting_troops_4' then 30
    when 'starting_troops_5' then 25
    when 'starting_troops_6' then 20
    when 'trade_cannone' then 4
    when 'trade_fante' then 6
    when 'trade_cavaliere' then 8
    when 'trade_misto' then 10
    when 'trade_jolly' then 12
    when 'owned_card_bonus' then 2
    when 'territory_goal_2' then 30
    when 'territory_goal_3' then 26
    when 'territory_goal_4' then 26
    when 'territory_goal_5' then 26
    when 'territory_goal_6' then 26
    when 'garrison_goal_2' then 24
    when 'garrison_goal_3' then 17
    when 'garrison_goal_4' then 17
    when 'garrison_goal_5' then 17
    when 'garrison_goal_6' then 17
    else null
  end
$$;

create or replace function private.objective_continents(p_objective text) returns text[]
language sql immutable as $$
  select case p_objective
    when 'americhe' then array['NA', 'SA']
    when 'eurafrica' then array['EU', 'AF']
    when 'pacifico' then array['AS', 'OC']
    when 'nordatlantico' then array['NA', 'EU']
    when 'emisferosud' then array['SA', 'AF', 'OC']
  end
$$;

create or replace function private.fixed_objectives() returns text[]
language sql immutable as $$
  select array['americhe', 'eurafrica', 'pacifico', 'nordatlantico', 'emisferosud', 'territori26', 'presidio17']::text[]
$$;

-- -------------------------------------------------------------------------------------
-- Tabelle di gioco
-- -------------------------------------------------------------------------------------
create table if not exists public.games (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique,
  status              text not null default 'lobby' check (status in ('lobby', 'active', 'finished')),
  host_user           uuid not null,
  player_count        int  not null default 0,
  max_rounds          int  not null default 0 check (max_rounds = 0 or max_rounds between 5 and 40),
  turn_seconds        int  not null default 90 check (turn_seconds between 20 and 600),
  round               int  not null default 0,
  current_seat        int  not null default 0,
  phase               text not null default 'setup' check (phase in ('setup', 'reinforce', 'attack', 'fortify')),
  reinforcements_left int  not null default 0,
  setup_quota         int  not null default 0,
  setup_placed        int  not null default 0,
  conquered           boolean not null default false,
  pending_from        text,
  pending_to          text,
  pending_min         int,
  turn_deadline       timestamptz,
  last_battle         jsonb,
  winner_player       uuid,
  win_reason          text check (win_reason in ('objective', 'elimination', 'rounds')),
  kicked              uuid[] not null default '{}',
  version             bigint not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Battaglia in corso: i dadi d'attacco sono usciti e si aspetta la difesa
alter table public.games add column if not exists battle_no       bigint not null default 0;
alter table public.games add column if not exists battle_from     text;
alter table public.games add column if not exists battle_to       text;
alter table public.games add column if not exists battle_defender uuid;
alter table public.games add column if not exists battle_dice     int[];
alter table public.games add column if not exists battle_started  timestamptz;
alter table public.games add column if not exists battle_deadline timestamptz;

-- Mazzo e scarti: invisibili a tutti i client
create table if not exists public.game_secrets (
  game_id uuid primary key references public.games(id) on delete cascade,
  deck    int[] not null default '{}',
  discard int[] not null default '{}'
);

create table if not exists public.players (
  id                 uuid primary key default gen_random_uuid(),
  game_id            uuid not null references public.games(id) on delete cascade,
  user_id            uuid,                       -- null per i bot
  is_bot             boolean not null default false,
  seat               int  not null,
  name               text not null check (char_length(name) between 1 and 20),
  color              text not null check (color ~ '^#[0-9a-f]{6}$'),
  avatar             text not null default '' check (avatar ~ '^[a-z]{0,32}$'),
  ready              boolean not null default false,
  eliminated         boolean not null default false,
  eliminated_by      uuid,
  setup_left         int  not null default 0,
  card_count         int  not null default 0,
  revealed_objective text,
  revealed_target    uuid,
  joined_at          timestamptz not null default now(),
  unique (game_id, user_id),
  unique (game_id, color),
  check (is_bot = (user_id is null))
);
create index if not exists players_user_idx on public.players(user_id);

create table if not exists public.player_secrets (
  player_id uuid primary key references public.players(id) on delete cascade,
  game_id   uuid not null references public.games(id) on delete cascade,
  user_id   uuid,
  objective text not null,
  target    uuid,
  cards     int[] not null default '{}'
);

create table if not exists public.territories (
  game_id      uuid not null references public.games(id) on delete cascade,
  territory_id text not null references public.map_territories(id),
  owner        uuid references public.players(id) on delete set null,
  troops       int  not null default 0 check (troops >= 0),
  primary key (game_id, territory_id)
);
create index if not exists territories_owner_idx on public.territories(game_id, owner);

create table if not exists public.game_log (
  id         bigint generated always as identity primary key,
  game_id    uuid not null references public.games(id) on delete cascade,
  round      int  not null,
  actor      uuid,
  kind       text not null,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists game_log_game_idx on public.game_log(game_id, id);

-- -------------------------------------------------------------------------------------
-- Row Level Security: lettura solo per i membri, nessuna scrittura diretta
-- -------------------------------------------------------------------------------------
create or replace function public.is_game_member(p_game uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.players where game_id = p_game and user_id = auth.uid())
$$;

alter table public.map_continents  enable row level security;
alter table public.map_territories enable row level security;
alter table public.map_links       enable row level security;
alter table public.map_cards       enable row level security;
alter table public.games           enable row level security;
alter table public.game_secrets    enable row level security;
alter table public.players         enable row level security;
alter table public.player_secrets  enable row level security;
alter table public.territories     enable row level security;
alter table public.game_log        enable row level security;

drop policy if exists map_continents_read on public.map_continents;
create policy map_continents_read on public.map_continents for select using (true);
drop policy if exists map_territories_read on public.map_territories;
create policy map_territories_read on public.map_territories for select using (true);
drop policy if exists map_links_read on public.map_links;
create policy map_links_read on public.map_links for select using (true);
drop policy if exists map_cards_read on public.map_cards;
create policy map_cards_read on public.map_cards for select using (true);
drop policy if exists games_read on public.games;
create policy games_read on public.games for select to authenticated using (public.is_game_member(id));
drop policy if exists players_read on public.players;
create policy players_read on public.players for select to authenticated using (public.is_game_member(game_id));
drop policy if exists territories_read on public.territories;
create policy territories_read on public.territories for select to authenticated using (public.is_game_member(game_id));
drop policy if exists game_log_read on public.game_log;
create policy game_log_read on public.game_log for select to authenticated using (public.is_game_member(game_id));
drop policy if exists player_secrets_read on public.player_secrets;
create policy player_secrets_read on public.player_secrets for select to authenticated using (user_id = auth.uid());

revoke all on public.map_continents, public.map_territories, public.map_links, public.map_cards, public.games,
  public.game_secrets, public.players, public.player_secrets, public.territories, public.game_log from anon, authenticated;
grant select on public.map_continents, public.map_territories, public.map_links, public.map_cards to anon, authenticated;
grant select on public.games, public.players, public.player_secrets, public.territories, public.game_log to authenticated;

-- -------------------------------------------------------------------------------------
-- Helper privati
-- -------------------------------------------------------------------------------------
create or replace function private.fail(p_code text) returns void
language plpgsql as $$
begin
  raise exception using message = p_code, errcode = 'P0001';
end $$;

create or replace function private.die() returns int
language sql volatile as $$ select 1 + floor(random() * 6)::int $$;

create or replace function private.log(p_game uuid, p_actor uuid, p_kind text, p_data jsonb default '{}')
returns void language sql as $$
  insert into public.game_log (game_id, round, actor, kind, data)
  select p_game, g.round, p_actor, p_kind, coalesce(p_data, '{}') from public.games g where g.id = p_game
$$;

create or replace function private.touch(p_game uuid) returns void
language sql as $$
  update public.games set version = version + 1, updated_at = now() where id = p_game
$$;

create or replace function private.lock_game(p_game uuid) returns public.games
language plpgsql as $$
declare v_g public.games;
begin
  select * into v_g from public.games where id = p_game for update;
  if not found then perform private.fail('GAME_NOT_FOUND'); end if;
  return v_g;
end $$;

create or replace function private.me(p_game uuid) returns public.players
language plpgsql stable as $$
declare v_p public.players;
begin
  if auth.uid() is null then perform private.fail('NOT_AUTHENTICATED'); end if;
  select * into v_p from public.players where game_id = p_game and user_id = auth.uid();
  if not found then perform private.fail('NOT_A_PLAYER'); end if;
  return v_p;
end $$;

create or replace function private.current_player(p_game uuid) returns public.players
language sql stable as $$
  select p.* from public.players p join public.games g on g.id = p.game_id
  where g.id = p_game and p.seat = g.current_seat
$$;

/** Turno del giocatore indicato e tempo non scaduto (5 s di tolleranza per la latenza) */
create or replace function private.assert_turn(p_game uuid, p_player uuid, p_check_time boolean default true) returns public.games
language plpgsql as $$
declare v_g public.games;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.status <> 'active' then perform private.fail('GAME_NOT_ACTIVE'); end if;
  if (private.current_player(p_game)).id is distinct from p_player then perform private.fail('NOT_YOUR_TURN'); end if;
  if v_g.battle_from is not null then perform private.fail('BATTLE_PENDING'); end if;
  if p_check_time and v_g.turn_deadline is not null and now() > v_g.turn_deadline + interval '5 seconds' then
    perform private.fail('TURN_EXPIRED');
  end if;
  return v_g;
end $$;

create or replace function private.territory_count(p_game uuid, p_player uuid, p_min_troops int default 1) returns int
language sql stable as $$
  select count(*)::int from public.territories where game_id = p_game and owner = p_player and troops >= p_min_troops
$$;

create or replace function private.total_troops(p_game uuid, p_player uuid) returns int
language sql stable as $$
  select coalesce(sum(troops), 0)::int from public.territories where game_id = p_game and owner = p_player
$$;

create or replace function private.owns_continents(p_game uuid, p_player uuid, p_continents text[]) returns boolean
language sql stable as $$
  select not exists (
    select 1 from public.map_territories m
    join public.territories t on t.territory_id = m.id and t.game_id = p_game
    where m.continent_id = any (p_continents) and t.owner is distinct from p_player)
$$;

create or replace function private.reinforcements(p_game uuid, p_player uuid) returns int
language sql stable as $$
  select private.territory_count(p_game, p_player) / 3
       + coalesce((select sum(c.bonus) from public.map_continents c
                   where private.owns_continents(p_game, p_player, array[c.id])), 0)::int
$$;

create or replace function private.adjacent(p_a text, p_b text) returns boolean
language sql stable as $$ select exists (select 1 from public.map_links where a = p_a and b = p_b) $$;

/** Valore base di un tris (stesse regole di src/engine/cards.ts), null se non valido */
create or replace function private.tris_value(p_symbols text[]) returns int
language plpgsql immutable as $$
declare v_j int; v_rest text[];
begin
  if array_length(p_symbols, 1) is distinct from 3 then return null; end if;
  v_j := (select count(*) from unnest(p_symbols) s where s = 'jolly');
  v_rest := array(select s from unnest(p_symbols) s where s <> 'jolly');
  if v_j = 0 then
    if v_rest[1] = v_rest[2] and v_rest[2] = v_rest[3] then return private.cfg('trade_' || v_rest[1]); end if;
    if (select count(distinct s) from unnest(v_rest) s) = 3 then return private.cfg('trade_misto'); end if;
    return null;
  end if;
  if v_j = 1 and v_rest[1] = v_rest[2] then return private.cfg('trade_jolly'); end if;
  return null;
end $$;

create or replace function private.trade_value(p_game uuid, p_player uuid, p_cards int[]) returns int
language sql stable as $$
  select private.tris_value((select array_agg(c.symbol) from public.map_cards c where c.id = any (p_cards)))
       + private.cfg('owned_card_bonus') * (
           select count(*)::int from public.map_cards c
           join public.territories t on t.territory_id = c.territory_id and t.game_id = p_game
           where c.id = any (p_cards) and t.owner = p_player)
$$;

create or replace function private.objective_met(p_game uuid, p_player uuid) returns boolean
language plpgsql stable as $$
declare v_p public.players; v_s public.player_secrets; v_t public.players; v_n int;
begin
  select * into v_p from public.players where id = p_player;
  if v_p.eliminated then return false; end if;
  select * into v_s from public.player_secrets where player_id = p_player;
  select player_count into v_n from public.games where id = p_game;
  if private.objective_continents(v_s.objective) is not null then
    return private.owns_continents(p_game, p_player, private.objective_continents(v_s.objective));
  end if;
  if v_s.objective = 'presidio17' then
    return private.territory_count(p_game, p_player, 2) >= private.cfg('garrison_goal_' || v_n);
  end if;
  if v_s.objective = 'distruggi' then
    select * into v_t from public.players where id = v_s.target;
    if found and not v_t.eliminated then return false; end if;
    if found and v_t.eliminated_by = p_player then return true; end if;
    -- bersaglio eliminato da altri: l'obiettivo diventa conquistare N territori
  end if;
  return private.territory_count(p_game, p_player) >= private.cfg('territory_goal_' || v_n);
end $$;

create or replace function private.finish(p_game uuid, p_player uuid, p_reason text) returns void
language plpgsql as $$
begin
  update public.games set status = 'finished', winner_player = p_player, win_reason = p_reason, turn_deadline = null
  where id = p_game;
  update public.players p set revealed_objective = s.objective, revealed_target = s.target
  from public.player_secrets s where s.player_id = p.id and p.game_id = p_game;
  perform private.log(p_game, p_player, 'game_won', jsonb_build_object('reason', p_reason));
end $$;

create or replace function private.do_occupy(p_game uuid, p_count int) returns void
language plpgsql as $$
declare v_g public.games;
begin
  select * into v_g from public.games where id = p_game;
  update public.territories set troops = troops - p_count where game_id = p_game and territory_id = v_g.pending_from;
  update public.territories set troops = troops + p_count where game_id = p_game and territory_id = v_g.pending_to;
  update public.games set pending_from = null, pending_to = null, pending_min = null where id = p_game;
end $$;

/** Vittoria immediata: prima chi è di turno, poi gli altri in ordine di posto */
create or replace function private.check_victory(p_game uuid) returns boolean
language plpgsql as $$
declare v_g public.games; v_w uuid;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.status <> 'active' or v_g.phase = 'setup' then return false; end if;
  select p.id into v_w from public.players p
  where p.game_id = p_game and not p.eliminated and private.objective_met(p_game, p.id)
  order by (p.seat = v_g.current_seat) desc, p.seat limit 1;
  if v_w is null then return false; end if;
  if v_g.pending_from is not null then perform private.do_occupy(p_game, v_g.pending_min); end if;
  perform private.finish(p_game, v_w, 'objective');
  return true;
end $$;

create or replace function private.deadline(p_game uuid) returns timestamptz
language sql stable as $$ select now() + make_interval(secs => turn_seconds) from public.games where id = p_game $$;

create or replace function private.begin_setup_turn(p_game uuid, p_seat int) returns void
language plpgsql as $$
begin
  update public.games g set current_seat = p_seat, setup_placed = 0, reinforcements_left = 0,
    setup_quota = least(private.cfg('setup_batch'), (select setup_left from public.players where game_id = p_game and seat = p_seat)),
    turn_deadline = private.deadline(p_game)
  where g.id = p_game;
end $$;

create or replace function private.begin_turn(p_game uuid, p_seat int) returns void
language plpgsql as $$
declare v_p public.players; v_r int;
begin
  select * into v_p from public.players where game_id = p_game and seat = p_seat;
  v_r := private.reinforcements(p_game, v_p.id);
  update public.games set current_seat = p_seat, phase = 'reinforce', reinforcements_left = v_r, conquered = false,
    pending_from = null, pending_to = null, pending_min = null, setup_quota = 0, setup_placed = 0,
    turn_deadline = private.deadline(p_game)
  where id = p_game;
  perform private.log(p_game, v_p.id, 'turn_started', jsonb_build_object('reinforcements', v_r));
end $$;

create or replace function private.advance_setup(p_game uuid) returns void
language plpgsql as $$
declare v_g public.games; v_seat int;
begin
  select * into v_g from public.games where id = p_game;
  select seat into v_seat from public.players
  where game_id = p_game and setup_left > 0
  order by (seat - v_g.current_seat - 1 + v_g.player_count) % v_g.player_count limit 1;
  if v_seat is not null then
    perform private.begin_setup_turn(p_game, v_seat);
    return;
  end if;
  update public.games set round = 1 where id = p_game;
  perform private.log(p_game, null, 'setup_done');
  perform private.begin_turn(p_game, 0);
end $$;

create or replace function private.draw_card(p_game uuid, p_player uuid) returns void
language plpgsql as $$
declare v_s public.game_secrets; v_card int;
begin
  select * into v_s from public.game_secrets where game_id = p_game for update;
  if coalesce(array_length(v_s.deck, 1), 0) = 0 then
    if coalesce(array_length(v_s.discard, 1), 0) = 0 then return; end if;
    v_s.deck := array(select c from unnest(v_s.discard) c order by random());
    v_s.discard := '{}';
  end if;
  v_card := v_s.deck[array_length(v_s.deck, 1)];
  update public.game_secrets set deck = v_s.deck[1:array_length(v_s.deck, 1) - 1], discard = v_s.discard
  where game_id = p_game;
  update public.player_secrets set cards = array_append(cards, v_card) where player_id = p_player;
  update public.players set card_count = card_count + 1 where id = p_player;
  perform private.log(p_game, p_player, 'card_drawn');
end $$;

create or replace function private.end_turn(p_game uuid) returns void
language plpgsql as $$
declare v_g public.games; v_cur uuid; v_next int;
begin
  select * into v_g from public.games where id = p_game;
  v_cur := (private.current_player(p_game)).id;
  if v_g.conquered then perform private.draw_card(p_game, v_cur); end if;
  select seat into v_next from public.players
  where game_id = p_game and not eliminated and seat <> v_g.current_seat
  order by (seat - v_g.current_seat - 1 + v_g.player_count) % v_g.player_count limit 1;
  if v_next is null then v_next := v_g.current_seat; end if;
  if v_next <= v_g.current_seat then
    if v_g.max_rounds > 0 and v_g.round >= v_g.max_rounds then
      perform private.finish(p_game, (
        select p.id from public.players p where p.game_id = p_game and not p.eliminated
        order by private.territory_count(p_game, p.id) desc, private.total_troops(p_game, p.id) desc, p.seat desc
        limit 1), 'rounds');
      return;
    end if;
    update public.games set round = round + 1 where id = p_game;
  end if;
  perform private.begin_turn(p_game, v_next);
end $$;

create or replace function private.eliminate(p_game uuid, p_loser uuid, p_winner uuid) returns void
language plpgsql as $$
declare v_cards int[];
begin
  update public.players set eliminated = true, eliminated_by = p_winner, card_count = 0 where id = p_loser;
  select cards into v_cards from public.player_secrets where player_id = p_loser;
  update public.player_secrets set cards = '{}' where player_id = p_loser;
  update public.player_secrets set cards = cards || coalesce(v_cards, '{}') where player_id = p_winner;
  update public.players set card_count = card_count + coalesce(array_length(v_cards, 1), 0) where id = p_winner;
  perform private.log(p_game, p_winner, 'player_eliminated', jsonb_build_object('player', p_loser));
end $$;

-- -------------------------------------------------------------------------------------
-- Azioni di gioco (usate sia dalle RPC dei giocatori sia dai bot): validano tutto
-- -------------------------------------------------------------------------------------
create or replace function private.do_place(p_game uuid, p_player uuid, p_territory text, p_count int) returns void
language plpgsql as $$
declare v_g public.games; v_t public.territories;
begin
  select * into v_g from public.games where id = p_game;
  select * into v_t from public.territories where game_id = p_game and territory_id = p_territory;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_t.owner is distinct from p_player then perform private.fail('NOT_OWNER'); end if;
  if p_count is null or p_count < 1 then perform private.fail('BAD_COUNT'); end if;
  if v_g.phase = 'setup' then
    if p_count > v_g.setup_quota - v_g.setup_placed then perform private.fail('NOT_ENOUGH_REINFORCEMENTS'); end if;
    update public.territories set troops = troops + p_count where game_id = p_game and territory_id = p_territory;
    update public.games set setup_placed = setup_placed + p_count where id = p_game;
    update public.players set setup_left = setup_left - p_count where id = p_player;
    perform private.log(p_game, p_player, 'placed', jsonb_build_object('territory', p_territory, 'count', p_count));
    if v_g.setup_placed + p_count = v_g.setup_quota then perform private.advance_setup(p_game); end if;
    return;
  end if;
  if v_g.phase <> 'reinforce' then perform private.fail('WRONG_PHASE'); end if;
  if p_count > v_g.reinforcements_left then perform private.fail('NOT_ENOUGH_REINFORCEMENTS'); end if;
  update public.territories set troops = troops + p_count where game_id = p_game and territory_id = p_territory;
  update public.games set reinforcements_left = reinforcements_left - p_count where id = p_game;
  perform private.log(p_game, p_player, 'placed', jsonb_build_object('territory', p_territory, 'count', p_count));
  perform private.check_victory(p_game);
end $$;

create or replace function private.do_trade(p_game uuid, p_player uuid, p_cards int[]) returns int
language plpgsql as $$
declare v_g public.games; v_hand int[]; v_value int;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.phase <> 'reinforce' then perform private.fail('WRONG_PHASE'); end if;
  select cards into v_hand from public.player_secrets where player_id = p_player;
  if p_cards is null or array_length(p_cards, 1) is distinct from 3
     or (select count(distinct c) from unnest(p_cards) c) <> 3 or not (p_cards <@ v_hand) then
    perform private.fail('NOT_YOUR_CARDS');
  end if;
  v_value := private.trade_value(p_game, p_player, p_cards);
  if v_value is null then perform private.fail('BAD_TRIS'); end if;
  update public.player_secrets set cards = array(select c from unnest(cards) c where c <> all (p_cards))
  where player_id = p_player;
  update public.players set card_count = card_count - 3 where id = p_player;
  update public.game_secrets set discard = discard || p_cards where game_id = p_game;
  update public.games set reinforcements_left = reinforcements_left + v_value where id = p_game;
  perform private.log(p_game, p_player, 'cards_traded', jsonb_build_object('cards', to_jsonb(p_cards), 'value', v_value));
  return v_value;
end $$;

create or replace function private.do_begin_attack(p_game uuid) returns void
language plpgsql as $$
declare v_g public.games;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.phase <> 'reinforce' then perform private.fail('WRONG_PHASE'); end if;
  if v_g.reinforcements_left > 0 then perform private.fail('REINFORCEMENTS_LEFT'); end if;
  update public.games set phase = 'attack' where id = p_game;
end $$;

create or replace function private.roll(p_n int) returns int[]
language sql volatile as $$
  select array_agg(d order by d desc) from (select private.die() d from generate_series(1, p_n)) x
$$;

/** Fase 1: l'attaccante tira. La battaglia resta in attesa della difesa. */
create or replace function private.do_declare(p_game uuid, p_player uuid, p_from text, p_to text, p_dice int) returns jsonb
language plpgsql as $$
declare
  v_g public.games; v_from public.territories; v_to public.territories; v_max int; v_dice int[]; v_bot boolean; v_battle jsonb;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.phase <> 'attack' then perform private.fail('WRONG_PHASE'); end if;
  if v_g.battle_from is not null then perform private.fail('BATTLE_PENDING'); end if;
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  select * into v_from from public.territories where game_id = p_game and territory_id = p_from;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_from.owner is distinct from p_player then perform private.fail('NOT_OWNER'); end if;
  select * into v_to from public.territories where game_id = p_game and territory_id = p_to;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_to.owner = p_player then perform private.fail('CANNOT_ATTACK_SELF'); end if;
  if not private.adjacent(p_from, p_to) then perform private.fail('NOT_ADJACENT'); end if;
  v_max := greatest(0, least(3, v_from.troops - 1));
  if v_max < 1 then perform private.fail('NOT_ENOUGH_TROOPS'); end if;
  if p_dice is null or p_dice < 1 or p_dice > v_max then perform private.fail('BAD_DICE'); end if;

  v_dice := private.roll(p_dice);
  select is_bot into v_bot from public.players where id = v_to.owner;
  update public.games set battle_no = battle_no + 1, battle_from = p_from, battle_to = p_to, battle_defender = v_to.owner,
    battle_dice = v_dice, battle_started = now(),
    battle_deadline = now() + make_interval(secs => private.cfg(case when v_bot then 'bot_defense_seconds' else 'defense_seconds' end))
  where id = p_game returning * into v_g;
  v_battle := jsonb_build_object('battle', v_g.battle_no, 'from', p_from, 'to', p_to, 'attacker', p_player,
    'defender', v_to.owner, 'attackerDice', to_jsonb(v_dice));
  perform private.log(p_game, p_player, 'attack_declared', v_battle);
  return v_battle;
end $$;

/** Fase 2: il difensore tira (fino a 3 dadi, uno per armata); confronto, perdite ed eventuale conquista */
create or replace function private.do_resolve(p_game uuid, p_dice int) returns jsonb
language plpgsql as $$
declare
  v_g public.games; v_from public.territories; v_to public.territories; v_attacker uuid; v_defender uuid;
  v_a int[]; v_d int[]; v_al int := 0; v_dl int := 0; v_battle jsonb; v_min int; v_max int;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.battle_from is null then perform private.fail('NO_BATTLE'); end if;
  select * into v_from from public.territories where game_id = p_game and territory_id = v_g.battle_from;
  select * into v_to from public.territories where game_id = p_game and territory_id = v_g.battle_to;
  v_max := least(3, v_to.troops);
  if p_dice is null or p_dice < 1 or p_dice > v_max then perform private.fail('BAD_DICE'); end if;
  v_attacker := (private.current_player(p_game)).id;
  v_defender := v_g.battle_defender;
  v_a := v_g.battle_dice;
  v_d := private.roll(p_dice);
  for i in 1..least(array_length(v_a, 1), p_dice) loop
    if v_a[i] > v_d[i] then v_dl := v_dl + 1; else v_al := v_al + 1; end if;
  end loop;

  update public.territories set troops = troops - v_al where game_id = p_game and territory_id = v_g.battle_from returning * into v_from;
  update public.territories set troops = troops - v_dl where game_id = p_game and territory_id = v_g.battle_to returning * into v_to;
  v_battle := jsonb_build_object('battle', v_g.battle_no, 'from', v_g.battle_from, 'to', v_g.battle_to,
    'attacker', v_attacker, 'defender', v_defender, 'attackerDice', to_jsonb(v_a), 'defenderDice', to_jsonb(v_d),
    'attackerLosses', v_al, 'defenderLosses', v_dl, 'conquered', v_to.troops = 0);
  perform private.log(p_game, v_attacker, 'attack', v_battle);
  -- il tempo speso ad aspettare la difesa non viene tolto all'attaccante
  update public.games set last_battle = v_battle, battle_from = null, battle_to = null, battle_defender = null,
    battle_dice = null, battle_started = null, battle_deadline = null,
    turn_deadline = turn_deadline + (now() - v_g.battle_started) + make_interval(secs => private.cfg('battle_animation_seconds'))
  where id = p_game;
  if v_to.troops > 0 then return v_battle; end if;

  update public.territories set owner = v_attacker where game_id = p_game and territory_id = v_g.battle_to;
  v_min := least(array_length(v_a, 1), v_from.troops - 1);
  update public.games set pending_from = v_g.battle_from, pending_to = v_g.battle_to, pending_min = v_min, conquered = true
  where id = p_game;
  perform private.log(p_game, v_attacker, 'conquered', jsonb_build_object('territory', v_g.battle_to, 'from', v_defender));
  if private.territory_count(p_game, v_defender) = 0 then perform private.eliminate(p_game, v_defender, v_attacker); end if;
  if (select count(*) from public.players where game_id = p_game and not eliminated) = 1 then
    perform private.do_occupy(p_game, v_min);
    perform private.finish(p_game, v_attacker, 'elimination');
  else
    perform private.check_victory(p_game);
  end if;
  return v_battle;
end $$;

create or replace function private.occupy_checked(p_game uuid, p_count int) returns void
language plpgsql as $$
declare v_g public.games; v_from int;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.pending_from is null then perform private.fail('NO_PENDING_CONQUEST'); end if;
  if p_count is null or p_count < 1 then perform private.fail('BAD_COUNT'); end if;
  select troops into v_from from public.territories where game_id = p_game and territory_id = v_g.pending_from;
  if p_count < v_g.pending_min or p_count > v_from - 1 then perform private.fail('BAD_COUNT'); end if;
  perform private.do_occupy(p_game, p_count);
  perform private.check_victory(p_game);
end $$;

create or replace function private.do_fortify(p_game uuid, p_player uuid, p_from text, p_to text, p_count int) returns void
language plpgsql as $$
declare v_g public.games; v_from public.territories; v_to public.territories;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.phase not in ('attack', 'fortify') then perform private.fail('WRONG_PHASE'); end if;
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  select * into v_from from public.territories where game_id = p_game and territory_id = p_from;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_from.owner is distinct from p_player then perform private.fail('NOT_OWNER'); end if;
  select * into v_to from public.territories where game_id = p_game and territory_id = p_to;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_to.owner is distinct from p_player then perform private.fail('NOT_OWNER'); end if;
  if p_from = p_to then perform private.fail('SAME_TERRITORY'); end if;
  if not private.adjacent(p_from, p_to) then perform private.fail('NOT_ADJACENT'); end if;
  if p_count is null or p_count < 1 then perform private.fail('BAD_COUNT'); end if;
  if p_count > v_from.troops - 1 then perform private.fail('NOT_ENOUGH_TROOPS'); end if;
  update public.territories set troops = troops - p_count where game_id = p_game and territory_id = p_from;
  update public.territories set troops = troops + p_count where game_id = p_game and territory_id = p_to;
  perform private.log(p_game, p_player, 'fortified', jsonb_build_object('from', p_from, 'to', p_to, 'count', p_count));
  if not private.check_victory(p_game) then perform private.end_turn(p_game); end if;
end $$;

create or replace function private.do_end_turn(p_game uuid, p_player uuid) returns void
language plpgsql as $$
declare v_g public.games;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.phase = 'setup' then perform private.fail('WRONG_PHASE'); end if;
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  if v_g.reinforcements_left > 0 then perform private.fail('REINFORCEMENTS_LEFT'); end if;
  perform private.log(p_game, p_player, 'turn_ended');
  perform private.end_turn(p_game);
end $$;

/** Chiude il combattimento e apre lo spostamento strategico con un timer dedicato */
create or replace function private.do_begin_fortify(p_game uuid) returns void
language plpgsql as $$
declare v_g public.games;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.phase <> 'attack' then perform private.fail('WRONG_PHASE'); end if;
  if v_g.battle_from is not null then perform private.fail('BATTLE_PENDING'); end if;
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  update public.games set phase = 'fortify', turn_deadline = now() + make_interval(secs => private.cfg('fortify_seconds'))
  where id = p_game;
end $$;

/** Tempo scaduto in combattimento: non finisce il turno, si passa allo spostamento */
create or replace function private.expire_attack(p_game uuid) returns void
language plpgsql as $$
declare v_g public.games;
begin
  select * into v_g from public.games where id = p_game;
  if v_g.pending_from is not null then
    perform private.do_occupy(p_game, v_g.pending_min);
    if private.check_victory(p_game) then return; end if;
  end if;
  perform private.log(p_game, (private.current_player(p_game)).id, 'attack_timeout',
    jsonb_build_object('seconds', private.cfg('fortify_seconds')));
  perform private.do_begin_fortify(p_game);
end $$;

/** Turno scaduto: completa automaticamente quanto lasciato in sospeso e passa la mano */
create or replace function private.force_end(p_game uuid) returns void
language plpgsql as $$
declare v_g public.games; v_cur uuid; v_ts text[]; v_left int; v_i int := 0;
begin
  select * into v_g from public.games where id = p_game;
  v_cur := (private.current_player(p_game)).id;
  select array_agg(territory_id order by territory_id) into v_ts from public.territories where game_id = p_game and owner = v_cur;
  if v_g.phase = 'setup' then
    v_left := v_g.setup_quota - v_g.setup_placed;
  else
    if v_g.pending_from is not null then perform private.do_occupy(p_game, v_g.pending_min); end if;
    v_left := case when v_ts is null then 0 else v_g.reinforcements_left end;
  end if;
  while v_left > 0 loop
    update public.territories set troops = troops + 1
    where game_id = p_game and territory_id = v_ts[(v_i % array_length(v_ts, 1)) + 1];
    v_i := v_i + 1;
    v_left := v_left - 1;
  end loop;
  if v_g.phase = 'setup' then
    update public.players set setup_left = setup_left - (v_g.setup_quota - v_g.setup_placed) where id = v_cur;
    perform private.advance_setup(p_game);
    return;
  end if;
  update public.games set reinforcements_left = 0 where id = p_game;
  if not private.check_victory(p_game) then perform private.end_turn(p_game); end if;
end $$;

-- -------------------------------------------------------------------------------------
-- Bot (stesso algoritmo semplice di src/engine/bot.ts), usa le stesse azioni validate
-- -------------------------------------------------------------------------------------
create or replace function private.bot_frontier(p_game uuid, p_player uuid) returns text
language sql stable as $$
  select t.territory_id from public.territories t
  left join public.player_secrets s on s.player_id = p_player
  join public.map_territories m on m.id = t.territory_id
  where t.game_id = p_game and t.owner = p_player
  order by exists (select 1 from public.map_links l join public.territories e on e.game_id = p_game and e.territory_id = l.b
                   where l.a = t.territory_id and e.owner is distinct from p_player) desc,
           (m.continent_id = any (coalesce(private.objective_continents(s.objective), '{}'))) desc,
           t.troops desc, t.territory_id
  limit 1
$$;

create or replace function private.bot_turn(p_game uuid) returns void
language plpgsql as $$
declare
  v_g public.games; v_me uuid; v_hand int[]; v_best int[]; v_from text; v_to text; v_troops int;
begin
  -- Ogni chiamata compie UNA sola azione: il client le distanzia e le anima una alla volta
  select * into v_g from public.games where id = p_game;
  v_me := (private.current_player(p_game)).id;
  if v_g.phase = 'setup' then
    perform private.do_place(p_game, v_me, private.bot_frontier(p_game, v_me), v_g.setup_quota - v_g.setup_placed);
    return;
  end if;

  if v_g.phase = 'reinforce' then
    select cards into v_hand from public.player_secrets where player_id = v_me;
    select array[a.c, b.c, c.c] into v_best
    from unnest(v_hand) with ordinality a(c, i)
    join unnest(v_hand) with ordinality b(c, j) on j > i
    join unnest(v_hand) with ordinality c(c, k) on k > j
    where private.trade_value(p_game, v_me, array[a.c, b.c, c.c]) is not null
    order by private.trade_value(p_game, v_me, array[a.c, b.c, c.c]) desc limit 1;
    if v_best is not null then
      perform private.do_trade(p_game, v_me, v_best);
    elsif v_g.reinforcements_left > 0 then
      perform private.do_place(p_game, v_me, private.bot_frontier(p_game, v_me), v_g.reinforcements_left);
    else
      perform private.do_begin_attack(p_game);
    end if;
    return;
  end if;

  if v_g.phase = 'attack' then
    if v_g.pending_from is not null then
      select troops into v_troops from public.territories where game_id = p_game and territory_id = v_g.pending_from;
      perform private.occupy_checked(p_game, greatest(v_g.pending_min, (v_troops - 1) - (v_troops - 1) / 3));
      return;
    end if;
    select f.territory_id, e.territory_id into v_from, v_to
    from public.territories f
    join public.map_links l on l.a = f.territory_id
    join public.territories e on e.game_id = p_game and e.territory_id = l.b
    left join public.player_secrets s on s.player_id = v_me
    join public.map_territories m on m.id = e.territory_id
    where f.game_id = p_game and f.owner = v_me and f.troops >= 3 and e.owner is distinct from v_me
      and f.troops::numeric / (e.troops + 1)
          + case when m.continent_id = any (coalesce(private.objective_continents(s.objective), '{}')) then 0.5 else 0 end > 1.4
    order by f.troops::numeric / (e.troops + 1) desc, f.territory_id, e.territory_id limit 1;
    if v_from is null then
      perform private.do_begin_fortify(p_game);
      return;
    end if;
    select troops into v_troops from public.territories where game_id = p_game and territory_id = v_from;
    -- la difesa arriva con una chiamata separata (defend_roll per gli umani, claim_defense per i bot)
    perform private.do_declare(p_game, v_me, v_from, v_to, least(3, v_troops - 1));
    return;
  end if;

  -- spostamento dal territorio interno più forte verso un confinante di frontiera
  select i.territory_id, f.territory_id, i.troops into v_from, v_to, v_troops
  from public.territories i
  join public.map_links l on l.a = i.territory_id
  join public.territories f on f.game_id = p_game and f.territory_id = l.b and f.owner = v_me
  where i.game_id = p_game and i.owner = v_me and i.troops > 1
    and not exists (select 1 from public.map_links x join public.territories y on y.game_id = p_game and y.territory_id = x.b
                    where x.a = i.territory_id and y.owner is distinct from v_me)
    and exists (select 1 from public.map_links x join public.territories y on y.game_id = p_game and y.territory_id = x.b
                where x.a = f.territory_id and y.owner is distinct from v_me)
  order by i.troops desc, i.territory_id, f.territory_id limit 1;
  if v_from is not null then
    perform private.do_fortify(p_game, v_me, v_from, v_to, v_troops - 1);
  else
    perform private.do_end_turn(p_game, v_me);
  end if;
end $$;

create or replace function private.validate_profile(p_name text, p_color text, p_avatar text) returns void
language plpgsql as $$
begin
  if p_name is null or char_length(trim(p_name)) not between 1 and 20 then perform private.fail('BAD_NAME'); end if;
  if p_color is null or lower(p_color) not in ('#d7263d', '#1b6ca8', '#2a9d4b', '#f2b705', '#7b4fb3', '#2b2d42') then
    perform private.fail('BAD_COLOR');
  end if;
  if p_avatar is not null and p_avatar !~ '^[a-z]{0,32}$' then perform private.fail('BAD_AVATAR'); end if;
end $$;

create or replace function private.compact_seats(p_game uuid) returns void
language sql as $$
  update public.players p set seat = x.rn - 1
  from (select id, row_number() over (order by seat) rn from public.players where game_id = p_game) x
  where p.id = x.id
$$;

-- =====================================================================================
--  RPC PUBBLICHE
-- =====================================================================================

create or replace function public.create_game(
  p_name text, p_color text, p_avatar text default '', p_max_rounds int default 0, p_turn_seconds int default 90
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text; v_game uuid; v_player uuid;
begin
  if auth.uid() is null then perform private.fail('NOT_AUTHENTICATED'); end if;
  perform private.validate_profile(p_name, p_color, p_avatar);
  if p_max_rounds is null or not (p_max_rounds = 0 or p_max_rounds between 5 and 40)
     or p_turn_seconds is null or p_turn_seconds not between 30 and 300 then
    perform private.fail('BAD_SETTINGS');
  end if;
  if (select count(*) from public.games where host_user = auth.uid() and status = 'lobby') >= 3 then
    perform private.fail('TOO_MANY_LOBBIES');
  end if;
  loop
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into v_code from generate_series(1, 6);
    exit when not exists (select 1 from public.games where code = v_code);
  end loop;
  insert into public.games (code, host_user, max_rounds, turn_seconds)
  values (v_code, auth.uid(), p_max_rounds, p_turn_seconds) returning id into v_game;
  insert into public.players (game_id, user_id, seat, name, color, avatar)
  values (v_game, auth.uid(), 0, trim(p_name), lower(p_color), coalesce(p_avatar, '')) returning id into v_player;
  perform private.log(v_game, v_player, 'game_created');
  return jsonb_build_object('game_id', v_game, 'code', v_code, 'player_id', v_player);
end $$;

-- Idempotente: se l'utente è già nella partita restituisce i suoi dati (rientro)
create or replace function public.join_game(p_code text, p_name text, p_color text, p_avatar text default '')
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_p public.players; v_n int;
begin
  if auth.uid() is null then perform private.fail('NOT_AUTHENTICATED'); end if;
  select * into v_g from public.games where code = upper(trim(p_code)) for update;
  if not found then perform private.fail('GAME_NOT_FOUND'); end if;
  select * into v_p from public.players where game_id = v_g.id and user_id = auth.uid();
  if found then
    return jsonb_build_object('game_id', v_g.id, 'code', v_g.code, 'player_id', v_p.id, 'rejoined', true);
  end if;
  if v_g.status <> 'lobby' then perform private.fail('GAME_ALREADY_STARTED'); end if;
  if auth.uid() = any (v_g.kicked) then perform private.fail('KICKED'); end if;
  perform private.validate_profile(p_name, p_color, p_avatar);
  select count(*) into v_n from public.players where game_id = v_g.id;
  if v_n >= private.cfg('max_players') then perform private.fail('GAME_FULL'); end if;
  if exists (select 1 from public.players where game_id = v_g.id and color = lower(p_color)) then
    perform private.fail('COLOR_TAKEN');
  end if;
  insert into public.players (game_id, user_id, seat, name, color, avatar)
  values (v_g.id, auth.uid(), v_n, trim(p_name), lower(p_color), coalesce(p_avatar, '')) returning * into v_p;
  perform private.log(v_g.id, v_p.id, 'player_joined', jsonb_build_object('name', v_p.name));
  perform private.touch(v_g.id);
  return jsonb_build_object('game_id', v_g.id, 'code', v_g.code, 'player_id', v_p.id, 'rejoined', false);
end $$;

create or replace function public.leave_lobby(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_next uuid;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  if v_g.status <> 'lobby' then perform private.fail('GAME_ALREADY_STARTED'); end if;
  delete from public.players where id = v_me.id;
  select user_id into v_next from public.players where game_id = p_game_id and not is_bot order by seat limit 1;
  if v_next is null then
    delete from public.games where id = p_game_id; -- restano solo bot (o nessuno)
    return;
  end if;
  perform private.compact_seats(p_game_id);
  if v_g.host_user = auth.uid() then update public.games set host_user = v_next where id = p_game_id; end if;
  perform private.touch(p_game_id);
end $$;

create or replace function public.set_ready(p_game_id uuid, p_ready boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  if v_g.status <> 'lobby' then perform private.fail('GAME_ALREADY_STARTED'); end if;
  update public.players set ready = coalesce(p_ready, false) where id = v_me.id;
  perform private.touch(p_game_id);
end $$;

create or replace function public.add_bot(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_n int; v_color text; v_name text;
begin
  v_g := private.lock_game(p_game_id);
  perform private.me(p_game_id);
  if v_g.host_user <> auth.uid() then perform private.fail('NOT_HOST'); end if;
  if v_g.status <> 'lobby' then perform private.fail('GAME_ALREADY_STARTED'); end if;
  select count(*) into v_n from public.players where game_id = p_game_id;
  if v_n >= private.cfg('max_players') then perform private.fail('GAME_FULL'); end if;
  select c into v_color from unnest(array['#d7263d', '#1b6ca8', '#2a9d4b', '#f2b705', '#7b4fb3', '#2b2d42']) c
  where c not in (select color from public.players where game_id = p_game_id) limit 1;
  select n into v_name from unnest(array['Bot Ammiraglio', 'Bot Generale', 'Bot Stratega', 'Bot Console', 'Bot Maresciallo']) n
  where n not in (select name from public.players where game_id = p_game_id) limit 1;
  insert into public.players (game_id, user_id, is_bot, seat, name, color, avatar, ready)
  values (p_game_id, null, true, v_n, v_name, v_color, 'ingranaggio', true);
  perform private.log(p_game_id, null, 'bot_added', jsonb_build_object('name', v_name));
  perform private.touch(p_game_id);
end $$;

create or replace function public.kick_player(p_game_id uuid, p_player_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_target public.players;
begin
  v_g := private.lock_game(p_game_id);
  perform private.me(p_game_id);
  if v_g.host_user <> auth.uid() then perform private.fail('NOT_HOST'); end if;
  if v_g.status <> 'lobby' then perform private.fail('GAME_ALREADY_STARTED'); end if;
  select * into v_target from public.players where id = p_player_id and game_id = p_game_id;
  if not found or v_target.user_id = v_g.host_user then perform private.fail('BAD_TARGET'); end if;
  delete from public.players where id = v_target.id;
  if not v_target.is_bot then update public.games set kicked = array_append(kicked, v_target.user_id) where id = p_game_id; end if;
  perform private.compact_seats(p_game_id);
  perform private.log(p_game_id, null, 'player_kicked', jsonb_build_object('name', v_target.name));
  perform private.touch(p_game_id);
end $$;

create or replace function public.update_settings(p_game_id uuid, p_max_rounds int, p_turn_seconds int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games;
begin
  v_g := private.lock_game(p_game_id);
  perform private.me(p_game_id);
  if v_g.host_user <> auth.uid() then perform private.fail('NOT_HOST'); end if;
  if v_g.status <> 'lobby' then perform private.fail('GAME_ALREADY_STARTED'); end if;
  if p_max_rounds is null or not (p_max_rounds = 0 or p_max_rounds between 5 and 40)
     or p_turn_seconds is null or p_turn_seconds not between 30 and 300 then
    perform private.fail('BAD_SETTINGS');
  end if;
  if v_g.max_rounds = p_max_rounds and v_g.turn_seconds = p_turn_seconds then return; end if;
  update public.games set max_rounds = p_max_rounds, turn_seconds = p_turn_seconds where id = p_game_id;
  update public.players set ready = is_bot where game_id = p_game_id; -- regole cambiate: ridare il "Pronto"
  perform private.touch(p_game_id);
end $$;

create or replace function public.peek_game(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_member boolean;
begin
  if auth.uid() is null then perform private.fail('NOT_AUTHENTICATED'); end if;
  select * into v_g from public.games where code = upper(trim(p_code));
  if not found then return jsonb_build_object('exists', false); end if;
  v_member := exists (select 1 from public.players where game_id = v_g.id and user_id = auth.uid());
  return jsonb_build_object(
    'exists', true, 'status', v_g.status, 'member', v_member, 'code', v_g.code,
    'gameId', case when v_member then v_g.id end,
    'kicked', auth.uid() = any (v_g.kicked),
    'players', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'color', color, 'avatar', avatar) order by seat)
                         from public.players where game_id = v_g.id), '[]'::jsonb));
end $$;

-- Fotografia coerente della partita in un'unica istruzione. NULL se non sei (più) nella partita.
create or replace function public.get_snapshot(p_game_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'now', clock_timestamp(),
    'game', to_jsonb(g) - 'kicked' - 'host_user',
    'myPlayerId', me.id,
    'hostPlayerId', (select id from public.players where game_id = g.id and user_id = g.host_user),
    'myObjective', s.objective,
    'myTarget', s.target,
    'myCards', coalesce(to_jsonb(s.cards), '[]'::jsonb),
    'deckSize', (select coalesce(array_length(deck, 1), 0) + coalesce(array_length(discard, 1), 0)
                 from public.game_secrets where game_id = g.id),
    'players', (select jsonb_agg((to_jsonb(p) - 'user_id' - 'game_id' - 'joined_at') order by p.seat)
                from public.players p where p.game_id = g.id),
    'territories', coalesce((select jsonb_agg(jsonb_build_object('id', t.territory_id, 'owner', t.owner, 'troops', t.troops))
                             from public.territories t where t.game_id = g.id), '[]'::jsonb),
    'log', coalesce((select jsonb_agg((to_jsonb(l) - 'game_id') order by l.id) from (
              select * from public.game_log where game_id = g.id order by id desc limit 80) l), '[]'::jsonb))
  from public.games g
  join public.players me on me.game_id = g.id and me.user_id = auth.uid()
  left join public.player_secrets s on s.player_id = me.id
  where g.id = p_game_id
$$;

create or replace function public.start_game(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_g public.games; v_n int; v_p record; v_obj text[]; v_tgt uuid[]; v_i int;
begin
  v_g := private.lock_game(p_game_id);
  perform private.me(p_game_id);
  if v_g.host_user <> auth.uid() then perform private.fail('NOT_HOST'); end if;
  if v_g.status <> 'lobby' then perform private.fail('NOT_IN_LOBBY'); end if;
  select count(*) into v_n from public.players where game_id = p_game_id;
  if v_n < private.cfg('min_players') or v_n > private.cfg('max_players') then perform private.fail('PLAYER_COUNT'); end if;
  if exists (select 1 from public.players where game_id = p_game_id and user_id is distinct from v_g.host_user and not ready) then
    perform private.fail('NOT_READY');
  end if;
  update public.games set player_count = v_n where id = p_game_id;

  -- ordine casuale
  update public.players p set seat = x.rn - 1
  from (select id, row_number() over (order by random()) rn from public.players where game_id = p_game_id) x
  where p.id = x.id;

  -- territori a caso, a rotazione dall'ultimo posto; 1 armata ciascuno
  delete from public.territories where game_id = p_game_id;
  insert into public.territories (game_id, territory_id, owner, troops)
  select p_game_id, t.id, pl.id, 1
  from (select id, row_number() over (order by random()) rn from public.map_territories) t
  join public.players pl on pl.game_id = p_game_id and pl.seat = v_n - 1 - ((t.rn - 1) % v_n);
  update public.players p set setup_left = private.cfg('starting_troops_' || v_n) - private.territory_count(p_game_id, p.id)
  where p.game_id = p_game_id;

  -- obiettivi segreti: fissi + un "distruggi" per ogni giocatore, mai contro se stessi
  select array_agg(o order by r), array_agg(t order by r) into v_obj, v_tgt from (
    select o, null::uuid t, random() r from unnest(private.fixed_objectives()) o
    union all
    select 'distruggi', id, random() from public.players where game_id = p_game_id) x;
  for v_p in select * from public.players where game_id = p_game_id order by seat loop
    v_i := 1;
    while v_obj[v_i] is null or v_tgt[v_i] is not distinct from v_p.id loop v_i := v_i + 1; end loop;
    insert into public.player_secrets (player_id, game_id, user_id, objective, target)
    values (v_p.id, p_game_id, v_p.user_id, v_obj[v_i], v_tgt[v_i]);
    v_obj[v_i] := null;
  end loop;

  insert into public.game_secrets (game_id, deck)
  select p_game_id, array_agg(id order by random()) from public.map_cards;

  update public.games set status = 'active', round = 0, phase = 'setup' where id = p_game_id;
  perform private.log(p_game_id, null, 'game_started');
  perform private.begin_setup_turn(p_game_id, 0);
  perform private.touch(p_game_id);
end $$;

create or replace function public.place_troops(p_game_id uuid, p_territory text, p_count int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me public.players;
begin
  perform private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(p_game_id, v_me.id);
  perform private.do_place(p_game_id, v_me.id, p_territory, p_count);
  perform private.touch(p_game_id);
end $$;

create or replace function public.trade_cards(p_game_id uuid, p_cards int[]) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me public.players; v_value int;
begin
  perform private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(p_game_id, v_me.id);
  v_value := private.do_trade(p_game_id, v_me.id, p_cards);
  perform private.touch(p_game_id);
  return v_value;
end $$;

create or replace function public.begin_attack(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me public.players;
begin
  perform private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(p_game_id, v_me.id);
  perform private.do_begin_attack(p_game_id);
  perform private.touch(p_game_id);
end $$;

create or replace function public.attack_roll(p_game_id uuid, p_from text, p_to text, p_dice int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me public.players; v_r jsonb;
begin
  perform private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(p_game_id, v_me.id);
  v_r := private.do_declare(p_game_id, v_me.id, p_from, p_to, p_dice);
  perform private.touch(p_game_id);
  return v_r;
end $$;

-- Solo il difensore, anche se non è il suo turno
create or replace function public.defend_roll(p_game_id uuid, p_dice int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_r jsonb;
begin
  v_g := private.lock_game(p_game_id);
  if v_g.status <> 'active' then perform private.fail('GAME_NOT_ACTIVE'); end if;
  v_me := private.me(p_game_id);
  if v_g.battle_from is null then perform private.fail('NO_BATTLE'); end if;
  if v_g.battle_defender is distinct from v_me.id then perform private.fail('NOT_DEFENDER'); end if;
  if now() > v_g.battle_deadline + interval '3 seconds' then perform private.fail('DEFENSE_EXPIRED'); end if;
  v_r := private.do_resolve(p_game_id, p_dice);
  perform private.touch(p_game_id);
  return v_r;
end $$;

-- Difesa automatica con il massimo dei dadi: per i bot dopo 1 secondo, per gli umani a tempo scaduto.
-- Qualunque membro può chiederla; il server controlla l'orario.
create or replace function public.claim_defense(p_game_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_troops int; v_r jsonb;
begin
  v_g := private.lock_game(p_game_id);
  if v_g.status <> 'active' then perform private.fail('GAME_NOT_ACTIVE'); end if;
  perform private.me(p_game_id);
  if v_g.battle_from is null then perform private.fail('NO_BATTLE'); end if;
  if now() < v_g.battle_deadline then perform private.fail('TOO_EARLY'); end if;
  select troops into v_troops from public.territories where game_id = p_game_id and territory_id = v_g.battle_to;
  v_r := private.do_resolve(p_game_id, least(3, v_troops));
  perform private.touch(p_game_id);
  return v_r;
end $$;

create or replace function public.occupy(p_game_id uuid, p_count int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me public.players;
begin
  perform private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(p_game_id, v_me.id);
  perform private.occupy_checked(p_game_id, p_count);
  perform private.touch(p_game_id);
end $$;

create or replace function public.begin_fortify(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me public.players;
begin
  perform private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(p_game_id, v_me.id);
  perform private.do_begin_fortify(p_game_id);
  perform private.touch(p_game_id);
end $$;

create or replace function public.fortify(p_game_id uuid, p_from text, p_to text, p_count int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me public.players;
begin
  perform private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(p_game_id, v_me.id);
  perform private.do_fortify(p_game_id, v_me.id, p_from, p_to, p_count);
  perform private.touch(p_game_id);
end $$;

create or replace function public.end_turn(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me public.players;
begin
  perform private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(p_game_id, v_me.id);
  perform private.do_end_turn(p_game_id, v_me.id);
  perform private.touch(p_game_id);
end $$;

-- Tempo scaduto: qualunque giocatore umano attivo può reclamarlo (il server verifica l'orario).
-- In combattimento si passa allo spostamento (30 s); nelle altre fasi il turno si chiude da solo.
create or replace function public.claim_timeout(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players;
begin
  v_g := private.lock_game(p_game_id);
  if v_g.status <> 'active' then perform private.fail('GAME_NOT_ACTIVE'); end if;
  v_me := private.me(p_game_id);
  if v_me.eliminated then perform private.fail('NOT_A_PLAYER'); end if;
  if v_g.battle_from is not null then perform private.fail('BATTLE_PENDING'); end if;
  if v_g.turn_deadline is null or now() < v_g.turn_deadline then perform private.fail('TOO_EARLY'); end if;
  if v_g.phase = 'attack' then
    perform private.expire_attack(p_game_id);
  else
    perform private.log(p_game_id, (private.current_player(p_game_id)).id, 'turn_timeout', jsonb_build_object('claimedBy', v_me.id));
    perform private.force_end(p_game_id);
  end if;
  perform private.touch(p_game_id);
end $$;

-- Fa compiere UNA azione al bot di turno. Qualunque membro umano può chiederlo.
create or replace function public.bot_play(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games;
begin
  v_g := private.lock_game(p_game_id);
  perform private.me(p_game_id);
  if v_g.status <> 'active' then perform private.fail('GAME_NOT_ACTIVE'); end if;
  if not (private.current_player(p_game_id)).is_bot then perform private.fail('NOT_A_BOT_TURN'); end if;
  if v_g.battle_from is not null then perform private.fail('BATTLE_PENDING'); end if;
  -- il turno di un bot dura più passi: ogni passo rinnova il tempo
  update public.games set turn_deadline = private.deadline(p_game_id) where id = p_game_id;
  perform private.bot_turn(p_game_id);
  perform private.touch(p_game_id);
end $$;

-- -------------------------------------------------------------------------------------
-- Permessi sulle funzioni
-- -------------------------------------------------------------------------------------
revoke all on all functions in schema private from public;
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_game_member(uuid),
  public.create_game(text, text, text, int, int),
  public.join_game(text, text, text, text),
  public.leave_lobby(uuid),
  public.set_ready(uuid, boolean),
  public.add_bot(uuid),
  public.kick_player(uuid, uuid),
  public.update_settings(uuid, int, int),
  public.peek_game(text),
  public.get_snapshot(uuid),
  public.start_game(uuid),
  public.place_troops(uuid, text, int),
  public.trade_cards(uuid, int[]),
  public.begin_attack(uuid),
  public.attack_roll(uuid, text, text, int),
  public.defend_roll(uuid, int),
  public.claim_defense(uuid),
  public.occupy(uuid, int),
  public.begin_fortify(uuid),
  public.fortify(uuid, text, text, int),
  public.end_turn(uuid),
  public.claim_timeout(uuid),
  public.bot_play(uuid)
to authenticated;

-- -------------------------------------------------------------------------------------
-- Realtime: ogni mutazione incrementa games.version; il client ascolta solo quella riga (RLS applicata)
-- e poi legge lo stato con get_snapshot. Le altre tabelle non sono pubblicate.
-- -------------------------------------------------------------------------------------
do $$
declare v_t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'games') then
    alter publication supabase_realtime add table public.games;
  end if;
  foreach v_t in array array['players', 'territories', 'game_log', 'pacts'] loop
    if exists (select 1 from pg_publication_tables
               where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_t) then
      execute format('alter publication supabase_realtime drop table public.%I', v_t);
    end if;
  end loop;
end $$;
