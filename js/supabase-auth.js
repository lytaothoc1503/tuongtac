/**
 * Nhật Tinh Ngao — Supabase Auth helper (browser).
 * Uses the public anon/publishable key only. Never put service_role here.
 */
(function (global) {
  'use strict';

  var SUPABASE_URL =
    (global.__ENV__ && global.__ENV__.SUPABASE_URL) ||
    'https://hkfprewiprdztmdcoxzz.supabase.co';
  var SUPABASE_ANON_KEY =
    (global.__ENV__ && global.__ENV__.SUPABASE_ANON_KEY) ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhrZnByZXdpcHJkenRtZGNveHp6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA4NDYxOTAsImV4cCI6MjEwNjQyMjE5MH0.Mj6hqR3eaMLsL8wGRaB25SzaFMmx1Ge1vxp0l94cP5M';

  var sdk = global.supabase;
  if (!sdk || typeof sdk.createClient !== 'function') {
    console.warn('[NTNAuth] @supabase/supabase-js chưa được tải.');
    global.NTNAuth = {
      ready: false,
      error: 'SDK missing'
    };
    return;
  }

  var client = sdk.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  function normalizeEmail(value) {
    var v = String(value || '').trim();
    if (!v) return '';
    if (v.indexOf('@') === -1) {
      return v.toLowerCase() + '@nhattinhngao.local';
    }
    return v.toLowerCase();
  }

  async function fetchProfile(userId) {
    var res = await client
      .from('ntn_profiles')
      .select('id, username, email, balance, monthly_deposit')
      .eq('id', userId)
      .maybeSingle();
    if (res.error) throw res.error;
    return res.data;
  }

  async function ensureProfile(user) {
    if (!user || !user.id) return null;
    var existing = await fetchProfile(user.id);
    if (existing) return existing;

    var username =
      (user.user_metadata && user.user_metadata.username) ||
      String(user.email || 'user').split('@')[0];
    var insertRes = await client.from('ntn_profiles').insert({
      id: user.id,
      username: username,
      email: user.email,
      balance: 50000,
      monthly_deposit: 0
    }).select('id, username, email, balance, monthly_deposit').maybeSingle();

    if (insertRes.error && insertRes.error.code !== '23505') {
      throw insertRes.error;
    }
    return insertRes.data || fetchProfile(user.id);
  }

  async function signInWithEmailPassword(emailOrUser, password) {
    var email = normalizeEmail(emailOrUser);
    var result = await client.auth.signInWithPassword({
      email: email,
      password: password
    });
    if (result.error) {
      return { data: null, error: result.error, profile: null };
    }
    var profile = await ensureProfile(result.data.user);
    return { data: result.data, error: null, profile: profile };
  }

  async function signUpWithEmailPassword(username, email, password) {
    var cleanEmail = normalizeEmail(email);
    var result = await client.auth.signUp({
      email: cleanEmail,
      password: password,
      options: {
        data: {
          username: String(username || '').trim()
        }
      }
    });
    if (result.error) {
      return { data: null, error: result.error, profile: null, needsConfirm: false };
    }
    var needsConfirm = !result.data.session;
    var profile = null;
    if (result.data.session && result.data.user) {
      profile = await ensureProfile(result.data.user);
    }
    return {
      data: result.data,
      error: null,
      profile: profile,
      needsConfirm: needsConfirm
    };
  }

  async function signOut() {
    return client.auth.signOut();
  }

  async function resetPasswordForEmail(email) {
    var cleanEmail = normalizeEmail(email);
    return client.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: global.location && global.location.origin
        ? global.location.origin + global.location.pathname
        : undefined
    });
  }

  async function getSessionBundle() {
    var sessionRes = await client.auth.getSession();
    if (sessionRes.error) throw sessionRes.error;
    var session = sessionRes.data && sessionRes.data.session;
    if (!session || !session.user) {
      return { session: null, user: null, profile: null };
    }
    var profile = await ensureProfile(session.user);
    return { session: session, user: session.user, profile: profile };
  }

  async function updateBalance(userId, balance, monthlyDeposit) {
    var payload = { balance: balance, updated_at: new Date().toISOString() };
    if (typeof monthlyDeposit === 'number') {
      payload.monthly_deposit = monthlyDeposit;
    }
    var res = await client
      .from('ntn_profiles')
      .update(payload)
      .eq('id', userId)
      .select('id, username, email, balance, monthly_deposit')
      .maybeSingle();
    if (res.error) throw res.error;
    return res.data;
  }

  function onAuthStateChange(callback) {
    return client.auth.onAuthStateChange(function (event, session) {
      callback(event, session);
    });
  }

  global.NTNAuth = {
    ready: true,
    client: client,
    url: SUPABASE_URL,
    normalizeEmail: normalizeEmail,
    signInWithEmailPassword: signInWithEmailPassword,
    signUpWithEmailPassword: signUpWithEmailPassword,
    signOut: signOut,
    resetPasswordForEmail: resetPasswordForEmail,
    getSessionBundle: getSessionBundle,
    fetchProfile: fetchProfile,
    ensureProfile: ensureProfile,
    updateBalance: updateBalance,
    onAuthStateChange: onAuthStateChange
  };
})(window);
