import { z } from 'zod';
import { monthQuerySchema } from './attendance.validator.js';

export const attendanceReportSchema = {
  query: z.object({
    employeeId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Please select a valid employee.'),
    month: monthQuerySchema.optional(),
  }),
};

export const reportSummarySchema = {
  query: z.object({
    month: monthQuerySchema.optional(),
  }),
};

export const exportAttendanceReportSchema = {
  query: z.object({
    employeeId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Please select a valid employee.'),
    month: monthQuerySchema.optional(),
    format: z.enum(['csv', 'pdf']),
  }),
};
