// Run explicitly with npm run test:mongo on a disposable, local rs0 replica set.
// This test never connects to MONGODB_URI from an environment file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Attendance } from '../src/models/Attendance.js';
import { issueSetup, hashPassword } from '../src/utils/password.js';

const dbName = 'attenddesk_test_' + randomBytes(12).toString('hex');
const uri = 'mongodb://127.0.0.1:27017/' + dbName + '?replicaSet=rs0&directConnection=true&serverSelectionTimeoutMS=6000';
Object.assign(process.env, {
  MONGODB_URI: uri, NODE_ENV: 'test', PORT: '5000', TRUST_PROXY_HOPS: '0',
  JWT_SECRET: randomBytes(32).toString('hex'), JWT_EXPIRES_IN: '1h',
  APP_ORIGIN: 'http://localhost:5173', APP_TIMEZONE: 'Asia/Colombo',
  BREVO_API_KEY: '', EMAIL_FROM: '',
});
const { checkInEmployee, checkOutEmployee } = await import('../src/services/attendance.service.js');
const { deactivateEmployee, listEmployeeOptions } = await import('../src/services/employee.service.js');
const { completeSetup } = await import('../src/services/auth.service.js');
const { getMonthlyEmployeesSummary } = await import('../src/services/report.service.js');

function assertOneSuccess(results, status) {
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.statusCode, status);
}

test('MongoDB enforces setup, attendance and account invariants', { timeout: 60000 }, async t => {
  t.after(async () => {
    const db = mongoose.connection.db;
    try {
      if (db && db.databaseName === dbName) await db.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await connectDatabase(uri);
  const indexes = await Attendance.collection.indexes();
  assert.ok(indexes.some(index => index.unique && index.key.employee === 1 &&
    index.partialFilterExpression?.status === 'open'));

  const { token, setupTokenHash, temporaryExpiresAt } = issueSetup();
  const pending = await User.create({
    email: 'fixture@example.org', fullName: 'Test Employee', employeeId: 'EMP-0001',
    passwordHash: await hashPassword(randomBytes(16).toString('hex')), hourlyRate: 500,
    role: 'employee', mustChangePassword: true, setupTokenHash, temporaryExpiresAt,
  });
  const change = () => completeSetup({ token, newPassword: randomBytes(16).toString('hex') });
  assertOneSuccess(await Promise.allSettled([change(), change()]), 400);
  const employee = await User.findById(pending._id);
  assert.equal(employee.tokenVersion, 1);
  assert.equal(employee.mustChangePassword, false);
  const options = await listEmployeeOptions();
  assert.deepEqual(Object.keys(options.items[0]).sort(), ['_id', 'employeeId', 'fullName', 'isActive']);
  const summary = await getMonthlyEmployeesSummary();
  assert.equal(summary.items[0].hourlyRate, 500);

  const start = () => checkInEmployee(employee);
  const finish = () => checkOutEmployee(employee._id);
  const openCount = () => Attendance.countDocuments({ employee: employee._id, status: 'open' });
  assertOneSuccess(await Promise.allSettled([start(), start()]), 409);
  assert.equal(await openCount(), 1);
  assertOneSuccess(await Promise.allSettled([finish(), finish()]), 409);

  await start();
  const failClose = t.mock.method(Attendance, 'findOneAndUpdate', async () => { throw new Error('test close failed'); });
  await assert.rejects(deactivateEmployee(employee._id), /test close failed/);
  failClose.mock.restore();
  assert.equal((await User.findById(employee._id)).isActive, true);
  assert.equal(await openCount(), 1);
  await finish();

  const [punch, deactivate] = await Promise.allSettled([start(), deactivateEmployee(employee._id)]);
  assert.equal(deactivate.status, 'fulfilled');
  if (punch.status === 'rejected') assert.equal(punch.reason.statusCode, 401);
  assert.equal((await User.findById(employee._id)).isActive, false);
  assert.equal(await openCount(), 0);
  await assert.rejects(start(), { statusCode: 401 });
});
