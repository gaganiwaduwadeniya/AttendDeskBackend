import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { changePasswordSchema } from '../src/validators/auth.validator.js';
import { createEmployeeSchema } from '../src/validators/employee.validator.js';
import { buildAttendanceCsv } from '../src/utils/export.js';

Object.assign(process.env, {
  MONGODB_URI: 'mongodb://127.0.0.1/unused', NODE_ENV: 'test',
  JWT_SECRET: randomBytes(32).toString('hex'), JWT_EXPIRES_IN: '1h',
  APP_ORIGIN: 'http://localhost:5173', APP_TIMEZONE: 'Asia/Colombo',
  BREVO_API_KEY: '', EMAIL_FROM: '', PORT: '5000', TRUST_PROXY_HOPS: '0',
});
const { Attendance } = await import('../src/models/Attendance.js');
const { getMonthlyAttendanceSummary } = await import('../src/services/attendance.service.js');
const { verifyOriginOnStateChange } = await import('../src/middleware/auth.js');

test('new passwords respect the bcrypt UTF-8 byte limit', () => {
  const parse = newPassword => changePasswordSchema.body.safeParse({ currentPassword: 'old', newPassword }).success;
  assert.equal(parse('é'.repeat(35) + 'x9'), true);
  assert.equal(parse('é'.repeat(36) + 'x9'), false);
});
test('phone is optional but nonempty numbers require a plausible digit count', () => {
  const valid = phone => createEmployeeSchema.body.safeParse({
    fullName: 'Test User', department: 'HR', designation: 'Staff', email: 'staff@example.org', phone,
  }).success;
  assert.ok(valid('') && valid('+94 77 123 4567'));
  assert.equal(valid('no number'), false);
});
test('only configured write origins are accepted, even with AJAX headers', () => {
  for (const origin of ['http://localhost:5173', 'https://other.invalid', undefined]) {
    const req = { method: 'POST', get: key => ({ origin, 'x-requested-with': 'XMLHttpRequest' })[key] };
    const result = verifyOriginOnStateChange(req, null, err => err?.statusCode ?? 200);
    assert.equal(result, origin === 'http://localhost:5173' ? 200 : 403);
  }
});
test('open sessions stay visible but only completed days count, with dated overnight exports', async t => {
  const closed = { workDate: '2026-12-30', status: 'closed', durationSeconds: 5400,
    checkIn: new Date('2026-12-30T18:00:00Z'), checkOut: new Date('2026-12-30T19:30:00Z') };
  t.mock.method(Attendance, 'find', () => ({ sort: () => [
    closed, {workDate:'2026-12-31', status:'open', checkIn:new Date('2026-12-31T14:00Z')},
  ] }));
  const result = await getMonthlyAttendanceSummary('example', '2026-12');
  assert.equal(result.totalDaysWorked, 1);
  assert.equal(result.days.length, 2);
  assert.equal(result.totalFormatted, '1h 30m');
  const csv = buildAttendanceCsv({ ...result, employee:{}, hourlyRate:null, estimatedGrossPay:null });
  assert.match(csv, /2026-12-31 01:00:00 AM/);
});
