import { Router } from 'express';
import {
  exportAttendanceReport,
  getAttendanceReport,
  getReportSummary,
} from '../controllers/report.controller.js';
import { enforcePasswordChange, requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  attendanceReportSchema,
  exportAttendanceReportSchema,
  reportSummarySchema,
} from '../validators/report.validator.js';

const router = Router();

router.use(requireAuth, enforcePasswordChange, requireRole('admin'));

router.get('/summary', validate(reportSummarySchema), getReportSummary);
router.get('/attendance', validate(attendanceReportSchema), getAttendanceReport);
router.get('/attendance/export', validate(exportAttendanceReportSchema), exportAttendanceReport);

export default router;
