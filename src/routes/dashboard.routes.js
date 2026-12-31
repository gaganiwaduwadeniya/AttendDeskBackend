import { Router } from 'express';
import { getSummary } from '../controllers/dashboard.controller.js';
import { enforcePasswordChange, requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, enforcePasswordChange, requireRole('admin'));

router.get('/summary', getSummary);

export default router;
