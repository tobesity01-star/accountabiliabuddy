import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

// Add ?demo to the address (e.g. http://localhost:5173/?demo) to use demo
// mode even when the real database is set up, so testing changes never
// touches real sets.
export function demoRequested() {
  return new URLSearchParams(location.search).has('demo');
}

export async function createStore() {
  const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  if (configured && !demoRequested()) {
    const { createSupabaseStore } = await import('./supabase.js');
    return createSupabaseStore(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  const { createDemoStore } = await import('./demo.js');
  const store = createDemoStore();
  store.forced = configured; // demo on purpose, with a real database available
  return store;
}
