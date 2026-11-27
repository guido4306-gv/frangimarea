-- =====================================================================================
--  FRANGIMAREA — schema Supabase (Postgres 15+)
--
--  Principi:
--   * Il client NON scrive mai direttamente: nessuna policy INSERT/UPDATE/DELETE.
--     Ogni mutazione passa da funzioni RPC SECURITY DEFINER, transazionali, che
--     bloccano la riga `games` (FOR UPDATE) e validano TUTTE le regole lato server.
--   * Dadi, distribuzione iniziale, mazzo eventi e obiettivi sono generati qui.
--   * Le informazioni nascoste (obiettivi altrui, ordine del mazzo eventi) vivono in
--     tabelle con RLS restrittiva.
--   * Identità: Supabase Anonymous Sign-In (auth.uid()), sessione persistita in
--     localStorage dal client => rientro automatico in partita.
--   * Le regole replicano src/engine (stessi codici d'errore). Vedi GAME_DESIGN.md.
--
--  Esecuzione: incollare l'intero file nel SQL Editor di un progetto Supabase nuovo.
-- =====================================================================================

create schema if not exists private;
revoke all on schema private from public;

-- -------------------------------------------------------------------------------------
-- Mappa statica
-- -------------------------------------------------------------------------------------
create table if not exists public.map_regions (
  id    text primary key,
  name  text not null,
  bonus int  not null check (bonus >= 0)
);

create table if not exists public.map_territories (
  id        text primary key,
  name      text not null,
  region_id text not null references public.map_regions(id),
  special   text check (special in ('faro', 'sorgente', 'bastione', 'cantiere'))
);

-- Ogni collegamento è memorizzato in entrambe le direzioni (a,b) e (b,a)
create table if not exists public.map_links (
  a    text not null references public.map_territories(id),
  b    text not null references public.map_territories(id),
  kind text not null check (kind in ('land', 'sea', 'ford')),
  primary key (a, b)
);

-- @@MAP_SEED_BEGIN@@ (generato da `npm run gen:map-sql`, non modificare a mano)
insert into public.map_regions (id, name, bonus) values
  ('CG', 'Corona Glaciale', 2),
  ('MR', 'Marche di Ruggine', 3),
  ('CF', 'Cuore Fuso', 3),
  ('GP', 'Giardini Pensili', 3),
  ('AV', 'Arcipelago di Vetro', 2),
  ('CS', 'Città Sommerse', 2)
on conflict (id) do update set name = excluded.name, bonus = excluded.bonus;

insert into public.map_territories (id, name, region_id, special) values
  ('cg1', 'Spira Boreale', 'CG', null),
  ('cg2', 'Vallo di Brina', 'CG', null),
  ('cg3', 'Faro di Ultima', 'CG', 'faro'),
  ('cg4', 'Ghiacciaio Nero', 'CG', null),
  ('mr1', 'Porto Cenere', 'MR', 'cantiere'),
  ('mr2', 'Dune Rugginose', 'MR', null),
  ('mr3', 'Forte Ferrovia', 'MR', 'bastione'),
  ('mr4', 'Piana dei Relitti', 'MR', null),
  ('mr5', 'Gola del Vento', 'MR', null),
  ('cf1', 'Caldera Madre', 'CF', 'sorgente'),
  ('cf2', 'Rocca Ossidiana', 'CF', 'bastione'),
  ('cf3', 'Fumarole', 'CF', null),
  ('cf4', 'Crocevia di Lava', 'CF', null),
  ('gp1', 'Serra Grande', 'GP', null),
  ('gp2', 'Foresta di Spore', 'GP', null),
  ('gp3', 'Acquedotto Vivo', 'GP', 'sorgente'),
  ('gp4', 'Terrazze di Giada', 'GP', null),
  ('gp5', 'Delta Verde', 'GP', null),
  ('av1', 'Isola Specchio', 'AV', null),
  ('av2', 'Atollo Prisma', 'AV', 'faro'),
  ('av3', 'Laguna Opale', 'AV', null),
  ('av4', 'Scoglio dei Naufraghi', 'AV', null),
  ('cs1', 'Cupola Abissale', 'CS', 'sorgente'),
  ('cs2', 'Torri Annegate', 'CS', null),
  ('cs3', 'Fossa Nera', 'CS', null),
  ('cs4', 'Porto Leviatano', 'CS', 'cantiere')
on conflict (id) do update set name = excluded.name, region_id = excluded.region_id, special = excluded.special;

delete from public.map_links;

insert into public.map_links (a, b, kind) values
  ('cg1', 'cg2', 'land'),
  ('cg2', 'cg1', 'land'),
  ('cg1', 'cg3', 'land'),
  ('cg3', 'cg1', 'land'),
  ('cg2', 'cg3', 'land'),
  ('cg3', 'cg2', 'land'),
  ('cg2', 'cg4', 'land'),
  ('cg4', 'cg2', 'land'),
  ('cg3', 'cg4', 'land'),
  ('cg4', 'cg3', 'land'),
  ('mr1', 'mr2', 'land'),
  ('mr2', 'mr1', 'land'),
  ('mr1', 'mr5', 'land'),
  ('mr5', 'mr1', 'land'),
  ('mr2', 'mr5', 'land'),
  ('mr5', 'mr2', 'land'),
  ('mr2', 'mr3', 'land'),
  ('mr3', 'mr2', 'land'),
  ('mr2', 'mr4', 'land'),
  ('mr4', 'mr2', 'land'),
  ('mr3', 'mr4', 'land'),
  ('mr4', 'mr3', 'land'),
  ('mr3', 'mr5', 'land'),
  ('mr5', 'mr3', 'land'),
  ('cf1', 'cf2', 'land'),
  ('cf2', 'cf1', 'land'),
  ('cf1', 'cf3', 'land'),
  ('cf3', 'cf1', 'land'),
  ('cf1', 'cf4', 'land'),
  ('cf4', 'cf1', 'land'),
  ('cf2', 'cf3', 'land'),
  ('cf3', 'cf2', 'land'),
  ('cf2', 'cf4', 'land'),
  ('cf4', 'cf2', 'land'),
  ('gp1', 'gp2', 'land'),
  ('gp2', 'gp1', 'land'),
  ('gp1', 'gp3', 'land'),
  ('gp3', 'gp1', 'land'),
  ('gp2', 'gp3', 'land'),
  ('gp3', 'gp2', 'land'),
  ('gp2', 'gp5', 'land'),
  ('gp5', 'gp2', 'land'),
  ('gp3', 'gp4', 'land'),
  ('gp4', 'gp3', 'land'),
  ('gp3', 'gp5', 'land'),
  ('gp5', 'gp3', 'land'),
  ('gp4', 'gp5', 'land'),
  ('gp5', 'gp4', 'land'),
  ('av1', 'av2', 'land'),
  ('av2', 'av1', 'land'),
  ('av2', 'av3', 'land'),
  ('av3', 'av2', 'land'),
  ('av1', 'av3', 'sea'),
  ('av3', 'av1', 'sea'),
  ('av2', 'av4', 'sea'),
  ('av4', 'av2', 'sea'),
  ('av3', 'av4', 'sea'),
  ('av4', 'av3', 'sea'),
  ('cs1', 'cs2', 'land'),
  ('cs2', 'cs1', 'land'),
  ('cs2', 'cs3', 'land'),
  ('cs3', 'cs2', 'land'),
  ('cs3', 'cs4', 'land'),
  ('cs4', 'cs3', 'land'),
  ('cs4', 'cs1', 'land'),
  ('cs1', 'cs4', 'land'),
  ('cs1', 'cs3', 'land'),
  ('cs3', 'cs1', 'land'),
  ('cg2', 'mr5', 'land'),
  ('mr5', 'cg2', 'land'),
  ('cg4', 'gp1', 'land'),
  ('gp1', 'cg4', 'land'),
  ('mr3', 'cf2', 'land'),
  ('cf2', 'mr3', 'land'),
  ('cf3', 'gp1', 'land'),
  ('gp1', 'cf3', 'land'),
  ('cf3', 'gp2', 'land'),
  ('gp2', 'cf3', 'land'),
  ('cf4', 'gp5', 'land'),
  ('gp5', 'cf4', 'land'),
  ('gp5', 'cs2', 'land'),
  ('cs2', 'gp5', 'land'),
  ('cg1', 'mr1', 'sea'),
  ('mr1', 'cg1', 'sea'),
  ('mr4', 'av1', 'sea'),
  ('av1', 'mr4', 'sea'),
  ('cf4', 'av3', 'sea'),
  ('av3', 'cf4', 'sea'),
  ('gp4', 'cs1', 'sea'),
  ('cs1', 'gp4', 'sea'),
  ('av4', 'cs3', 'sea'),
  ('cs3', 'av4', 'sea'),
  ('cs4', 'mr1', 'sea'),
  ('mr1', 'cs4', 'sea'),
  ('cg3', 'av2', 'sea'),
  ('av2', 'cg3', 'sea'),
  ('cg4', 'cf3', 'ford'),
  ('cf3', 'cg4', 'ford'),
  ('mr4', 'cf4', 'ford'),
  ('cf4', 'mr4', 'ford'),
  ('av4', 'cs4', 'ford'),
  ('cs4', 'av4', 'ford');
-- @@MAP_SEED_END@@

-- -------------------------------------------------------------------------------------
-- Costanti di bilanciamento (specchio di src/engine/constants.ts)
-- -------------------------------------------------------------------------------------
create or replace function private.cfg(k text) returns int
language sql immutable as $$
  select case k
    when 'min_players' then 2
    when 'max_players' then 6
    when 'starting_energy_base' then 2
    when 'energy_cap' then 10
    when 'energy_base_income' then 1
    when 'pact_energy_bonus' then 1
    when 'resistance_troops' then 2
    when 'resistance_energy' then 1
    when 'conquest_energy_bonus' then 1
    when 'cantiere_troops' then 1
    when 'min_reinforcements' then 3
    when 'pact_duration_rounds' then 2
    when 'pact_cooldown_rounds' then 2
    when 'betrayal_energy_penalty' then 3
    when 'betrayal_compensation' then 2
    when 'traitor_rounds' then 2
    when 'first_landing_max_players' then 2
    when 'objective_min_round' then 2
    when 'prestige_start_round' then 2
    when 'mobilitazione_troops' then 2
    when 'cost_mobilitazione' then 3
    when 'cost_artiglieria' then 2
    when 'cost_fortificazione' then 2
    when 'cost_rotta_segreta' then 2
    when 'starting_troops_2' then 26
    when 'starting_troops_3' then 21
    when 'starting_troops_4' then 18
    when 'starting_troops_5' then 15
    when 'starting_troops_6' then 13
    when 'expansion_target_2' then 18
    when 'expansion_target_3' then 16
    when 'expansion_target_4' then 15
    when 'expansion_target_5' then 14
    when 'expansion_target_6' then 13
    when 'seat_bonus_2_1' then 3
    when 'seat_bonus_3_1' then 1
    when 'seat_bonus_3_2' then 2
    else null
  end
$$;

create or replace function private.event_deck() returns text[]
language sql immutable as $$
  select array['alta_marea','alta_marea','bassa_marea','bassa_marea','corrente_abbondante',
               'blackout','nebbia','leva_di_massa','rivolta','mercato_nero','calma']::text[]
$$;

create or replace function private.objective_ids() returns text[]
language sql immutable as $$
  select array['signore_del_nord','fuoco_e_linfa','talassocrazia','via_del_ferro','muraglia_verde',
               'corona_di_corallo','custode_sorgenti','fari_e_bastioni','espansione']::text[]
$$;

-- -------------------------------------------------------------------------------------
-- Tabelle di gioco
-- -------------------------------------------------------------------------------------
create table if not exists public.games (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique,
  status               text not null default 'lobby' check (status in ('lobby', 'active', 'finished')),
  host_user            uuid not null,
  player_count         int  not null default 0,
  max_rounds           int  not null default 12 check (max_rounds between 4 and 30),
  turn_seconds         int  not null default 90 check (turn_seconds between 20 and 600),
  round                int  not null default 0,
  current_seat         int  not null default 0,
  phase                text not null default 'reinforce' check (phase in ('reinforce', 'attack', 'fortify')),
  event                text not null default 'calma',
  reinforcements_left  int  not null default 0,
  protocols_used       text[] not null default '{}',
  conquest_bonus_taken boolean not null default false,
  secret_route         boolean not null default false,
  betrayed_player      uuid,
  pending_from         text,
  pending_to           text,
  pending_min          int,
  turn_deadline        timestamptz,
  last_battle          jsonb,
  winner_player        uuid,
  win_reason           text check (win_reason in ('objective', 'elimination', 'score')),
  version              bigint not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- Informazioni nascoste a tutti i client (nessuna policy di lettura)
create table if not exists public.game_secrets (
  game_id     uuid primary key references public.games(id) on delete cascade,
  event_deck  text[] not null,
  event_index int not null default 0
);

create table if not exists public.players (
  id                  uuid primary key default gen_random_uuid(),
  game_id             uuid not null references public.games(id) on delete cascade,
  user_id             uuid not null,
  seat                int  not null,
  name                text not null check (char_length(name) between 1 and 20),
  color               text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  avatar              text not null default '' check (char_length(avatar) <= 32),
  energy              int  not null default 0 check (energy >= 0),
  eliminated          boolean not null default false,
  ultimatum           boolean not null default false,
  revealed_objective  text,
  prestige            int  not null default 0,
  traitor_until_round int  not null default 0,
  joined_at           timestamptz not null default now(),
  unique (game_id, user_id),
  unique (game_id, color)
);
create index if not exists players_user_idx on public.players(user_id);

-- Stato "Pronto" in lobby ed elenco degli utenti espulsi
alter table public.players add column if not exists ready boolean not null default false;
alter table public.games add column if not exists kicked uuid[] not null default '{}';

create table if not exists public.player_secrets (
  player_id uuid primary key references public.players(id) on delete cascade,
  game_id   uuid not null references public.games(id) on delete cascade,
  user_id   uuid not null,
  objective text not null
);

create table if not exists public.territories (
  game_id      uuid not null references public.games(id) on delete cascade,
  territory_id text not null references public.map_territories(id),
  owner        uuid references public.players(id) on delete set null,
  troops       int  not null default 0 check (troops >= 0),
  fortified    boolean not null default false,
  primary key (game_id, territory_id)
);
create index if not exists territories_owner_idx on public.territories(game_id, owner);

create table if not exists public.pacts (
  id                  uuid primary key default gen_random_uuid(),
  game_id             uuid not null references public.games(id) on delete cascade,
  a                   uuid not null references public.players(id) on delete cascade,
  b                   uuid not null references public.players(id) on delete cascade,
  proposed_by         uuid not null references public.players(id) on delete cascade,
  status              text not null check (status in ('proposed', 'active', 'ended', 'declined')),
  created_round       int  not null,
  expires_after_round int  not null default 0,
  ended_round         int,
  created_at          timestamptz not null default now()
);
create index if not exists pacts_game_idx on public.pacts(game_id, status);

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
-- Row Level Security: sola lettura per i membri, nessuna scrittura diretta
-- -------------------------------------------------------------------------------------
create or replace function public.is_game_member(p_game uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.players where game_id = p_game and user_id = auth.uid())
$$;

alter table public.map_regions     enable row level security;
alter table public.map_territories enable row level security;
alter table public.map_links       enable row level security;
alter table public.games           enable row level security;
alter table public.game_secrets    enable row level security;
alter table public.players         enable row level security;
alter table public.player_secrets  enable row level security;
alter table public.territories     enable row level security;
alter table public.pacts           enable row level security;
alter table public.game_log        enable row level security;

drop policy if exists map_regions_read on public.map_regions;
create policy map_regions_read on public.map_regions for select using (true);
drop policy if exists map_territories_read on public.map_territories;
create policy map_territories_read on public.map_territories for select using (true);
drop policy if exists map_links_read on public.map_links;
create policy map_links_read on public.map_links for select using (true);

drop policy if exists games_read on public.games;
create policy games_read on public.games for select to authenticated using (public.is_game_member(id));
drop policy if exists players_read on public.players;
create policy players_read on public.players for select to authenticated using (public.is_game_member(game_id));
drop policy if exists territories_read on public.territories;
create policy territories_read on public.territories for select to authenticated using (public.is_game_member(game_id));
drop policy if exists pacts_read on public.pacts;
create policy pacts_read on public.pacts for select to authenticated using (public.is_game_member(game_id));
drop policy if exists game_log_read on public.game_log;
create policy game_log_read on public.game_log for select to authenticated using (public.is_game_member(game_id));
drop policy if exists player_secrets_read on public.player_secrets;
create policy player_secrets_read on public.player_secrets for select to authenticated using (user_id = auth.uid());
-- game_secrets: nessuna policy => invisibile a tutti i client

revoke all on public.map_regions, public.map_territories, public.map_links, public.games, public.game_secrets,
  public.players, public.player_secrets, public.territories, public.pacts, public.game_log from anon, authenticated;
grant select on public.map_regions, public.map_territories, public.map_links to anon, authenticated;
grant select on public.games, public.players, public.player_secrets, public.territories, public.pacts, public.game_log
  to authenticated;

-- -------------------------------------------------------------------------------------
-- Helper privati (schema `private`, non esposto da PostgREST)
-- -------------------------------------------------------------------------------------
create or replace function private.fail(p_code text) returns void
language plpgsql as $$
begin
  raise exception using message = p_code, errcode = 'P0001';
end $$;

create or replace function private.die() returns int
language sql volatile as $$ select 1 + floor(random() * 6)::int $$;

create or replace function private.cap_energy(p int) returns int
language sql immutable as $$ select greatest(0, least(private.cfg('energy_cap'), p)) $$;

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

create or replace function private.assert_turn(p_g public.games, p_me public.players) returns void
language plpgsql as $$
begin
  if p_g.status <> 'active' then perform private.fail('GAME_NOT_ACTIVE'); end if;
  if p_me.eliminated or p_me.seat <> p_g.current_seat then perform private.fail('NOT_YOUR_TURN'); end if;
  -- il timer è imposto dal server (5 s di tolleranza per la latenza): dopo, vale solo claim_timeout
  if p_g.turn_deadline is not null and now() > p_g.turn_deadline + interval '5 seconds' then
    perform private.fail('TURN_EXPIRED');
  end if;
end $$;

create or replace function private.current_player_id(p_game uuid) returns uuid
language sql stable as $$
  select p.id from public.players p join public.games g on g.id = p.game_id
  where g.id = p_game and p.seat = g.current_seat
$$;

create or replace function private.territory_count(p_game uuid, p_player uuid) returns int
language sql stable as $$
  select count(*)::int from public.territories where game_id = p_game and owner = p_player
$$;

create or replace function private.owns_special(p_game uuid, p_player uuid, p_special text) returns int
language sql stable as $$
  select count(*)::int from public.territories t join public.map_territories m on m.id = t.territory_id
  where t.game_id = p_game and t.owner = p_player and m.special = p_special
$$;

create or replace function private.controlled_regions(p_game uuid, p_player uuid)
returns table (region_id text, bonus int)
language sql stable as $$
  select r.id, r.bonus from public.map_regions r
  where not exists (
    select 1 from public.map_territories m
    join public.territories t on t.territory_id = m.id and t.game_id = p_game
    where m.region_id = r.id and t.owner is distinct from p_player
  )
$$;

create or replace function private.owns_regions(p_game uuid, p_player uuid, p_regions text[]) returns boolean
language sql stable as $$
  select not exists (
    select 1 from public.map_territories m
    join public.territories t on t.territory_id = m.id and t.game_id = p_game
    where m.region_id = any (p_regions) and t.owner is distinct from p_player
  )
$$;

create or replace function private.max_alive_territories(p_game uuid) returns int
language sql stable as $$
  select coalesce(max(c), 0)::int from (
    select count(t.territory_id) c from public.players p
    left join public.territories t on t.owner = p.id and t.game_id = p_game
    where p.game_id = p_game and not p.eliminated group by p.id
  ) x
$$;

create or replace function private.has_resistance(p_game uuid, p_player uuid) returns boolean
language sql stable as $$
  select private.territory_count(p_game, p_player) * 2 <= private.max_alive_territories(p_game)
$$;

create or replace function private.is_territory_leader(p_game uuid, p_player uuid) returns boolean
language sql stable as $$
  select private.territory_count(p_game, p_player) = private.max_alive_territories(p_game)
$$;

create or replace function private.active_pact(p_game uuid, p_player uuid) returns public.pacts
language sql stable as $$
  select * from public.pacts
  where game_id = p_game and status = 'active' and (a = p_player or b = p_player) limit 1
$$;

create or replace function private.are_partners(p_game uuid, p_x uuid, p_y uuid) returns boolean
language sql stable as $$
  select exists (select 1 from public.pacts where game_id = p_game and status = 'active'
    and ((a = p_x and b = p_y) or (a = p_y and b = p_x)))
$$;

create or replace function private.reinforcements(p_game uuid, p_player uuid) returns int
language plpgsql stable as $$
declare
  v_event text; v_t int; v_base int; v_regions int; v_cant int; v_res int; v_ev int := 0;
begin
  select event into v_event from public.games where id = p_game;
  v_t := private.territory_count(p_game, p_player);
  v_base := greatest(private.cfg('min_reinforcements'), v_t / 3);
  select coalesce(sum(bonus), 0) into v_regions from private.controlled_regions(p_game, p_player);
  v_cant := private.owns_special(p_game, p_player, 'cantiere') * private.cfg('cantiere_troops');
  v_res := case when private.has_resistance(p_game, p_player) then private.cfg('resistance_troops') else 0 end;
  if v_event = 'leva_di_massa' then v_ev := v_ev + 2; end if;
  if v_event = 'rivolta' and private.is_territory_leader(p_game, p_player) then v_ev := v_ev - 2; end if;
  return greatest(private.cfg('min_reinforcements'), v_base + v_regions + v_cant + v_res + v_ev);
end $$;

create or replace function private.energy_income(p_game uuid, p_player uuid) returns int
language plpgsql stable as $$
declare v_event text; v_income int;
begin
  select event into v_event from public.games where id = p_game;
  if v_event = 'blackout' then return 0; end if;
  v_income := private.cfg('energy_base_income') + private.owns_special(p_game, p_player, 'sorgente');
  if (private.active_pact(p_game, p_player)).id is not null then v_income := v_income + private.cfg('pact_energy_bonus'); end if;
  if private.has_resistance(p_game, p_player) then v_income := v_income + private.cfg('resistance_energy'); end if;
  if v_event = 'corrente_abbondante' then v_income := v_income + 2; end if;
  return v_income;
end $$;

create or replace function private.protocol_cost(p_game uuid, p_protocol text) returns int
language sql stable as $$
  select case when g.event = 'mercato_nero' then greatest(1, private.cfg('cost_' || p_protocol) - 1)
              else private.cfg('cost_' || p_protocol) end
  from public.games g where g.id = p_game
$$;

-- Un collegamento di tipo p_kind è percorribile da p_player adesso?
create or replace function private.link_open(p_game uuid, p_player uuid, p_kind text) returns boolean
language plpgsql stable as $$
declare v_g public.games;
begin
  if p_kind = 'land' then return true; end if;
  select * into v_g from public.games where id = p_game;
  if v_g.secret_route and p_player = private.current_player_id(p_game) then return true; end if;
  if p_kind = 'sea' then
    return v_g.event <> 'alta_marea' or private.owns_special(p_game, p_player, 'faro') > 0;
  end if;
  return v_g.event = 'bassa_marea';
end $$;

-- BFS (CTE ricorsiva) attraverso soli territori propri e collegamenti aperti
create or replace function private.connected_own(p_game uuid, p_player uuid, p_from text, p_to text) returns boolean
language sql stable as $$
  with recursive reach(t) as (
    select p_from
    where exists (select 1 from public.territories where game_id = p_game and territory_id = p_from and owner = p_player)
    union
    select l.b from reach r
    join public.map_links l on l.a = r.t
    join public.territories tt on tt.game_id = p_game and tt.territory_id = l.b and tt.owner = p_player
    where private.link_open(p_game, p_player, l.kind)
  )
  select exists (select 1 from reach where t = p_to)
$$;

create or replace function private.score(p_game uuid, p_player uuid) returns int
language sql stable as $$
  select private.territory_count(p_game, p_player)
       + 2 * (select count(*)::int from private.controlled_regions(p_game, p_player))
       + (select count(*)::int from public.territories t join public.map_territories m on m.id = t.territory_id
          where t.game_id = p_game and t.owner = p_player and m.special is not null)
$$;

create or replace function private.total_troops(p_game uuid, p_player uuid) returns int
language sql stable as $$
  select coalesce(sum(troops), 0)::int from public.territories where game_id = p_game and owner = p_player
$$;

create or replace function private.objective_met(p_game uuid, p_player uuid, p_objective text) returns boolean
language plpgsql stable as $$
declare v_n int;
begin
  case p_objective
    when 'signore_del_nord'  then return private.owns_regions(p_game, p_player, array['CG','MR']);
    when 'fuoco_e_linfa'     then return private.owns_regions(p_game, p_player, array['CF','GP']);
    when 'talassocrazia'     then return private.owns_regions(p_game, p_player, array['AV','CS']);
    when 'via_del_ferro'     then return private.owns_regions(p_game, p_player, array['MR','CF']);
    when 'muraglia_verde'    then return private.owns_regions(p_game, p_player, array['CG','GP']);
    when 'corona_di_corallo' then return private.owns_regions(p_game, p_player, array['GP','CS']);
    when 'custode_sorgenti'  then
      return private.owns_special(p_game, p_player, 'sorgente') >= 3 and private.owns_special(p_game, p_player, 'cantiere') >= 1;
    when 'fari_e_bastioni'   then
      return private.owns_special(p_game, p_player, 'faro') >= 2 and private.owns_special(p_game, p_player, 'bastione') >= 2;
    when 'espansione' then
      select player_count into v_n from public.games where id = p_game;
      return (select count(*) from public.territories where game_id = p_game and owner = p_player and troops >= 2)
             >= private.cfg('expansion_target_' || v_n);
    else return false;
  end case;
end $$;

create or replace function private.finish(p_game uuid, p_player uuid, p_reason text) returns void
language plpgsql as $$
begin
  update public.games set status = 'finished', winner_player = p_player, win_reason = p_reason, turn_deadline = null
  where id = p_game;
  -- a fine partita tutti gli obiettivi diventano pubblici
  update public.players p set revealed_objective = s.objective
  from public.player_secrets s where s.player_id = p.id and p.game_id = p_game;
  perform private.log(p_game, p_player, 'game_won', jsonb_build_object('reason', p_reason));
end $$;

create or replace function private.begin_turn(p_game uuid, p_seat int) returns void
language plpgsql as $$
declare
  v_g public.games; v_p public.players; v_obj text; v_gained int; v_income int; v_reinf int;
begin
  update public.games set current_seat = p_seat,
    protocols_used = '{}', conquest_bonus_taken = false, secret_route = false, betrayed_player = null,
    pending_from = null, pending_to = null, pending_min = null, reinforcements_left = 0
  where id = p_game returning * into v_g;
  select * into v_p from public.players where game_id = p_game and seat = p_seat;
  update public.territories set fortified = false where game_id = p_game and owner = v_p.id;

  -- Ultimatum: l'obiettivo dichiarato va mantenuto per un giro completo
  if v_p.ultimatum then
    select objective into v_obj from public.player_secrets where player_id = v_p.id;
    if private.objective_met(p_game, v_p.id, v_obj) then
      perform private.finish(p_game, v_p.id, 'objective');
      return;
    end if;
    update public.players set ultimatum = false where id = v_p.id;
    perform private.log(p_game, v_p.id, 'ultimatum_failed', jsonb_build_object('objective', v_obj));
  end if;

  if v_g.round >= private.cfg('prestige_start_round') then
    v_gained := private.score(p_game, v_p.id);
    update public.players set prestige = prestige + v_gained where id = v_p.id;
    perform private.log(p_game, v_p.id, 'prestige', jsonb_build_object('gained', v_gained));
  end if;

  v_income := private.energy_income(p_game, v_p.id);
  update public.players set energy = private.cap_energy(energy + v_income) where id = v_p.id;
  v_reinf := private.reinforcements(p_game, v_p.id);
  update public.games set reinforcements_left = v_reinf, phase = 'reinforce',
    turn_deadline = now() + make_interval(secs => turn_seconds)
  where id = p_game;
  perform private.log(p_game, v_p.id, 'turn_started', jsonb_build_object('reinforcements', v_reinf, 'energy', v_income));
end $$;

create or replace function private.start_round(p_game uuid) returns void
language plpgsql as $$
declare v_round int; v_event text;
begin
  update public.games set round = round + 1 where id = p_game returning round into v_round;
  select event_deck[(event_index % array_length(event_deck, 1)) + 1] into v_event
  from public.game_secrets where game_id = p_game;
  update public.game_secrets set event_index = event_index + 1 where game_id = p_game;
  update public.games set event = v_event where id = p_game;
  update public.pacts set status = 'ended', ended_round = v_round - 1
  where game_id = p_game and status = 'active' and expires_after_round < v_round;
  update public.pacts set status = 'declined'
  where game_id = p_game and status = 'proposed' and created_round < v_round;
  perform private.log(p_game, null, 'round_started', jsonb_build_object('event', v_event));
end $$;

create or replace function private.advance_turn(p_game uuid) returns void
language plpgsql as $$
declare
  v_g public.games; v_me public.players; v_obj text; v_next int; v_wrapped boolean := false; v_holder uuid;
begin
  select * into v_g from public.games where id = p_game;
  select * into v_me from public.players where game_id = p_game and seat = v_g.current_seat;
  select objective into v_obj from public.player_secrets where player_id = v_me.id;
  if not v_me.ultimatum and v_g.round >= private.cfg('objective_min_round')
     and private.objective_met(p_game, v_me.id, v_obj) then
    update public.players set ultimatum = true, revealed_objective = v_obj where id = v_me.id;
    perform private.log(p_game, v_me.id, 'ultimatum', jsonb_build_object('objective', v_obj));
  end if;

  v_next := v_g.current_seat;
  loop
    v_next := (v_next + 1) % v_g.player_count;
    if v_next = 0 then v_wrapped := true; end if;
    exit when not (select eliminated from public.players where game_id = p_game and seat = v_next);
  end loop;

  if v_wrapped then
    if v_g.round >= v_g.max_rounds then
      select p.id into v_holder from public.players p join public.player_secrets s on s.player_id = p.id
      where p.game_id = p_game and not p.eliminated and p.ultimatum
        and private.objective_met(p_game, p.id, s.objective)
      order by p.seat limit 1;
      if v_holder is not null then
        perform private.finish(p_game, v_holder, 'objective');
      else
        select p.id into v_holder from public.players p where p.game_id = p_game and not p.eliminated
        order by p.prestige desc, private.score(p_game, p.id) desc, private.total_troops(p_game, p.id) desc, p.seat desc
        limit 1;
        perform private.finish(p_game, v_holder, 'score');
      end if;
      return;
    end if;
    perform private.start_round(p_game);
  end if;
  perform private.begin_turn(p_game, v_next);
end $$;

create or replace function private.eliminate(p_game uuid, p_loser uuid, p_winner uuid) returns void
language plpgsql as $$
declare v_e int; v_round int;
begin
  select round into v_round from public.games where id = p_game;
  update public.players set eliminated = true, ultimatum = false where id = p_loser returning energy into v_e;
  update public.players set energy = private.cap_energy(energy + v_e / 2) where id = p_winner;
  update public.players set energy = 0 where id = p_loser;
  update public.pacts set status = case status when 'active' then 'ended' else 'declined' end, ended_round = v_round
  where game_id = p_game and status in ('active', 'proposed') and (a = p_loser or b = p_loser);
  perform private.log(p_game, p_winner, 'player_eliminated', jsonb_build_object('player', p_loser));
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

create or replace function private.validate_profile(p_name text, p_color text, p_avatar text) returns void
language plpgsql as $$
begin
  if p_name is null or char_length(trim(p_name)) not between 1 and 20 then perform private.fail('BAD_NAME'); end if;
  if p_color is null or p_color !~ '^#[0-9a-fA-F]{6}$' then perform private.fail('BAD_COLOR'); end if;
  if p_avatar is not null and p_avatar !~ '^[a-z]{0,32}$' then perform private.fail('BAD_AVATAR'); end if;
end $$;

create or replace function private.compact_seats(p_game uuid) returns void
language sql as $$
  update public.players p set seat = x.rn - 1
  from (select id, row_number() over (order by seat) rn from public.players where game_id = p_game) x
  where p.id = x.id
$$;

-- =====================================================================================
--  RPC PUBBLICHE (chiamate dal client con supabase.rpc)
-- =====================================================================================

create or replace function public.create_game(
  p_name text, p_color text, p_avatar text default '', p_max_rounds int default 12, p_turn_seconds int default 90
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text; v_game uuid; v_player uuid;
begin
  if auth.uid() is null then perform private.fail('NOT_AUTHENTICATED'); end if;
  perform private.validate_profile(p_name, p_color, p_avatar);
  if p_max_rounds not between 6 and 20 then perform private.fail('BAD_SETTINGS'); end if;
  if p_turn_seconds not between 30 and 300 then perform private.fail('BAD_SETTINGS'); end if;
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
declare v_g public.games; v_me public.players;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  if v_g.status <> 'lobby' then perform private.fail('GAME_ALREADY_STARTED'); end if;
  delete from public.players where id = v_me.id;
  if not exists (select 1 from public.players where game_id = p_game_id) then
    delete from public.games where id = p_game_id;
    return;
  end if;
  -- ricompatta i seat e passa l'host se necessario
  perform private.compact_seats(p_game_id);
  if v_g.host_user = auth.uid() then
    update public.games set host_user = (select user_id from public.players where game_id = p_game_id and seat = 0)
    where id = p_game_id;
  end if;
  perform private.touch(p_game_id);
end $$;

-- -------------------------------------------------------------------------------------
-- Lobby: pronto, espulsione, impostazioni
-- -------------------------------------------------------------------------------------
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
  update public.games set kicked = array_append(kicked, v_target.user_id) where id = p_game_id;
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
  if p_max_rounds is null or p_max_rounds not between 6 and 20 then perform private.fail('BAD_SETTINGS'); end if;
  if p_turn_seconds is null or p_turn_seconds not between 30 and 300 then perform private.fail('BAD_SETTINGS'); end if;
  if v_g.max_rounds = p_max_rounds and v_g.turn_seconds = p_turn_seconds then return; end if;
  update public.games set max_rounds = p_max_rounds, turn_seconds = p_turn_seconds where id = p_game_id;
  -- le regole sono cambiate: tutti devono ridare il "Pronto"
  update public.players set ready = false where game_id = p_game_id;
  perform private.touch(p_game_id);
end $$;

-- -------------------------------------------------------------------------------------
-- Lettura: anteprima della stanza e fotografia atomica della partita
-- -------------------------------------------------------------------------------------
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

-- Una sola istruzione => stato coerente anche mentre altri giocano. NULL se non sei (più) nella partita.
create or replace function public.get_snapshot(p_game_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'now', clock_timestamp(),
    'game', to_jsonb(g) - 'kicked' - 'host_user',
    'myPlayerId', me.id,
    'hostPlayerId', (select id from public.players where game_id = g.id and user_id = g.host_user),
    'myObjective', (select objective from public.player_secrets where player_id = me.id),
    'players', (select jsonb_agg((to_jsonb(p) - 'user_id' - 'game_id' - 'joined_at') order by p.seat)
                from public.players p where p.game_id = g.id),
    'territories', coalesce((select jsonb_agg(jsonb_build_object('id', t.territory_id, 'owner', t.owner,
                    'troops', t.troops, 'fortified', t.fortified)) from public.territories t where t.game_id = g.id), '[]'::jsonb),
    'pacts', coalesce((select jsonb_agg((to_jsonb(k) - 'game_id') order by k.created_at)
                       from public.pacts k where k.game_id = g.id), '[]'::jsonb),
    'log', coalesce((select jsonb_agg((to_jsonb(l) - 'game_id') order by l.id) from (
              select * from public.game_log where game_id = g.id order by id desc limit 80) l), '[]'::jsonb))
  from public.games g
  join public.players me on me.game_id = g.id and me.user_id = auth.uid()
  where g.id = p_game_id
$$;

create or replace function public.start_game(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_g public.games; v_n int; v_attempt int := 0; v_p record; v_remaining int; v_objs text[];
begin
  v_g := private.lock_game(p_game_id);
  perform private.me(p_game_id);
  if v_g.host_user <> auth.uid() then perform private.fail('NOT_HOST'); end if;
  if v_g.status <> 'lobby' then perform private.fail('NOT_IN_LOBBY'); end if;
  select count(*) into v_n from public.players where game_id = p_game_id;
  if v_n < private.cfg('min_players') or v_n > private.cfg('max_players') then perform private.fail('PLAYER_COUNT'); end if;
  if exists (select 1 from public.players where game_id = p_game_id and user_id <> v_g.host_user and not ready) then
    perform private.fail('NOT_READY');
  end if;
  update public.games set player_count = v_n where id = p_game_id;

  -- ordine di turno casuale
  update public.players p set seat = x.rn - 1
  from (select id, row_number() over (order by random()) rn from public.players where game_id = p_game_id) x
  where p.id = x.id;

  -- distribuzione a rotazione partendo dall'ultimo seat; nessuna regione completa
  loop
    v_attempt := v_attempt + 1;
    delete from public.territories where game_id = p_game_id;
    insert into public.territories (game_id, territory_id, owner, troops)
    select p_game_id, t.id, pl.id, 1
    from (select id, row_number() over (order by random()) rn from public.map_territories) t
    join public.players pl on pl.game_id = p_game_id and pl.seat = v_n - 1 - ((t.rn - 1) % v_n);
    exit when v_attempt > 100 or not exists (
      select 1 from public.map_regions r
      where (select count(distinct tt.owner) from public.territories tt
             join public.map_territories m on m.id = tt.territory_id
             where tt.game_id = p_game_id and m.region_id = r.id) = 1
    );
  end loop;

  for v_p in select * from public.players where game_id = p_game_id loop
    v_remaining := private.cfg('starting_troops_' || v_n)
                 + coalesce(private.cfg('seat_bonus_' || v_n || '_' || v_p.seat), 0)
                 - private.territory_count(p_game_id, v_p.id);
    for i in 1..v_remaining loop
      update public.territories set troops = troops + 1
      where game_id = p_game_id and territory_id = (
        select territory_id from public.territories where game_id = p_game_id and owner = v_p.id
        order by random() limit 1);
    end loop;
    update public.players set energy = private.cfg('starting_energy_base') + v_p.seat / 2 where id = v_p.id;
  end loop;

  select array_agg(o order by random()) into v_objs from unnest(private.objective_ids()) o;
  insert into public.player_secrets (player_id, game_id, user_id, objective)
  select p.id, p_game_id, p.user_id, v_objs[p.seat + 1] from public.players p where p.game_id = p_game_id;

  insert into public.game_secrets (game_id, event_deck, event_index)
  select p_game_id, array_agg(e order by random()), 0 from unnest(private.event_deck()) e;

  update public.games set status = 'active', round = 1, event = 'calma' where id = p_game_id;
  perform private.log(p_game_id, null, 'game_started');
  perform private.begin_turn(p_game_id, 0);
  perform private.touch(p_game_id);
end $$;

create or replace function public.place_troops(p_game_id uuid, p_territory text, p_count int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_t public.territories;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.phase <> 'reinforce' then perform private.fail('WRONG_PHASE'); end if;
  select * into v_t from public.territories where game_id = p_game_id and territory_id = p_territory;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_t.owner is distinct from v_me.id then perform private.fail('NOT_OWNER'); end if;
  if p_count is null or p_count < 1 then perform private.fail('BAD_COUNT'); end if;
  if p_count > v_g.reinforcements_left then perform private.fail('NOT_ENOUGH_REINFORCEMENTS'); end if;
  update public.territories set troops = troops + p_count where game_id = p_game_id and territory_id = p_territory;
  update public.games set reinforcements_left = reinforcements_left - p_count where id = p_game_id;
  perform private.log(p_game_id, v_me.id, 'placed', jsonb_build_object('territory', p_territory, 'count', p_count));
  perform private.touch(p_game_id);
end $$;

create or replace function public.begin_attack(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.phase <> 'reinforce' then perform private.fail('WRONG_PHASE'); end if;
  if v_g.reinforcements_left > 0 then perform private.fail('REINFORCEMENTS_LEFT'); end if;
  if v_g.player_count <= private.cfg('first_landing_max_players') and v_g.round = 1 and v_g.current_seat = 0 then
    perform private.fail('FIRST_LANDING');
  end if;
  update public.games set phase = 'attack' where id = p_game_id;
  perform private.touch(p_game_id);
end $$;

create or replace function public.attack(p_game_id uuid, p_from text, p_to text, p_dice int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_g public.games; v_me public.players; v_from public.territories; v_to public.territories;
  v_kind text; v_max int; v_def_dice int; v_special text;
  v_a int[]; v_d int[]; v_al int := 0; v_dl int := 0; v_battle jsonb; v_defender uuid; v_min int;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.phase <> 'attack' then perform private.fail('WRONG_PHASE'); end if;
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;

  select * into v_from from public.territories where game_id = p_game_id and territory_id = p_from;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_from.owner is distinct from v_me.id then perform private.fail('NOT_OWNER'); end if;
  select * into v_to from public.territories where game_id = p_game_id and territory_id = p_to;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_to.owner = v_me.id then perform private.fail('CANNOT_ATTACK_SELF'); end if;
  select kind into v_kind from public.map_links where a = p_from and b = p_to;
  if not found then perform private.fail('NOT_ADJACENT'); end if;
  if not private.link_open(p_game_id, v_me.id, v_kind) then perform private.fail('LINK_CLOSED'); end if;
  if v_to.owner is null or private.are_partners(p_game_id, v_me.id, v_to.owner)
     or v_g.betrayed_player = v_to.owner then
    perform private.fail('PROTECTED_BY_PACT');
  end if;

  v_max := greatest(0, least(case when v_g.event = 'nebbia' then 2 else 3 end, v_from.troops - 1));
  if v_max < 1 then perform private.fail('NOT_ENOUGH_TROOPS'); end if;
  if p_dice is null or p_dice < 1 or p_dice > v_max then perform private.fail('BAD_DICE'); end if;

  select special into v_special from public.map_territories where id = p_to;
  v_def_dice := least(v_to.troops, 2 + case when v_special = 'bastione' or v_to.fortified then 1 else 0 end);

  -- Dadi tirati dal server
  select array_agg(d order by d desc) into v_a from (select private.die() d from generate_series(1, p_dice)) x;
  select array_agg(d order by d desc) into v_d from (select private.die() d from generate_series(1, v_def_dice)) x;
  for i in 1..least(p_dice, v_def_dice) loop
    if v_a[i] > v_d[i] then v_dl := v_dl + 1; else v_al := v_al + 1; end if;
  end loop;

  update public.territories set troops = troops - v_al where game_id = p_game_id and territory_id = p_from
  returning * into v_from;
  update public.territories set troops = troops - v_dl where game_id = p_game_id and territory_id = p_to
  returning * into v_to;
  v_defender := v_to.owner;
  v_battle := jsonb_build_object('from', p_from, 'to', p_to, 'attacker', v_me.id, 'defender', v_defender,
    'attackerDice', to_jsonb(v_a), 'defenderDice', to_jsonb(v_d), 'attackerLosses', v_al, 'defenderLosses', v_dl,
    'conquered', v_to.troops = 0);
  perform private.log(p_game_id, v_me.id, 'attack', v_battle);
  update public.games set last_battle = v_battle where id = p_game_id;

  if v_to.troops = 0 then
    update public.territories set owner = v_me.id, fortified = false where game_id = p_game_id and territory_id = p_to;
    v_min := least(p_dice, v_from.troops - 1);
    update public.games set pending_from = p_from, pending_to = p_to, pending_min = v_min where id = p_game_id;
    if not v_g.conquest_bonus_taken then
      update public.games set conquest_bonus_taken = true where id = p_game_id;
      update public.players set energy = private.cap_energy(energy + private.cfg('conquest_energy_bonus')) where id = v_me.id;
    end if;
    perform private.log(p_game_id, v_me.id, 'conquered', jsonb_build_object('territory', p_to, 'from', v_defender));
    if private.territory_count(p_game_id, v_defender) = 0 then
      perform private.eliminate(p_game_id, v_defender, v_me.id);
    end if;
    if (select count(*) from public.players where game_id = p_game_id and not eliminated) = 1 then
      perform private.do_occupy(p_game_id, v_min);
      perform private.finish(p_game_id, v_me.id, 'elimination');
    end if;
  end if;
  perform private.touch(p_game_id);
  return v_battle;
end $$;

create or replace function public.occupy(p_game_id uuid, p_count int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_from_troops int;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.pending_from is null then perform private.fail('NO_PENDING_CONQUEST'); end if;
  if p_count is null or p_count < 1 then perform private.fail('BAD_COUNT'); end if;
  select troops into v_from_troops from public.territories where game_id = p_game_id and territory_id = v_g.pending_from;
  if p_count < v_g.pending_min or p_count > v_from_troops - 1 then perform private.fail('BAD_COUNT'); end if;
  perform private.do_occupy(p_game_id, p_count);
  perform private.touch(p_game_id);
end $$;

create or replace function public.begin_fortify(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.phase = 'fortify' then perform private.fail('WRONG_PHASE'); end if;
  if v_g.phase = 'reinforce' and v_g.reinforcements_left > 0 then perform private.fail('REINFORCEMENTS_LEFT'); end if;
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  update public.games set phase = 'fortify' where id = p_game_id;
  perform private.touch(p_game_id);
end $$;

create or replace function public.fortify(p_game_id uuid, p_from text, p_to text, p_count int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_from public.territories; v_to public.territories;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.phase not in ('attack', 'fortify') then perform private.fail('WRONG_PHASE'); end if;
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  select * into v_from from public.territories where game_id = p_game_id and territory_id = p_from;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_from.owner is distinct from v_me.id then perform private.fail('NOT_OWNER'); end if;
  select * into v_to from public.territories where game_id = p_game_id and territory_id = p_to;
  if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
  if v_to.owner is distinct from v_me.id then perform private.fail('NOT_OWNER'); end if;
  if p_from = p_to then perform private.fail('SAME_TERRITORY'); end if;
  if p_count is null or p_count < 1 then perform private.fail('BAD_COUNT'); end if;
  if p_count > v_from.troops - 1 then perform private.fail('NOT_ENOUGH_TROOPS'); end if;
  if not private.connected_own(p_game_id, v_me.id, p_from, p_to) then perform private.fail('NOT_CONNECTED'); end if;
  update public.territories set troops = troops - p_count where game_id = p_game_id and territory_id = p_from;
  update public.territories set troops = troops + p_count where game_id = p_game_id and territory_id = p_to;
  perform private.log(p_game_id, v_me.id, 'fortified', jsonb_build_object('from', p_from, 'to', p_to, 'count', p_count));
  perform private.advance_turn(p_game_id);
  perform private.touch(p_game_id);
end $$;

create or replace function public.end_turn(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  if v_g.phase = 'reinforce' and v_g.reinforcements_left > 0 then perform private.fail('REINFORCEMENTS_LEFT'); end if;
  perform private.log(p_game_id, v_me.id, 'turn_ended');
  perform private.advance_turn(p_game_id);
  perform private.touch(p_game_id);
end $$;

create or replace function public.use_protocol(p_game_id uuid, p_protocol text, p_target text default null)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_cost int; v_t public.territories;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  if p_protocol is null or p_protocol not in ('mobilitazione', 'artiglieria', 'fortificazione', 'rotta_segreta') then
    perform private.fail('UNKNOWN_PROTOCOL');
  end if;
  if p_protocol = any (v_g.protocols_used) then perform private.fail('PROTOCOL_ALREADY_USED'); end if;
  v_cost := private.protocol_cost(p_game_id, p_protocol);
  if v_me.energy < v_cost then perform private.fail('NOT_ENOUGH_ENERGY'); end if;

  if p_protocol = 'mobilitazione' then
    if v_g.phase <> 'reinforce' then perform private.fail('WRONG_PHASE'); end if;
    update public.games set reinforcements_left = reinforcements_left + private.cfg('mobilitazione_troops') where id = p_game_id;
  elsif p_protocol = 'artiglieria' then
    if v_g.phase <> 'attack' then perform private.fail('WRONG_PHASE'); end if;
    select * into v_t from public.territories where game_id = p_game_id and territory_id = p_target;
    if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
    if v_t.owner is null or v_t.owner = v_me.id or private.are_partners(p_game_id, v_me.id, v_t.owner)
       or v_g.betrayed_player = v_t.owner then
      perform private.fail('BAD_TARGET');
    end if;
    if v_t.troops < 2 then perform private.fail('TARGET_TOO_WEAK'); end if;
    if not exists (
      select 1 from public.map_links l
      join public.territories s on s.game_id = p_game_id and s.territory_id = l.b
      where l.a = p_target and s.owner = v_me.id and s.troops >= 2 and private.link_open(p_game_id, v_me.id, l.kind)
    ) then
      perform private.fail('NOT_IN_RANGE');
    end if;
    update public.territories set troops = troops - 1 where game_id = p_game_id and territory_id = p_target;
  elsif p_protocol = 'fortificazione' then
    select * into v_t from public.territories where game_id = p_game_id and territory_id = p_target;
    if not found then perform private.fail('UNKNOWN_TERRITORY'); end if;
    if v_t.owner is distinct from v_me.id then perform private.fail('NOT_OWNER'); end if;
    if v_t.fortified then perform private.fail('ALREADY_FORTIFIED'); end if;
    update public.territories set fortified = true where game_id = p_game_id and territory_id = p_target;
  elsif p_protocol = 'rotta_segreta' then
    if v_g.phase <> 'attack' then perform private.fail('WRONG_PHASE'); end if;
    update public.games set secret_route = true where id = p_game_id;
  end if;

  update public.players set energy = energy - v_cost where id = v_me.id;
  update public.games set protocols_used = array_append(protocols_used, p_protocol) where id = p_game_id;
  perform private.log(p_game_id, v_me.id, 'protocol',
    jsonb_build_object('protocol', p_protocol, 'target', p_target, 'cost', v_cost));
  perform private.touch(p_game_id);
end $$;

create or replace function public.propose_pact(p_game_id uuid, p_target uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_target public.players; v_id uuid;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  select * into v_target from public.players where id = p_target and game_id = p_game_id;
  if not found or v_target.eliminated or v_target.id = v_me.id then perform private.fail('BAD_TARGET'); end if;
  if v_me.traitor_until_round >= v_g.round then perform private.fail('TRAITOR'); end if;
  if (private.active_pact(p_game_id, v_me.id)).id is not null
     or (private.active_pact(p_game_id, v_target.id)).id is not null then
    perform private.fail('ALREADY_IN_PACT');
  end if;
  if exists (select 1 from public.pacts where game_id = p_game_id and status = 'proposed' and proposed_by = v_me.id) then
    perform private.fail('PROPOSAL_PENDING');
  end if;
  if exists (select 1 from public.pacts where game_id = p_game_id and status = 'ended'
             and ((a = v_me.id and b = v_target.id) or (a = v_target.id and b = v_me.id))
             and coalesce(ended_round, 0) + private.cfg('pact_cooldown_rounds') >= v_g.round) then
    perform private.fail('PACT_COOLDOWN');
  end if;
  insert into public.pacts (game_id, a, b, proposed_by, status, created_round)
  values (p_game_id, v_me.id, v_target.id, v_me.id, 'proposed', v_g.round) returning id into v_id;
  perform private.log(p_game_id, v_me.id, 'pact_proposed', jsonb_build_object('target', v_target.id, 'pact', v_id));
  perform private.touch(p_game_id);
  return v_id;
end $$;

-- Si può rispondere anche fuori dal proprio turno
create or replace function public.respond_pact(p_game_id uuid, p_pact_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_pact public.pacts;
begin
  v_g := private.lock_game(p_game_id);
  if v_g.status <> 'active' then perform private.fail('GAME_NOT_ACTIVE'); end if;
  v_me := private.me(p_game_id);
  select * into v_pact from public.pacts where id = p_pact_id and game_id = p_game_id;
  if not found or v_pact.status <> 'proposed' then perform private.fail('NO_SUCH_PROPOSAL'); end if;
  if v_pact.proposed_by = v_me.id or (v_pact.a <> v_me.id and v_pact.b <> v_me.id) then
    perform private.fail('NOT_RECIPIENT');
  end if;
  if not coalesce(p_accept, false) then
    update public.pacts set status = 'declined' where id = p_pact_id;
    perform private.log(p_game_id, v_me.id, 'pact_declined', jsonb_build_object('pact', p_pact_id));
    perform private.touch(p_game_id);
    return;
  end if;
  if (private.active_pact(p_game_id, v_pact.a)).id is not null or (private.active_pact(p_game_id, v_pact.b)).id is not null then
    perform private.fail('ALREADY_IN_PACT');
  end if;
  if exists (select 1 from public.players where id in (v_pact.a, v_pact.b) and eliminated) then
    perform private.fail('BAD_TARGET');
  end if;
  update public.pacts set status = 'active', expires_after_round = v_g.round + private.cfg('pact_duration_rounds')
  where id = p_pact_id;
  update public.pacts set status = 'declined'
  where game_id = p_game_id and status = 'proposed' and id <> p_pact_id
    and (a in (v_pact.a, v_pact.b) or b in (v_pact.a, v_pact.b));
  perform private.log(p_game_id, v_me.id, 'pact_accepted', jsonb_build_object('pact', p_pact_id));
  perform private.touch(p_game_id);
end $$;

create or replace function public.break_pact(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_pact public.pacts; v_partner uuid;
begin
  v_g := private.lock_game(p_game_id);
  v_me := private.me(p_game_id);
  perform private.assert_turn(v_g, v_me);
  if v_g.pending_from is not null then perform private.fail('PENDING_CONQUEST'); end if;
  v_pact := private.active_pact(p_game_id, v_me.id);
  if v_pact.id is null then perform private.fail('NO_ACTIVE_PACT'); end if;
  v_partner := case when v_pact.a = v_me.id then v_pact.b else v_pact.a end;
  update public.pacts set status = 'ended', ended_round = v_g.round where id = v_pact.id;
  update public.games set betrayed_player = v_partner where id = p_game_id;
  update public.players set energy = private.cap_energy(energy - private.cfg('betrayal_energy_penalty')),
    traitor_until_round = v_g.round + private.cfg('traitor_rounds') where id = v_me.id;
  update public.players set energy = private.cap_energy(energy + private.cfg('betrayal_compensation')) where id = v_partner;
  perform private.log(p_game_id, v_me.id, 'pact_broken', jsonb_build_object('partner', v_partner));
  perform private.touch(p_game_id);
end $$;

-- Turno scaduto: qualunque giocatore attivo può reclamarlo (il server verifica l'orario)
create or replace function public.claim_timeout(p_game_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g public.games; v_me public.players; v_cur uuid; v_left int; v_ts text[]; v_i int := 0;
begin
  v_g := private.lock_game(p_game_id);
  if v_g.status <> 'active' then perform private.fail('GAME_NOT_ACTIVE'); end if;
  v_me := private.me(p_game_id);
  if v_me.eliminated then perform private.fail('NOT_A_PLAYER'); end if;
  if v_g.turn_deadline is null or now() < v_g.turn_deadline then perform private.fail('TOO_EARLY'); end if;
  v_cur := private.current_player_id(p_game_id);
  if v_g.pending_from is not null then perform private.do_occupy(p_game_id, v_g.pending_min); end if;
  select array_agg(territory_id order by territory_id) into v_ts
  from public.territories where game_id = p_game_id and owner = v_cur;
  v_left := case when v_ts is null then 0 else v_g.reinforcements_left end;
  while v_left > 0 loop
    update public.territories set troops = troops + 1
    where game_id = p_game_id and territory_id = v_ts[(v_i % array_length(v_ts, 1)) + 1];
    v_i := v_i + 1;
    v_left := v_left - 1;
  end loop;
  update public.games set reinforcements_left = 0 where id = p_game_id;
  perform private.log(p_game_id, v_cur, 'turn_timeout', jsonb_build_object('claimedBy', v_me.id));
  perform private.advance_turn(p_game_id);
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
  public.kick_player(uuid, uuid),
  public.update_settings(uuid, int, int),
  public.peek_game(text),
  public.get_snapshot(uuid),
  public.start_game(uuid),
  public.place_troops(uuid, text, int),
  public.begin_attack(uuid),
  public.attack(uuid, text, text, int),
  public.occupy(uuid, int),
  public.begin_fortify(uuid),
  public.fortify(uuid, text, text, int),
  public.end_turn(uuid),
  public.use_protocol(uuid, text, text),
  public.propose_pact(uuid, uuid),
  public.respond_pact(uuid, uuid, boolean),
  public.break_pact(uuid),
  public.claim_timeout(uuid)
to authenticated;

-- -------------------------------------------------------------------------------------
-- Realtime: ogni mutazione incrementa games.version; il client ascolta solo quella riga (RLS applicata)
-- e poi legge lo stato con get_snapshot. Le altre tabelle non vengono pubblicate: gli eventi DELETE
-- di Realtime non passano dalle RLS.
-- -------------------------------------------------------------------------------------
do $$
declare v_t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then return; end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'games') then
    alter publication supabase_realtime add table public.games;
  end if;
  foreach v_t in array array['players', 'territories', 'pacts', 'game_log'] loop
    if exists (select 1 from pg_publication_tables
               where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_t) then
      execute format('alter publication supabase_realtime drop table public.%I', v_t);
    end if;
  end loop;
end $$;
