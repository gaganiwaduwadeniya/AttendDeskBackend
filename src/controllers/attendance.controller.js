import {
  checkInEmployee,
  checkOutEmployee,
  getMonthlyAttendanceSummary,
  getTodayAttendance,
} from '../services/attendance.service.js';

export async function checkIn(req, res) {
  const session = await checkInEmployee(req.user._id);
  res.status(201).json({ success: true, data: { session } });
}

export async function checkOut(req, res) {
  const session = await checkOutEmployee(req.user._id);
  res.json({ success: true, data: { session } });
}

export async function getToday(req, res) {
  const data = await getTodayAttendance(req.user._id);
  res.json({ success: true, data });
}

export async function getHistory(req, res) {
  const data = await getMonthlyAttendanceSummary(req.user._id, req.validated.query.month);
  res.json({ success: true, data });
}
