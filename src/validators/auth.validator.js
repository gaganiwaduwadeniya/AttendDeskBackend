import { z } from 'zod';

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
    password: z.string().min(1, 'Password is required.'),
  }),
};

export const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, 'Current password is required.'),
      newPassword: z
        .string()
        .min(8, 'New password must be at least 8 characters long.')
        .regex(/[A-Za-z]/, 'New password must contain at least one letter.')
        .regex(/\d/, 'New password must contain at least one number.'),
    })
    .refine((data) => data.newPassword !== data.currentPassword, {
      message: 'New password must be different from your current password.',
      path: ['newPassword'],
    }),
};
