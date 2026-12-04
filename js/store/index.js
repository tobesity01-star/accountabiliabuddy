import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

export async function createStore() {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    const { createSupabaseStore } = await import('./supabase.js');
    return createSupabaseStore(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  const { createDemoStore } = await import('./demo.js');
  return createDemoStore();
}
