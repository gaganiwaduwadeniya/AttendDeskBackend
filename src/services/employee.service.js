import { User } from '../models/User.js';
import { Attendance } from '../models/Attendance.js';
import { getNextEmployeeId } from '../models/Counter.js';
import { AppError } from '../utils/AppError.js';
import { generateTemporaryPassword, hashPassword, issueSetup } from '../utils/password.js';
import { escapeRegex } from '../utils/regex.js';
import mongoose from 'mongoose';
import { sendSetupEmail } from './email.service.js';

const ALLOWED_UPDATE_FIELDS = [
  'fullName',
  'email',
  'phone',
  'department',
  'designation',
  'hourlyRate',
];

export async function createEmployee(payload) {
  const email = payload.email.toLowerCase();
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new AppError(409, 'An account with this email already exists.');
  }

  const { token, setupTokenHash, temporaryExpiresAt } = issueSetup();
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  const employeeId = await getNextEmployeeId();

  const employee = await User.create({
    employeeId,
    fullName: payload.fullName,
    email,
    phone: payload.phone || '',
    department: payload.department,
    designation: payload.designation,
    hourlyRate: payload.hourlyRate ?? null,
    passwordHash, setupTokenHash, temporaryExpiresAt,
    role: 'employee',
    mustChangePassword: true,
    isActive: true,
    tokenVersion: 0,
  });

  const emailStatus = await sendSetupEmail({
    to: employee.email, fullName: employee.fullName, token, isReset: false,
  });
  return { employee: employee.toJSON(), temporaryPassword, emailStatus };
}

export async function listEmployeeOptions() {
  const items = await User.find({ role: 'employee' })
    .select('_id employeeId fullName isActive').sort({ employeeId: 1 }).lean();
  return { items };
}

export async function listEmployees({ search = '', status = 'all', page = 1, limit = 10 }) {
  const filter = { role: 'employee' };

  if (status === 'active') {
    filter.isActive = true;
  } else if (status === 'inactive') {
    filter.isActive = false;
  }

  if (search) {
    filter.fullName = { $regex: escapeRegex(search), $options: 'i' };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    User.find(filter).select('employeeId fullName email department designation isActive mustChangePassword').sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    items: items.map((item) => item.toJSON()),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getEmployeeById(id) {
  const employee = await User.findOne({ _id: id, role: 'employee' }).select('+hourlyRate');
  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }
  return employee.toJSON();
}

export async function updateEmployee(id, payload) {
  const updates = {};
  for (const field of ALLOWED_UPDATE_FIELDS) {
    if (payload[field] !== undefined) {
      updates[field] = field === 'email' ? payload[field].toLowerCase() : payload[field];
    }
  }

  const filter = { _id: id, role: 'employee' };
  let emailChanged = false;
  if (updates.email) {
    const current = await User.findOne({ _id: id, role: 'employee' }).select('email');
    if (!current) throw new AppError(404, 'Employee not found.');
    filter.email = current.email;
    emailChanged = current.email !== updates.email;
    const existing = await User.findOne({ email: updates.email, _id: { $ne: id } }).lean();
    if (existing) {
      throw new AppError(409, 'Another account already uses this email address.');
    }
  }

  const employee = await User.findOneAndUpdate(
    filter,
    {
      $set: updates,
      ...(emailChanged && {
        $unset: { setupTokenHash: 1, temporaryExpiresAt: 1 },
        $inc: { tokenVersion: 1 },
      }),
    },
    { new: true, runValidators: true }
  ).select('+hourlyRate');

  if (!employee) {
    if (filter.email) throw new AppError(409, 'The email changed during editing. Reload the profile and try again.');
    throw new AppError(404, 'Employee not found.');
  }

  return employee.toJSON();
}

export async function deactivateEmployee(id) {
  return mongoose.connection.transaction(session => deactivateAndClose(id, session));
}

async function deactivateAndClose(id, session) {
  const employee = await User.findOneAndUpdate(
    { _id: id, role: 'employee' },
    { $set: { isActive: false }, $inc: { tokenVersion: 1 } },
    { new: true, session }
  ).select('+hourlyRate');

  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }

  const now = new Date();
  let closedSession = null;
  const openSession = await Attendance.findOne({ employee: employee._id, status: 'open' }).session(session);

  if (openSession) {
    const durationSeconds = Math.max(
      0,
      Math.floor((now.getTime() - openSession.checkIn.getTime()) / 1000)
    );
    closedSession = await Attendance.findOneAndUpdate(
      { _id: openSession._id, employee: employee._id, status: 'open' },
      {
        $set: {
          checkOut: now,
          status: 'closed',
          durationSeconds,
          closedBy: 'deactivation',
        },
      },
      { new: true, session }
    );
  }

  return {
    employee: employee.toJSON(),
    closedOpenSession: Boolean(closedSession),
  };
}

export async function activateEmployee(id) {
  const employee = await User.findOneAndUpdate(
    { _id: id, role: 'employee' },
    { $set: { isActive: true } },
    { new: true }
  ).select('+hourlyRate');

  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }

  return employee.toJSON();
}

export async function resetEmployeePassword(id) {
  const { token, setupTokenHash, temporaryExpiresAt } = issueSetup();
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  const employee = await User.findOneAndUpdate(
    { _id: id, role: 'employee' },
    {
      $set: {
        passwordHash, setupTokenHash, temporaryExpiresAt,
        mustChangePassword: true,
      },
      $inc: { tokenVersion: 1 },
    },
    { new: true }
  ).select('+hourlyRate');

  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }

  const emailStatus = await sendSetupEmail({
    to: employee.email, fullName: employee.fullName, token, isReset: true,
  });
  return { employee: employee.toJSON(), temporaryPassword, emailStatus };
}
