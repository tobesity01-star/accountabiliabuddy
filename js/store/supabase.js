import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm';

const PAGE = 1000;
const COLUMNS = 'id, user_id, type, amount, local_date, pb_attempt, created_at';

// Supabase caps a single select at 1000 rows, so read in pages.
async function selectAll(buildQuery) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await buildQuery().range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

function check({ data, error }) {
  if (error) throw error;
  return data;
}

export function createSupabaseStore(url, key) {
  const client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true },
  });

  return {
    mode: 'live',

    async getUser() {
      const { data } = await client.auth.getSession();
      return data.session?.user ?? null;
    },

    onAuthChange(callback) {
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        callback(session?.user ?? null);
      });
      return () => data.subscription.unsubscribe();
    },

    async signIn(email, password) {
      check(await client.auth.signInWithPassword({ email, password }));
    },

    async signUp(email, password, displayName) {
      const data = check(
        await client.auth.signUp({
          email,
          password,
          options: { data: { display_name: displayName } },
        }),
      );
      return { needsConfirmation: !data.session };
    },

    async signOut() {
      check(await client.auth.signOut());
    },

    async listMembers() {
      return check(
        await client
          .from('profiles')
          .select('id, display_name, created_at')
          .order('created_at', { ascending: true }),
      ).map((p) => ({ id: p.id, name: p.display_name, joined: p.created_at }));
    },

    async renameMe(userId, name) {
      check(await client.from('profiles').update({ display_name: name }).eq('id', userId));
    },

    // Everything ever logged, oldest first. Two people logging ~10 things a day
    // is ~7k rows a year, which is still a quick read; switch to a daily-totals
    // view if it grows.
    async listActivities() {
      return selectAll(() =>
        client.from('activities').select(COLUMNS).order('created_at', { ascending: true }),
      ).then((rows) => rows.map(normalise));
    },

    async addActivity({ type, amount, localDate, pbAttempt = false }) {
      const row = check(
        await client
          .from('activities')
          .insert({ type, amount, local_date: localDate, pb_attempt: pbAttempt })
          .select(COLUMNS)
          .single(),
      );
      return normalise(row);
    },

    async deleteActivity(id) {
      check(await client.from('activities').delete().eq('id', id));
    },

    // Calls back with { kind: 'insert', row } or { kind: 'delete', id }.
    subscribe(callback) {
      const channel = client
        .channel('activities-feed')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'activities' },
          (payload) => {
            if (payload.eventType === 'INSERT') callback({ kind: 'insert', row: normalise(payload.new) });
            if (payload.eventType === 'DELETE') callback({ kind: 'delete', id: payload.old.id });
          },
        )
        .subscribe();
      return () => client.removeChannel(channel);
    },
  };
}

function normalise(row) {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    amount: Number(row.amount),
    localDate: row.local_date,
    pbAttempt: Boolean(row.pb_attempt),
    // Same format as timestamps made on the phone, so they sort correctly.
    createdAt: new Date(row.created_at).toISOString(),
  };
}
