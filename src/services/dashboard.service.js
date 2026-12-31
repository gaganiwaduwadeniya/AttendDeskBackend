import { User } from '../models/User.js';
import { Attendance } from '../models/Attendance.js';
import { env } from '../config/env.js';
import { formatDuration, getCurrentMonth, getMonthPrefixRange, getWorkDate } from '../utils/time.js';

export async function getAdminDashboardSummary() {
  const now = new Date();
  const todayWorkDate = getWorkDate(now, env.appTimezone);
  const currentMonth = getCurrentMonth(env.appTimezone);
  const { start, end } = getMonthPrefixRange(currentMonth);

  const [activeEmployees, checkedInNow, todayTotals, monthTotals] = await Promise.all([
    User.countDocuments({ role: 'employee', isActive: true }),
    Attendance.countDocuments({ status: 'open' }),
    Attendance.aggregate([
      { $match: { workDate: todayWorkDate, status: 'closed' } },
      { $group: { _id: null, totalSeconds: { $sum: '$durationSeconds' } } },
    ]),
    Attendance.aggregate([
      { $match: { workDate: { $gte: start, $lte: end }, status: 'closed' } },
      { $group: { _id: null, totalSeconds: { $sum: '$durationSeconds' } } },
    ]),
  ]);

  const hoursTodaySeconds = todayTotals[0]?.totalSeconds || 0;
  const hoursThisMonthSeconds = monthTotals[0]?.totalSeconds || 0;

  return {
    timezone: env.appTimezone,
    todayWorkDate,
    currentMonth,
    activeEmployees,
    checkedInNow,
    hoursTodaySeconds,
    hoursTodayFormatted: formatDuration(hoursTodaySeconds),
    hoursThisMonthSeconds,
    hoursThisMonthFormatted: formatDuration(hoursThisMonthSeconds),
  };
}
