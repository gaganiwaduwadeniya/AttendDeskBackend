import { z } from 'zod';
import { isValidMonth } from '../utils/time.js';

export const monthQuerySchema = z
  .string()
  .trim()
  .refine((val) => isValidMonth(val), {
    message: 'Month must use YYYY-MM format (e.g. 2026-04).',
  });

export const attendanceHistorySchema = {
  query: z.object({
    month: monthQuerySchema.optional(),
  }),
};
