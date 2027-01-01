import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Attendance } from '../src/models/Attendance.js';
import { hashPassword, issueSetup, comparePassword } from '../src/utils/password.js';
import { logger } from '../src/utils/logger.js';

const origin = 'https://app.example.org';
Object.assign(process.env, {
  NODE_ENV: 'production', MONGODB_URI: 'mongodb://127.0.0.1/unused',
  JWT_SECRET: randomBytes(32).toString('hex'), JWT_EXPIRES_IN: '1h',
  APP_ORIGIN: origin, APP_TIMEZONE: 'Asia/Colombo', TRUST_PROXY_HOPS: '0',
  BREVO_API_KEY: '', EMAIL_FROM: '', PORT: '5000',
});
const { default: app } = await import('../src/app.js');
const { readConfig } = await import('../src/config/env.js');
const { signAuthToken, AUTH_COOKIE_NAME } = await import('../src/utils/jwt.js');
const { checkInEmployee } = await import('../src/services/attendance.service.js');
const { deactivateEmployee } = await import('../src/services/employee.service.js');
const { completeSetup, loginUser, changeUserPassword } = await import('../src/services/auth.service.js');

function staff(props = {}) {
  return new User({ role:'employee', email:'fixture@example.org', fullName:'Test Employee', ...props });
}

// Run the Express middleware and controller chain without opening a network port.
async function request(method, url, user, displayed = user, options = {}) {
  const chunks = [];
  const socket = new Duplex({ read() {}, write(data, _encoding, done) { chunks.push(data); done(); } });
  socket.remoteAddress = '127.0.0.1';
  const req = new IncomingMessage(socket);
  req.method = method;
  req.url = '/api' + url;
  req.headers = { origin, host:'app.example.org', 'x-requested-with':'XMLHttpRequest' };
  if (user) req.headers.cookie = AUTH_COOKIE_NAME + '=' + signAuthToken(user);
  if (displayed) req.headers['x-attenddesk-session'] = displayed._id + '.' + displayed.tokenVersion;
  if (options.cookie) req.headers.cookie = options.cookie;
  const body = options.payload && Buffer.from(JSON.stringify(options.payload));
  if (body) {
    req.headers['content-type'] = 'application/json';
    req.headers['content-length'] = String(body.length);
  }
  const res = new ServerResponse(req);
  res.assignSocket(socket);
  const finished = once(res, 'finish');
  app(req, res);
  if (body) req.push(body);
  req.complete = true;
  req.push(null);
  await finished;
  const raw = Buffer.concat(chunks);
  res.content = raw.subarray(raw.indexOf('\r\n\r\n') + 4);
  socket.destroy();
  return res;
}

test('production configuration rejects invalid lifetimes, short secrets and non-HTTPS origins', () => {
  for (const change of [{JWT_EXPIRES_IN:'wrong'}, {JWT_EXPIRES_IN:'8d'}, {JWT_SECRET:'short'}, {APP_ORIGIN:'http://localhost:5173'}]) {
    assert.throws(() => readConfig({ ...process.env, ...change }));
  }
});

test('anonymous, stale-tab, first-login and wrong-role requests fail closed without leaking the query', async t => {
  const active = staff();
  const logs = [];
  for (const kind of ['info','warn','error']) t.mock.method(logger, kind, (...args) => logs.push(args));
  t.mock.method(User, 'findById', async () => active);
  assert.equal((await request('GET','/employees')).statusCode, 401);
  assert.equal((await request('POST','/attendance/check-in', active, staff())).statusCode, 401);
  assert.equal((await request('GET','/auth/me', active, null)).statusCode, 200);
  const denied = await request('GET','/employees?search=PrivateSearch', active);
  assert.equal(denied.statusCode, 403);
  assert.match(denied.getHeader('cache-control'), /no-store/);
  assert.ok(!JSON.stringify(logs).includes('PrivateSearch'));
  active.mustChangePassword = true;
  assert.equal((await request('GET','/attendance/today', active)).statusCode, 403);
});

test('logout revokes the observed version and clears the secure cookie', async t => {
  const actor = staff();
  t.mock.method(User, 'findById', async () => actor);
  const update = t.mock.method(User, 'updateOne', async () => ({ matchedCount: 1 }));
  const response = await request('POST','/auth/logout', actor);
  assert.equal(response.statusCode, 200);
  assert.match(String(response.getHeader('set-cookie')), /HttpOnly; Secure; SameSite=Lax/i);
  assert.deepEqual(update.mock.calls[0].arguments, [
    { _id: actor._id, tokenVersion: 0 }, { $inc: { tokenVersion: 1 } },
  ]);
});

