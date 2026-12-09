// Utilitários HTTP das edge functions: CORS, respostas JSON e autenticação.
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.120.0';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Erro com código estável que o cliente traduz. */
export function fail(code: string, status = 400, extra: Record<string, unknown> = {}): Response {
  return json({ error: code, ...extra }, status);
}

/** Cliente com a service role: ignora RLS. Só existe no servidor. */
export function adminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausente');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Valida o token do jogador no Supabase Auth (anônimo ou Google). */
export async function requireUser(req: Request, admin: SupabaseClient): Promise<User | null> {
  const header = req.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/** Lê o corpo JSON sem estourar com corpo vazio ou inválido. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Envolve o handler: CORS, só POST e erro inesperado vira 500 sem vazar detalhes. */
export function serve(handler: (req: Request) => Promise<Response>): void {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return fail('method_not_allowed', 405);
    try {
      return await handler(req);
    } catch (err) {
      console.error(err);
      return fail('internal', 500);
    }
  });
}
