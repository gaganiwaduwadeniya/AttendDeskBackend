import { User } from '../models/User.js';
import { Attendance } from '../models/Attendance.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { formatDuration, getCurrentMonth, getMonthPrefixRange } from '../utils/time.js';
import { getMonthlyAttendanceSummary } from './attendance.service.js';

const GROSS_PAY_NOTE = 'Estimate uses the current hourly rate for all months, excluding overtime and deductions.';

export function calculateEstimatedGrossPay(totalSeconds, hourlyRate) {
  if (hourlyRate === null || hourlyRate === undefined || Number.isNaN(Number(hourlyRate))) {
    return null;
  }
  const completedHours = Math.max(0, Number(totalSeconds) || 0) / 3600;
  return Math.round(completedHours * Number(hourlyRate) * 100) / 100;
}

export async function getEmployeeAttendanceReport({ employeeId, month }) {
  // Intentionally includes deactivated employees so historical reports remain accessible
  const employee = await User.findOne({ _id: employeeId, role: 'employee' }).select('+hourlyRate');
  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }

  const summary = await getMonthlyAttendanceSummary(employee._id, month);
  const hourlyRate = employee.hourlyRate ?? null;
  const estimatedGrossPay = calculateEstimatedGrossPay(summary.totalSeconds, hourlyRate);

  return {
    employee: employee.toJSON(),
    ...summary,
    hourlyRate,
    estimatedGrossPay,
    grossPayNote: GROSS_PAY_NOTE,
  };
}

export async function getMonthlyEmployeesSummary(requestedMonth) {
  const month = requestedMonth || getCurrentMonth(env.appTimezone);
  const { start, end } = getMonthPrefixRange(month);

  const [employees, groupedTotals] = await Promise.all([
    User.find({ role: 'employee' }).select('employeeId fullName department isActive hourlyRate').sort({ fullName: 1 }).lean(),
    Attendance.aggregate([
      {
        $match: {
          workDate: { $gte: start, $lte: end },
          status: 'closed',
        },
      },
      {
        $group: {
          _id: '$employee',
          totalSeconds: { $sum: '$durationSeconds' },
          daysWorked: { $addToSet: '$workDate' },
        },
      },
    ]),
  ]);

  const totalsMap = new Map(
    groupedTotals.map((row) => [
      String(row._id),
      { totalSeconds: row.totalSeconds || 0, daysWorked: row.daysWorked.length },
    ])
  );

  let overallSeconds = 0;
  const items = employees.map((emp) => {
    const stats = totalsMap.get(String(emp._id)) || { totalSeconds: 0, daysWorked: 0 };
    overallSeconds += stats.totalSeconds;
    const hourlyRate = emp.hourlyRate ?? null;
    const completedHours = Math.round((stats.totalSeconds / 3600) * 100) / 100;

    return {
      employeeId: emp._id,
      employeeCode: emp.employeeId,
      fullName: emp.fullName,
      department: emp.department,
      isActive: emp.isActive,
      daysWorked: stats.daysWorked,
      totalSeconds: stats.totalSeconds,
      totalHours: completedHours,
      totalFormatted: formatDuration(stats.totalSeconds),
      hourlyRate,
      estimatedGrossPay: calculateEstimatedGrossPay(stats.totalSeconds, hourlyRate),
    };
  });

  return {
    month,
    timezone: env.appTimezone,
    totalSeconds: overallSeconds,
    totalFormatted: formatDuration(overallSeconds),
    grossPayNote: GROSS_PAY_NOTE,
    items,
  };
}
