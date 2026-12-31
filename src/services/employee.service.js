import { User } from '../models/User.js';
import { Attendance } from '../models/Attendance.js';
import { getNextEmployeeId } from '../models/Counter.js';
import { AppError } from '../utils/AppError.js';
import { generateTemporaryPassword, hashPassword } from '../utils/password.js';
import { escapeRegex } from '../utils/regex.js';
import { logger } from '../utils/logger.js';
import { sendTemporaryPasswordEmail } from './email.service.js';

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
    passwordHash,
    role: 'employee',
    mustChangePassword: true,
    isActive: true,
    tokenVersion: 0,
  });

  logger.info('EMPLOYEE', 'Created employee', {
    id: String(employee._id),
    employeeId: employee.employeeId,
    email: employee.email,
  });

  const emailStatus = await sendTemporaryPasswordEmail({
    to: employee.email,
    fullName: employee.fullName,
    employeeId: employee.employeeId,
    temporaryPassword,
    isReset: false,
  });

  logger.info('EMPLOYEE', 'Temporary password email result (create)', {
    employeeId: employee.employeeId,
    email: employee.email,
    emailStatus,
  });

  return { employee: employee.toJSON(), temporaryPassword, emailStatus };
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
    User.find(filter).select('+hourlyRate').sort({ createdAt: -1 }).skip(skip).limit(limit),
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

  if (updates.email) {
    const existing = await User.findOne({ email: updates.email, _id: { $ne: id } }).lean();
    if (existing) {
      throw new AppError(409, 'Another account already uses this email address.');
    }
  }

  const employee = await User.findOneAndUpdate(
    { _id: id, role: 'employee' },
    { $set: updates },
    { new: true, runValidators: true }
  ).select('+hourlyRate');

  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }

  return employee.toJSON();
}

export async function deactivateEmployee(id) {
  const employee = await User.findOneAndUpdate(
    { _id: id, role: 'employee' },
    { $set: { isActive: false }, $inc: { tokenVersion: 1 } },
    { new: true }
  ).select('+hourlyRate');

  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }

  const now = new Date();
  let closedSession = null;
  const openSession = await Attendance.findOne({ employee: employee._id, status: 'open' });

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
      { new: true }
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
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  const employee = await User.findOneAndUpdate(
    { _id: id, role: 'employee' },
    {
      $set: {
        passwordHash,
        mustChangePassword: true,
      },
      $inc: { tokenVersion: 1 },
    },
    { new: true }
  ).select('+hourlyRate');

  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }

  logger.info('EMPLOYEE', 'Password reset for employee', {
    id: String(employee._id),
    employeeId: employee.employeeId,
    email: employee.email,
  });

  const emailStatus = await sendTemporaryPasswordEmail({
    to: employee.email,
    fullName: employee.fullName,
    employeeId: employee.employeeId,
    temporaryPassword,
    isReset: true,
  });

  logger.info('EMPLOYEE', 'Temporary password email result (reset)', {
    employeeId: employee.employeeId,
    email: employee.email,
    emailStatus,
  });

  return { employee: employee.toJSON(), temporaryPassword, emailStatus };
}
