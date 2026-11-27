/**
 * Emulatore locale (SOLO SVILUPPO) delle parti di Supabase usate dal gioco: accesso anonimo e RPC,
 * sopra un Postgres vero in memoria (PGlite) che esegue supabase/schema.sql.
 * Non emula Realtime: il client passa automaticamente al polling.
 * I dati si perdono quando il processo termina.
 */
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { asAdmin, asUser, freshDb } from '../tests/sql/db.ts';

const PORT = Number(process.env.PORT ?? 54321);
const db = await freshDb();

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function session(uid: string) {
  const expires_at = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
  const user = { id: uid, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, role: 'authenticated', exp: expires_at })}.local`,
    token_type: 'bearer',
    expires_in: 86400,
    expires_at,
    refresh_token: `local.${uid}`,
    user,
  };
}

function uidFrom(auth: string | undefined): string | null {
  try {
    return JSON.parse(Buffer.from(auth!.split(' ')[1].split('.')[1], 'base64url').toString()).sub ?? null;
  } catch {
    return null;
  }
}

createServer((req, res) => {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'content-type': 'application/json',
    });
    res.end(JSON.stringify(body ?? null));
  };
  if (req.method === 'OPTIONS') return send(204, null);
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', async () => {
    try {
      const url = new URL(req.url!, 'http://localhost');
      const body = raw ? JSON.parse(raw) : {};
      if (url.pathname === '/auth/v1/signup') return send(200, session(randomUUID()));
      // solo sviluppo: consegna 3 fanti al giocatore di turno (per provare i tris dall'interfaccia)
      if (url.pathname === '/dev/give-tris') {
        await asAdmin(db, `update player_secrets s set cards = array[0, 3, 6] from players p join games g on g.id = p.game_id
          where s.player_id = p.id and p.seat = g.current_seat and g.status = 'active'`);
        await asAdmin(db, `update players p set card_count = 3 from games g where g.id = p.game_id and p.seat = g.current_seat and g.status = 'active'`);
        await asAdmin(db, `update games set version = version + 1 where status = 'active'`);
        return send(200, { ok: true });
      }
      if (url.pathname === '/auth/v1/token') return send(200, session(String(body.refresh_token).split('.')[1]));
      // solo sviluppo: prepara un fronte tra due territori per il giocatore di turno (?from=alaska&to=kamchatka)
      if (url.pathname === '/dev/front') {
        const [from, to] = [url.searchParams.get('from'), url.searchParams.get('to')];
        await asAdmin(db, `update territories t set owner = p.id, troops = 8 from players p join games g on g.id = p.game_id
          where t.game_id = g.id and p.seat = g.current_seat and g.status = 'active' and t.territory_id = $1`, [from]);
        await asAdmin(db, `update territories t set owner = (select p.id from players p where p.game_id = g.id and p.seat <> g.current_seat order by p.seat limit 1), troops = 4
          from games g where t.game_id = g.id and g.status = 'active' and t.territory_id = $1`, [to]);
        await asAdmin(db, `update games set version = version + 1 where status = 'active'`);
        return send(200, { ok: true });
      }
      const fn = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname)?.[1];
      if (!fn) return send(404, { message: 'not found' });
      const keys = Object.keys(body);
      if (keys.some((k) => !/^p_[a-z_]+$/.test(k))) return send(400, { message: 'bad argument' });
      const args = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
      const rows = await asUser<{ r: unknown }>(db, uidFrom(req.headers.authorization), `select public.${fn}(${args}) as r`, keys.map((k) => body[k]));
      send(200, rows[0]?.r === '' ? null : rows[0]?.r);
    } catch (e) {
      send(400, { message: (e as Error).message, code: 'P0001' });
    }
  });
}).listen(PORT, () => console.log(`Supabase locale (emulato) su http://localhost:${PORT}`));

// utile per le prove: SIGUSR2 fa scadere tutti i turni in corso
process.on('SIGUSR2', () => void asAdmin(db, "update games set turn_deadline = now() - interval '30 seconds' where status = 'active'"));