test('expired and legacy temporary logins require reset', async t => {
  const password = randomBytes(16).toString('hex');
  const user = staff({ mustChangePassword:true, passwordHash: await hashPassword(password) });
  t.mock.method(User, 'findOne', () => ({ select: async () => user }));
  for (const expiry of [undefined, new Date(0)]) {
    user.temporaryExpiresAt = expiry;
    await assert.rejects(loginUser({email:user.email, password}), /expired/);
  }
});

test('setup consumes both credentials, updates the version and never serializes setup data', async t => {
  const setup = issueSetup();
  const user = staff({ ...setup, mustChangePassword:true, passwordHash:await hashPassword('TestOnly123') });
  const safe = user.toJSON();
  for (const key of ['passwordHash','setupTokenHash','temporaryExpiresAt']) assert.ok(!(key in safe));
  t.mock.method(User, 'findOne', () => ({ select: async () => user }));
  const write = t.mock.method(User, 'findOneAndUpdate', async () => user);
  await completeSetup({ token:setup.token, newPassword:'DifferentExample123' });
  const [filter, changes] = write.mock.calls[0].arguments;
  assert.equal(filter.setupTokenHash, setup.setupTokenHash);
  assert.equal(filter.tokenVersion, 0);
  assert.ok(filter.temporaryExpiresAt.$gt instanceof Date);
  assert.equal(changes.$inc.tokenVersion, 1);
  assert.equal(changes.$set.mustChangePassword, false);
  assert.deepEqual(changes.$unset, { temporaryExpiresAt:1, setupTokenHash:1 });
  assert.equal(await comparePassword('DifferentExample123', changes.$set.passwordHash), true);
});

test('an incorrect current password is a field error and a simultaneous reset wins over a stale change', async t => {
  const user = staff({ passwordHash:await hashPassword('ExampleOld123') });
  t.mock.method(User, 'findOne', () => ({select:async () => user}));
  const write = t.mock.method(User, 'findOneAndUpdate', async () => null);
  await assert.rejects(changeUserPassword(user, {currentPassword:'wrong',newPassword:'Changed123'}), {statusCode:400});
  assert.equal(write.mock.callCount(), 0);
  await assert.rejects(changeUserPassword(user, {currentPassword:'ExampleOld123',newPassword:'Changed123'}), {statusCode:401});
  assert.equal(write.mock.calls[0].arguments[0].tokenVersion, user.tokenVersion);
});

test('check-in guards the active user and inserts only inside the same transaction', async t => {
  const session = {};
  const actor = staff();
  t.mock.method(mongoose.connection, 'transaction', fn => fn(session));
  const guard = t.mock.method(User, 'updateOne', async () => ({ matchedCount:0 }));
  const insert = t.mock.method(Attendance, 'create', async rows => rows);
  await assert.rejects(checkInEmployee(actor), {statusCode:401});
  assert.equal(insert.mock.callCount(), 0);
  guard.mock.mockImplementation(async () => ({matchedCount:1}));
  await checkInEmployee(actor);
  const [filter, update, options] = guard.mock.calls[1].arguments;
  assert.equal(filter.isActive, true);
  assert.equal(filter.tokenVersion, actor.tokenVersion);
  assert.equal(update.$inc.attendanceRevision, 1);
  assert.equal(options.session, session);
  assert.equal(insert.mock.calls[0].arguments[1].session, session);
});

test('a failed session closure propagates out of deactivation for transaction rollback', async t => {
  const session = {};
  t.mock.method(mongoose.connection, 'transaction', fn => fn(session));
  const actor = staff();
  const write = t.mock.method(User, 'findOneAndUpdate', () => ({select:async () => actor}));
  t.mock.method(Attendance, 'findOne', () => ({session: async tx => {
    assert.equal(tx,session);
    return {_id:'fixture',checkIn:new Date()};
  }}));
  const close = t.mock.method(Attendance, 'findOneAndUpdate', async () => { throw new Error('close failed'); });
  await assert.rejects(deactivateEmployee(actor._id), /close failed/);
  assert.equal(write.mock.calls[0].arguments[2].session, session);
  assert.equal(close.mock.calls[0].arguments[2].session, session);
});

test('changing the work email invalidates both setup methods and checks the observed email', async t => {
  const { updateEmployee } = await import('../src/services/employee.service.js');
  const employee = staff({ mustChangePassword: true });
  t.mock.method(User, 'findOne', () => ({ select: async () => employee, lean: async () => null }));
  const write = t.mock.method(User, 'findOneAndUpdate', () => ({ select: async () => employee }));
  await updateEmployee(employee._id, { email:'updated@example.org' });
  const [filter, changes] = write.mock.calls[0].arguments;
  assert.equal(filter.email, employee.email);
  assert.equal(changes.$inc.tokenVersion, 1);
  assert.deepEqual(changes.$unset, { setupTokenHash:1, temporaryExpiresAt:1 });
});

