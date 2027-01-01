import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Attendance } from '../models/Attendance.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { formatDuration, getCurrentMonth, getMonthPrefixRange, getWorkDate } from '../utils/time.js';

function serializeSession(session) {
  const isOpen = session.status === 'open';
  return {
    _id: session._id,
    workDate: session.workDate,
    checkIn: session.checkIn,
    checkOut: session.checkOut,
    status: session.status,
    durationSeconds: isOpen ? 0 : session.durationSeconds,
    durationFormatted: isOpen ? 'In progress' : formatDuration(session.durationSeconds),
    closedBy: session.closedBy,
  };
}

export async function checkInEmployee(user) {
  try {
    return await mongoose.connection.transaction(async session => {
      // Deactivation writes the same document. MongoDB retries a write conflict
      // against the latest account status instead of accepting a late check-in.
      const guard = await User.updateOne({
        _id: user._id, role: 'employee', isActive: true,
        tokenVersion: user.tokenVersion, mustChangePassword: false,
      }, { $inc: { attendanceRevision: 1 } }, { session });
      if (guard.matchedCount !== 1) {
        throw new AppError(401, 'Account changed. Please sign in again.');
      }

      const now = new Date();
      const [record] = await Attendance.create([{
        employee: user._id,
        workDate: getWorkDate(now, env.appTimezone),
        checkIn: now,
        status: 'open',
      }], { session });
      return serializeSession(record);
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(409, 'You already have an open check-in session.');
    }
    throw error;
  }
}

export async function checkOutEmployee(employeeId) {
  const now = new Date();
  const openSession = await Attendance.findOne({ employee: employeeId, status: 'open' });

  if (!openSession) {
    throw new AppError(409, 'No open check-in session found.');
  }

  const durationSeconds = Math.max(
    0,
    Math.floor((now.getTime() - openSession.checkIn.getTime()) / 1000)
  );

  // Atomic filter ensures concurrent check-out requests cannot double-close the same session
  const closedSession = await Attendance.findOneAndUpdate(
    { _id: openSession._id, employee: employeeId, status: 'open' },
    {
      $set: {
        checkOut: now,
        status: 'closed',
        durationSeconds,
        closedBy: 'employee',
      },
    },
    { new: true }
  );

  if (!closedSession) {
    throw new AppError(409, 'No open check-in session found.');
  }

  return serializeSession(closedSession);
}

export async function getTodayAttendance(employeeId) {
  const now = new Date();
  const workDate = getWorkDate(now, env.appTimezone);

  const [todaySessions, activeOpenSession] = await Promise.all([
    Attendance.find({ employee: employeeId, workDate }).sort({ checkIn: 1 }),
    Attendance.findOne({ employee: employeeId, status: 'open' }),
  ]);

  let totalCompletedSeconds = 0;
  let openSessionsCount = 0;
  const serializedSessions = todaySessions.map((session) => {
    if (session.status === 'closed') {
      totalCompletedSeconds += session.durationSeconds;
    } else {
      openSessionsCount += 1;
    }
    return serializeSession(session);
  });

  return {
    workDate,
    timezone: env.appTimezone,
    currentTime: now.toISOString(),
    isCheckedIn: Boolean(activeOpenSession),
    openSession: activeOpenSession ? serializeSession(activeOpenSession) : null,
    sessions: serializedSessions,
    totalCompletedSeconds,
    totalFormatted: formatDuration(totalCompletedSeconds),
    openSessionsCount,
  };
}

export async function getMonthlyAttendanceSummary(employeeId, requestedMonth) {
  const month = requestedMonth || getCurrentMonth(env.appTimezone);
  const { start, end } = getMonthPrefixRange(month);

  const records = await Attendance.find({
    employee: employeeId,
    workDate: { $gte: start, $lte: end },
  }).sort({ workDate: 1, checkIn: 1 });

  const daysMap = new Map();
  let monthlyTotalSeconds = 0;
  let monthlyOpenSessions = 0;

  for (const record of records) {
    if (!daysMap.has(record.workDate)) {
      daysMap.set(record.workDate, {
        workDate: record.workDate,
        sessions: [],
        totalSeconds: 0,
        openSessionsCount: 0,
      });
    }

    const dayEntry = daysMap.get(record.workDate);
    const serialized = serializeSession(record);
    dayEntry.sessions.push(serialized);

    if (record.status === 'closed') {
      dayEntry.totalSeconds += record.durationSeconds;
      monthlyTotalSeconds += record.durationSeconds;
    } else {
      dayEntry.openSessionsCount += 1;
      monthlyOpenSessions += 1;
    }
  }

  const days = Array.from(daysMap.values()).map((day) => ({
    ...day,
    totalFormatted: formatDuration(day.totalSeconds),
  }));

  return {
    month,
    timezone: env.appTimezone,
    days,
    totalDaysWorked: days.filter(day => day.sessions.some(item => item.status === 'closed')).length,
    totalSeconds: monthlyTotalSeconds,
    totalFormatted: formatDuration(monthlyTotalSeconds),
    openSessionsCount: monthlyOpenSessions,
  };
}
