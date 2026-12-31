import { Router } from 'express';
import { checkIn, checkOut, getHistory, getToday } from '../controllers/attendance.controller.js';
import { enforcePasswordChange, requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { attendanceHistorySchema } from '../validators/attendance.validator.js';

const router = Router();

router.use(requireAuth, enforcePasswordChange, requireRole('employee'));

router.post('/check-in', checkIn);
router.post('/check-out', checkOut);
router.get('/today', getToday);
router.get('/history', validate(attendanceHistorySchema), getHistory);

export default router;
