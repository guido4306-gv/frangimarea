import { supabase } from './supabase.ts';
import { pendingBattle, type BattleData, type Snapshot } from './snapshot.ts';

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
    rpc<JoinResult>('create_game', { p_name: p.name, p_color: p.color, p_avatar: p.avatar, p_max_rounds: maxRounds, p_turn_seconds: turnSeconds }),
  join: (code: string, p: Profile) => rpc<JoinResult>('join_game', { p_code: code, p_name: p.name, p_color: p.color, p_avatar: p.avatar }),
  peek: (code: string) => rpc<Peek>('peek_game', { p_code: code }),
  snapshot: async (gameId: string) => {
    const snap = await rpc<Omit<Snapshot, 'pending'> | null>('get_snapshot', { p_game_id: gameId });
    return snap && { ...snap, pending: pendingBattle(snap.game) };
  },
  leaveLobby: (g: string) => rpc('leave_lobby', { p_game_id: g }),
  setReady: (g: string, ready: boolean) => rpc('set_ready', { p_game_id: g, p_ready: ready }),
  addBot: (g: string) => rpc('add_bot', { p_game_id: g }),
  kick: (g: string, playerId: string) => rpc('kick_player', { p_game_id: g, p_player_id: playerId }),
  updateSettings: (g: string, maxRounds: number, turnSeconds: number) =>
    rpc('update_settings', { p_game_id: g, p_max_rounds: maxRounds, p_turn_seconds: turnSeconds }),
  start: (g: string) => rpc('start_game', { p_game_id: g }),
  place: (g: string, territory: string, count: number) => rpc('place_troops', { p_game_id: g, p_territory: territory, p_count: count }),
  trade: (g: string, cards: number[]) => rpc<number>('trade_cards', { p_game_id: g, p_cards: cards }),
  beginAttack: (g: string) => rpc('begin_attack', { p_game_id: g }),
  attackRoll: (g: string, from: string, to: string, dice: number) => rpc('attack_roll', { p_game_id: g, p_from: from, p_to: to, p_dice: dice }),
  defendRoll: (g: string, dice: number) => rpc<BattleData>('defend_roll', { p_game_id: g, p_dice: dice }),
  claimDefense: (g: string) => rpc<BattleData>('claim_defense', { p_game_id: g }),
  occupy: (g: string, count: number) => rpc('occupy', { p_game_id: g, p_count: count }),
  beginFortify: (g: string) => rpc('begin_fortify', { p_game_id: g }),
  fortify: (g: string, from: string, to: string, count: number) => rpc('fortify', { p_game_id: g, p_from: from, p_to: to, p_count: count }),
  endTurn: (g: string) => rpc('end_turn', { p_game_id: g }),
  claimTimeout: (g: string) => rpc('claim_timeout', { p_game_id: g }),
  botPlay: (g: string) => rpc('bot_play', { p_game_id: g }),
};