test('mail uses a one-time link and provider errors do not leak into logs or UI', async t => {
  const { env } = await import('../src/config/env.js');
  const { sendSetupEmail } = await import('../src/services/email.service.js');
  const token = issueSetup().token;
  const to = 'fixture@example.org';
  const previous = { brevoApiKey: env.brevoApiKey, emailFrom: env.emailFrom };
  t.after(() => Object.assign(env, previous));
  Object.assign(env, { brevoApiKey: 'fixture-only', emailFrom: 'sender@example.org' });
  const logs = [];
  t.mock.method(logger, 'warn', (...details) => logs.push(details));
  const outbound = t.mock.method(globalThis, 'fetch', async () => ({
    ok: false, status: 400, text: async () => 'sensitive-provider-error',
  }));
  const result = await sendSetupEmail({ to, fullName:'Test', token });
  assert.equal(result.sent, false);
  const email = JSON.parse(outbound.mock.calls[0].arguments[1].body);
  assert.ok(email.textContent.includes(origin + '/set-password#' + token));
  assert.ok(!email.textContent.includes('temporary password'));
  for (const value of [token, to, env.brevoApiKey, 'sensitive-provider-error']) {
    assert.ok(!JSON.stringify({ logs, result }).includes(value));
  }
});

test('real HTTP handlers issue, restore and revoke the same signed login cookie', async t => {
  const password = randomBytes(16).toString('hex');
  const actor = staff({ passwordHash: await hashPassword(password) });
  t.mock.method(User, 'findOne', () => ({ select: async () => actor }));
  t.mock.method(User, 'findById', async () => actor);
  t.mock.method(User, 'updateOne', async () => { actor.tokenVersion += 1; return { matchedCount: 1 }; });
  const login = await request('POST', '/auth/login', null, null, {
    payload: { email: actor.email, password },
  });
  assert.equal(login.statusCode, 200);
  const cookie = String(login.getHeader('set-cookie')).split(';')[0];
  const identity = JSON.parse(login.content).data.user;
  assert.equal(identity._id, String(actor._id));
  assert.ok(!('passwordHash' in identity));
  assert.equal((await request('GET', '/auth/me', null, null, { cookie })).statusCode, 200);
  assert.equal((await request('POST', '/auth/logout', null, identity, { cookie })).statusCode, 200);
  assert.equal((await request('GET', '/auth/me', null, null, { cookie })).statusCode, 401);
});

test('admin report, CSV and PDF agree on identity, period and download filenames', async t => {
  const admin = staff({ role: 'admin' });
  const employee = staff({ employeeId: 'EMP-0024', hourlyRate: 500 });
  t.mock.method(User, 'findById', async () => admin);
  t.mock.method(User, 'findOne', filter => {
    assert.equal(filter._id, String(employee._id));
    return { select: async () => employee };
  });
  t.mock.method(Attendance, 'find', () => ({ sort: () => [4, 3.5].map((hours, idx) => ({
    workDate: '2026-12-04', checkIn: new Date(Date.UTC(2026, 11, 4, 4 + 5 * idx)),
    checkOut: new Date(Date.UTC(2026, 11, 4, 4 + 5 * idx) + hours * 3600000),
    status: 'closed', durationSeconds: hours * 3600,
  })) }));
  const path = '/reports/attendance';
  const query = '?employeeId=' + employee._id + '&month=2026-12';
  const response = await request('GET', path + query, admin);
  assert.equal(response.statusCode, 200);
  const report = JSON.parse(response.content).data;
  assert.equal(report.employee.employeeId, employee.employeeId);
  assert.equal(report.totalDaysWorked, 1);
  assert.equal(report.totalFormatted, '7h 30m');
  assert.equal(report.estimatedGrossPay, 3750);
  for (const format of ['csv', 'pdf']) {
    const download = await request('GET', path + '/export' + query + '&format=' + format, admin);
    assert.equal(download.statusCode, 200);
    assert.equal(download.getHeader('content-disposition'), 'attachment; filename="attendance-EMP-0024-2026-12.' + format + '"');
    if (format === 'csv') {
      const text = download.content.toString();
      for (const value of ['EMP-0024', '2026-12', '7h 30m', '3750.00', 'current hourly rate']) assert.ok(text.includes(value));
    } else {
      assert.equal(download.content.subarray(0, 5).toString(), '%PDF-');
    }
  }
});
