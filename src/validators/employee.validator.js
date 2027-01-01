import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid employee ID format.');

const phone = z.string().trim().max(30).refine(value =>
  !value || (/^\+?[\d ().-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, ''))),
  'Enter a phone number with 7 to 15 digits, or leave it blank.'
);

const hourlyRateSchema = z
  .union([z.number(), z.string(), z.null()])
  .transform((val) => {
    if (val === null || val === '') return null;
    const num = Number(val);
    return Number.isNaN(num) ? NaN : num;
  })
  .refine((val) => val === null || (Number.isFinite(val) && val >= 0 && val <= 10000000), {
    message: 'Hourly rate must be a number of 0 or more.',
  });

export const employeeIdParamsSchema = {
  params: z.object({
    id: objectIdSchema,
  }),
};

export const createEmployeeSchema = {
  body: z.object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
    email: z.string().trim().max(254).email('Please enter a valid email address.').toLowerCase(),
    phone: phone.optional().default(''),
    department: z.string().trim().min(1, 'Department is required.').max(80),
    designation: z.string().trim().min(1, 'Designation is required.').max(80),
    hourlyRate: hourlyRateSchema.optional().default(null),
  }),
};

export const updateEmployeeSchema = {
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120).optional(),
      email: z.string().trim().max(254).email('Please enter a valid email address.').toLowerCase().optional(),
      phone: phone.optional(),
      department: z.string().trim().min(1, 'Department cannot be empty.').max(80).optional(),
      designation: z.string().trim().min(1, 'Designation cannot be empty.').max(80).optional(),
      hourlyRate: hourlyRateSchema.optional(),
    })
    .strict('Only fullName, email, phone, department, designation, and hourlyRate can be updated.')
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one field to update.',
    }),
};

export const listEmployeesSchema = {
  query: z.object({
    search: z.string().trim().max(100).optional().default(''),
    status: z.enum(['all', 'active', 'inactive']).optional().default('all'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  }),
};
