'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';
import { FenError } from './errors';
import type { Row } from './row';

let client: SupabaseClient | undefined;

export const configured = Boolean(env.supabaseUrl && env.supabaseKey);

/** One browser client for the whole site. The session is kept in cookies, so the server can see it as well. */
export function supabase(): SupabaseClient {
  if (!configured) throw new FenError('CONFIGURATION');
  client ??= createBrowserClient(env.supabaseUrl, env.supabaseKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: true },
  }) as SupabaseClient;
  return client;
}

/** Calls a database function. The error message is the backend's own code, such as OFFER_CHANGED. */
export async function rpc<T = Row>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const { data, error } = await supabase().rpc(name, params);
    if (!error) return data as T;
    // Two people changed the same records at the same moment and the database undid this call completely, so it can be sent again.
    if (attempt === 3 || !['40P01', '40001'].includes(error.code)) throw error;
    await new Promise((done) => setTimeout(done, 100 * attempt + Math.random() * 200));
  }
}
export const rpcRows = async (name: string, params?: Record<string, unknown>) => (await rpc<Row[] | null>(name, params)) ?? [];

/** True when the hosted project does not have this function yet, so the feature can step aside. */
export const missingFunction = (error: unknown) =>
  Boolean(error && typeof error === 'object' && ['PGRST202', '42883'].includes((error as { code?: string }).code ?? ''));

export async function signedUrl(bucket: string, path: string, seconds = 120): Promise<string> {
  const { data, error } = await supabase().storage.from(bucket).createSignedUrl(path, seconds);
  if (error) throw error;
  return data.signedUrl;
}
export const publicUrl = (bucket: string, path: string) => supabase().storage.from(bucket).getPublicUrl(path).data.publicUrl;

export async function upload(bucket: string, path: string, file: Blob, upsert = true) {
  const { error } = await supabase().storage.from(bucket).upload(path, file, { contentType: file.type, upsert });
  if (error) throw error;
}
export async function removeFiles(bucket: string, paths: string[]) {
  if (!paths.length) return;
  const { error } = await supabase().storage.from(bucket).remove(paths);
  if (error) throw error;
}

/** Without a column, every change the person may read counts. */
export type Watch = { table: string; column?: string; value?: string };
let channelNumber = 0;
/** Listens for row changes that the signed-in person is allowed to read. Returns a function that stops listening. */
export function watch(targets: Watch[], changed: () => void): () => void {
  const channel = supabase().channel(`fen-${++channelNumber}`);
  for (const { table, column, value } of targets) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table, ...(column && { filter: `${column}=eq.${value}` }) }, changed);
  }
  channel.subscribe();
  return () => void supabase().removeChannel(channel);
}
