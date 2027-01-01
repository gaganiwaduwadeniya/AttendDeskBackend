import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { changePasswordSchema, loginSchema } from '../src/validators/auth.validator.js';
import { createEmployeeSchema, updateEmployeeSchema } from '../src/validators/employee.validator.js';
import { attendanceHistorySchema } from '../src/validators/attendance.validator.js';
import { exportAttendanceReportSchema } from '../src/validators/report.validator.js';
import { formatDuration, isValidMonth } from '../src/utils/time.js';
import { comparePassword, generateTemporaryPassword, hashPassword } from '../src/utils/password.js';

describe('Auth validators', () => {
  it('accepts valid login credentials and normalizes email', () => {
    const result = loginSchema.body.safeParse({
      email: '  Fixture.User@example.org ',
      password: 'SecretPassword1',
    });
    assert.equal(result.success, true);
    assert.equal(result.data.email, 'fixture.user@example.org');
  });

  it('rejects invalid email and empty password', () => {
    const result = loginSchema.body.safeParse({ email: 'not-an-email', password: '' });
    assert.equal(result.success, false);
    assert.equal(result.error.issues.length, 2);
  });

  it('rejects weak new password or matching current password', () => {
    const weak = changePasswordSchema.body.safeParse({
      currentPassword: 'OldPassword1',
      newPassword: 'short',
    });
    assert.equal(weak.success, false);

    const same = changePasswordSchema.body.safeParse({
      currentPassword: 'SamePassword1',
      newPassword: 'SamePassword1',
    });
    assert.equal(same.success, false);
  });
});

describe('Employee validators', () => {
  it('validates createEmployee payload', () => {
    const result = createEmployeeSchema.body.safeParse({
      fullName: 'Jane Doe',
      email: 'jane@example.com',
      department: 'Engineering',
      designation: 'Developer',
      hourlyRate: '500',
    });
    assert.equal(result.success, true);
    assert.equal(result.data.hourlyRate, 500);
  });

  it('rejects negative hourly rate and unexpected fields on update', () => {
    const badRate = createEmployeeSchema.body.safeParse({
      fullName: 'Jane Doe',
      email: 'jane@example.com',
      department: 'Engineering',
      designation: 'Developer',
      hourlyRate: -10,
    });
    assert.equal(badRate.success, false);

    const unknownField = updateEmployeeSchema.body.safeParse({
      role: 'admin',
    });
    assert.equal(unknownField.success, false);
  });
});

describe('Attendance & report validators', () => {
  it('validates YYYY-MM month query parameter', () => {
    assert.equal(attendanceHistorySchema.query.safeParse({ month: '2026-12' }).success, true);
    assert.equal(attendanceHistorySchema.query.safeParse({ month: '2026-13' }).success, false);
    assert.equal(attendanceHistorySchema.query.safeParse({ month: '12-2026' }).success, false);
  });

  it('validates report export format enum and employeeId', () => {
    const ok = exportAttendanceReportSchema.query.safeParse({
      employeeId: '6b3618492e3da1adb1d1da46',
      month: '2026-12',
      format: 'pdf',
    });
    assert.equal(ok.success, true);

    const bad = exportAttendanceReportSchema.query.safeParse({
      employeeId: 'invalid-id',
      format: 'xlsx',
    });
    assert.equal(bad.success, false);
  });
});

describe('Utility helpers', () => {
  it('validates months and formats durations', () => {
    assert.equal(isValidMonth('2026-04'), true);
    assert.equal(isValidMonth('2026-00'), false);
    assert.equal(formatDuration(3660), '1h 01m');
    assert.equal(formatDuration(-50), '0h 00m');
  });

  it('generates, hashes, and verifies temporary passwords', async () => {
    const temp = generateTemporaryPassword(12);
    assert.equal(temp.length, 12);
    assert.match(temp, /[A-Z]/);
    assert.match(temp, /[a-z]/);
    assert.match(temp, /\d/);

    const hash = await hashPassword(temp);
    assert.equal(await comparePassword(temp, hash), true);
    assert.equal(await comparePassword('WrongPassword1', hash), false);
  });
});
