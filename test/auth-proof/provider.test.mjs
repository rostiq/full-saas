import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { betterAuth } from 'better-auth';
import { Miniflare } from 'miniflare';

const origin = 'http://localhost:5173';
const user = { name: 'Synthetic', email: 'auth-proof@example.invalid', password: 'synthetic-old-strong-password' };
const nextPassword = 'synthetic-new-strong-password';
const otherPassword = 'synthetic-other-strong-password';

function pauseAt(mode) {
  let armed = false, stopped = false, resume, reached;
  const gate = new Promise(resolve => { resume = resolve; });
  const barrier = new Promise(resolve => { reached = resolve; });
  function wrap(statement, sql) {
    return new Proxy(statement, { get(target, key) {
      if (key === 'bind') return (...args) => wrap(target.bind(...args), sql);
      const value = target[key];
      if (typeof value !== 'function') return value;
      if (!['run', 'all', 'first', 'raw'].includes(key)) return value.bind(target);
      return async (...args) => {
        if (mode === 'sign-in-insert' && armed && !stopped && /^insert into ["`]?session\b/i.test(sql)) {
          stopped = true; reached(); await gate;
        }
        const result = await value.apply(target, args);
        if (mode === 'reset-delete' && armed && !stopped && /^delete from ["`]?session\b/i.test(sql)) {
          stopped = true; reached(); await gate;
        }
        return result;
      };
    } });
  }
  return {
    arm: () => { armed = true; }, resume,
    async wait() {
      let timeout;
      try { assert.equal(await Promise.race([barrier.then(() => true), new Promise(resolve => { timeout = setTimeout(() => resolve(false), 5000); })]), true, 'forced SQL interleaving reached'); }
      finally { clearTimeout(timeout); }
    },
    database: raw => new Proxy(raw, { get(target, key) {
      if (key === 'prepare') return sql => wrap(target.prepare(sql), sql);
      const value = target[key]; return typeof value === 'function' ? value.bind(target) : value;
    } }),
  };
}

async function fixture(t, { mode, fenced = false } = {}) {
  const pause = pauseAt(mode);
  const mf = new Miniflare({
    host: '127.0.0.1', port: 0, cf: false, telemetry: { enabled: false },
    workers: [{ config: {
      name: 'auth-proof', compatibilityDate: '2026-12-29',
      manifest: { mainModule: 'index.js', modulesRoot: process.cwd(), modules: {
        'index.js': { type: 'esm', contents: 'export default {fetch(){return new Response("synthetic")}}' },
      } },
      env: { DB: { type: 'd1', id: randomUUID() } },
    } }],
  });
  t.after(async () => { pause.resume(); await mf.dispose(); });
  const db = await mf.getD1Database('DB', 'auth-proof');
  let token;
  // Two independently initialized auth instances share only the isolated local D1.
  // Rate limits are disabled in this test harness only, to force deterministic races.
  const config = {
    baseURL: origin, secret: randomBytes(32).toString('base64url'), trustedOrigins: [origin],
    telemetry: { enabled: false }, logger: { level: 'error' },
    emailAndPassword: { enabled: true, revokeSessionsOnPasswordReset: true,
      sendResetPassword: async data => { token = data.token; } },
    rateLimit: { enabled: false },
  };
  const ordinary = betterAuth({ ...config, database: db });
  const delayed = betterAuth({ ...config, database: pause.database(db) });
  await (await ordinary.$context).runMigrations();
  if (fenced) {
    await db.prepare('ALTER TABLE "user" ADD COLUMN credential_revision INTEGER NOT NULL DEFAULT 0').run();
    await db.prepare(`CREATE TRIGGER credential_revoke_on_password_change AFTER UPDATE OF password ON account
      WHEN OLD.providerId='credential' AND NEW.password IS NOT OLD.password
      BEGIN
        UPDATE "user" SET credential_revision=credential_revision+1 WHERE id=NEW.userId;
        DELETE FROM session WHERE userId=NEW.userId;
      END`).run();
  }
  const post = (auth, route, body, requestOrigin = origin) => auth.handler(new Request(origin + '/api/auth/' + route, {
    method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }));
  const lookup = email => db.prepare('SELECT id, credential_revision FROM "user" WHERE email=?').bind(email.toLowerCase()).first();
  async function signIn(auth, password = user.password) {
    const before = fenced ? await lookup(user.email) : null;
    const response = await post(auth, 'sign-in/email', { email: user.email, password });
    if (!fenced || !response.ok) return response;
    // Proof of the proposed fence only: no credential/session token is logged.
    const data = await response.clone().json();
    const after = await lookup(user.email);
    if (!before || !after || before.id !== data.user?.id || after.id !== before.id || after.credential_revision !== before.credential_revision) {
      if (typeof data.token === 'string' && typeof data.user?.id === 'string') {
        await db.prepare('DELETE FROM session WHERE token=? AND userId=?').bind(data.token, data.user.id).run();
      }
      return new Response(JSON.stringify({ message: 'Invalid credentials' }), { status: 401 });
    }
    return response;
  }
  async function session(response) {
    const cookie = response.headers.getSetCookie().find(value => value.includes('session_token='))?.split(';')[0];
    if (!cookie) return false;
    const result = await ordinary.handler(new Request(origin + '/api/auth/get-session', { headers: { Cookie: cookie } }));
    return Boolean((await result.json())?.session);
  }
  const signup = await post(ordinary, 'sign-up/email', user);
  assert.equal(signup.status, 200);
  const resetRequest = await post(ordinary, 'request-password-reset', { email: user.email, redirectTo: origin + '/reset-password' });
  assert.equal(resetRequest.status, 200); assert.ok(token);
  return {
    db, ordinary, delayed, pause, post, signIn, signup, session,
    reset: (auth = ordinary, password = nextPassword) => post(auth, 'reset-password', { token, newPassword: password }),
  };
}

test('Better Auth native D1: same token is single-use, revoked session and old password denied', async t => {
  const f = await fixture(t);
  assert.equal(await f.session(f.signup), true);
  const [a, b] = await Promise.all([f.reset(f.ordinary, nextPassword), f.reset(f.delayed, otherPassword)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 400]);
  assert.equal(await f.session(f.signup), false);
  assert.equal((await f.signIn(f.ordinary)).status, 401);
  assert.equal((await f.signIn(f.ordinary, a.ok ? nextPassword : otherPassword)).status, 200);
  assert.equal((await f.post(f.ordinary, 'sign-in/email', { email: user.email, password: user.password }, 'https://foreign.invalid')).status, 403);
});

test('known gap: baseline D1 old-password login between session deletion and password write survives', async t => {
  const f = await fixture(t, { mode: 'reset-delete' });
  f.pause.arm();
  const reset = f.reset(f.delayed);
  await f.pause.wait();
  const login = await f.signIn(f.ordinary);
  assert.equal(login.status, 200);
  f.pause.resume(); assert.equal((await reset).status, 200);
  assert.equal(await f.session(login), true, 'baseline vulnerability reproduced on synthetic D1');
});

test('proposed credential-update trigger revokes login issued before the password write', async t => {
  const f = await fixture(t, { mode: 'reset-delete', fenced: true });
  f.pause.arm();
  const reset = f.reset(f.delayed);
  await f.pause.wait();
  const login = await f.signIn(f.ordinary);
  assert.equal(login.status, 200);
  f.pause.resume(); assert.equal((await reset).status, 200);
  assert.equal(await f.session(login), false);
});

test('proposed request revision fence denies session issued after reset using earlier verification', async t => {
  const f = await fixture(t, { mode: 'sign-in-insert', fenced: true });
  f.pause.arm();
  const login = f.signIn(f.delayed);
  await f.pause.wait();
  assert.equal((await f.reset(f.ordinary)).status, 200);
  f.pause.resume();
  const response = await login;
  assert.equal(response.status, 401);
  assert.equal(response.headers.getSetCookie().length, 0);
  assert.equal(await f.session(response), false);
  assert.equal((await f.db.prepare('SELECT count(*) AS n FROM session').first()).n, 0);
});
