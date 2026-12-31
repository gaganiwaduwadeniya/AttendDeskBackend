import {
  getEmployeeAttendanceReport,
  getMonthlyEmployeesSummary,
} from '../services/report.service.js';
import { buildAttendanceCsv, buildAttendancePdfBuffer } from '../utils/export.js';

function safeFileSegment(value) {
  return String(value || 'employee').replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function getAttendanceReport(req, res) {
  const data = await getEmployeeAttendanceReport(req.validated.query);
  res.json({ success: true, data });
}

export async function getReportSummary(req, res) {
  const data = await getMonthlyEmployeesSummary(req.validated.query.month);
  res.json({ success: true, data });
}

export async function exportAttendanceReport(req, res) {
  const { employeeId, month, format } = req.validated.query;
  const report = await getEmployeeAttendanceReport({ employeeId, month });
  const baseName = `attendance-${safeFileSegment(report.employee.employeeId || employeeId)}-${safeFileSegment(report.month)}`;

  if (format === 'csv') {
    const csvContent = buildAttendanceCsv(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.csv"`);
    res.send(csvContent);
    return;
  }

  const pdfBuffer = await buildAttendancePdfBuffer(report);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${baseName}.pdf"`);
  res.send(pdfBuffer);
}
