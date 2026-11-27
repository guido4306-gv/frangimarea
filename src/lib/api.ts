import { supabase } from './supabase.ts';
import type { BattleData, Snapshot } from './snapshot.ts';
import type { ProtocolId } from '../engine/index.ts';

async function rpc<T = void>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export interface JoinResult {
  game_id: string;
  code: string;
  player_id: string;
}

export interface Peek {
  exists: boolean;
  status?: 'lobby' | 'active' | 'finished';
  member?: boolean;
  gameId?: string | null;
  code?: string;
  kicked?: boolean;
  players?: { name: string; color: string; avatar: string }[];
}

export interface Profile {
  name: string;
  color: string;
  avatar: string;
}

export const api = {
  create: (p: Profile, maxRounds: number, turnSeconds: number) =>
    rpc<JoinResult>('create_game', {
      p_name: p.name,
      p_color: p.color,
      p_avatar: p.avatar,
      p_max_rounds: maxRounds,
      p_turn_seconds: turnSeconds,
    }),
  join: (code: string, p: Profile) =>
    rpc<JoinResult>('join_game', { p_code: code, p_name: p.name, p_color: p.color, p_avatar: p.avatar }),
  peek: (code: string) => rpc<Peek>('peek_game', { p_code: code }),
  snapshot: (gameId: string) => rpc<Snapshot | null>('get_snapshot', { p_game_id: gameId }),
  leaveLobby: (g: string) => rpc('leave_lobby', { p_game_id: g }),
  setReady: (g: string, ready: boolean) => rpc('set_ready', { p_game_id: g, p_ready: ready }),
  kick: (g: string, playerId: string) => rpc('kick_player', { p_game_id: g, p_player_id: playerId }),
  updateSettings: (g: string, maxRounds: number, turnSeconds: number) =>
    rpc('update_settings', { p_game_id: g, p_max_rounds: maxRounds, p_turn_seconds: turnSeconds }),
  start: (g: string) => rpc('start_game', { p_game_id: g }),
  place: (g: string, territory: string, count: number) =>
    rpc('place_troops', { p_game_id: g, p_territory: territory, p_count: count }),
  beginAttack: (g: string) => rpc('begin_attack', { p_game_id: g }),
  attack: (g: string, from: string, to: string, dice: number) =>
    rpc<BattleData>('attack', { p_game_id: g, p_from: from, p_to: to, p_dice: dice }),
  occupy: (g: string, count: number) => rpc('occupy', { p_game_id: g, p_count: count }),
  beginFortify: (g: string) => rpc('begin_fortify', { p_game_id: g }),
  fortify: (g: string, from: string, to: string, count: number) =>
    rpc('fortify', { p_game_id: g, p_from: from, p_to: to, p_count: count }),
  endTurn: (g: string) => rpc('end_turn', { p_game_id: g }),
  protocol: (g: string, protocol: ProtocolId, target: string | null = null) =>
    rpc('use_protocol', { p_game_id: g, p_protocol: protocol, p_target: target }),
  proposePact: (g: string, target: string) => rpc('propose_pact', { p_game_id: g, p_target: target }),
  respondPact: (g: string, pactId: string, accept: boolean) =>
    rpc('respond_pact', { p_game_id: g, p_pact_id: pactId, p_accept: accept }),
  breakPact: (g: string) => rpc('break_pact', { p_game_id: g }),
  claimTimeout: (g: string) => rpc('claim_timeout', { p_game_id: g }),
};
