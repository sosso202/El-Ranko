import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';

type Event = { httpMethod: string; body: string | null; headers: Record<string, string | undefined> };

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const reply = (statusCode: number, value: unknown) => ({ statusCode, headers, body: JSON.stringify(value) });
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const handler = async (event: Event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return reply(503, { error: 'Service is not configured yet' });
  if ((event.body?.length ?? 0) > 4096) return reply(413, { error: 'Request too large' });
  let body: Record<string, unknown>;
  try { body = JSON.parse(event.body || '{}'); } catch { return reply(400, { error: 'Invalid request' }); }
  const action = body.action;
  if (!['add', 'remove', 'move'].includes(String(action))) return reply(400, { error: 'Invalid action' });
  const ip = event.headers['x-nf-client-connection-ip'] || event.headers['client-ip'] || 'unknown';
  const actor = createHash('sha256').update(ip + (process.env.SUPABASE_SERVICE_ROLE_KEY || '')).digest('hex');
  const db = createClient(url, key, { auth: { persistSession: false } });
  let args: Record<string, unknown> = { p_actor: actor };
  let functionName = '';
  if (action === 'add') {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100) return reply(400, { error: 'Enter a name up to 100 characters' });
    args = { ...args, p_name: body.name.trim() }; functionName = 'ranking_add';
  } else if (action === 'remove') {
    if (typeof body.id !== 'string' || !idPattern.test(body.id)) return reply(400, { error: 'Invalid name' });
    args = { ...args, p_id: body.id }; functionName = 'ranking_remove';
  } else {
    if (typeof body.id !== 'string' || !idPattern.test(body.id) || !Number.isInteger(body.position) || Number(body.position) < 1) return reply(400, { error: 'Invalid position' });
    args = { ...args, p_id: body.id, p_position: body.position }; functionName = 'ranking_move';
  }
  const { error } = await db.rpc(functionName, args);
  if (error) return reply(error.message.includes('rate limit') ? 429 : 400, { error: error.message });
  return reply(200, { ok: true });
};
