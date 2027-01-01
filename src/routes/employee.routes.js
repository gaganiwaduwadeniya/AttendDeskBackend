import { Router } from 'express';
import {
  activate,
  create,
  deactivate,
  getById,
  list,
  options,
  resetPassword,
  update,
} from '../controllers/employee.controller.js';
import { enforcePasswordChange, requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createEmployeeSchema,
  employeeIdParamsSchema,
  listEmployeesSchema,
  updateEmployeeSchema,
} from '../validators/employee.validator.js';

const router = Router();

router.use(requireAuth, enforcePasswordChange, requireRole('admin'));

router.post('/', validate(createEmployeeSchema), create);
router.get('/', validate(listEmployeesSchema), list);
router.get('/options', options);
router.get('/:id', validate(employeeIdParamsSchema), getById);
router.patch('/:id', validate(updateEmployeeSchema), update);
router.patch('/:id/deactivate', validate(employeeIdParamsSchema), deactivate);
router.patch('/:id/activate', validate(employeeIdParamsSchema), activate);
router.post('/:id/reset-password', validate(employeeIdParamsSchema), resetPassword);

export default router;
