import { z } from 'zod';
import bcrypt from 'bcryptjs';

const email = z.string().trim().max(254).email('Please enter a valid email address.').toLowerCase();
const newPassword = z.string().min(8, 'New password must be at least 8 characters long.')
  .regex(/[A-Za-z]/, 'New password must contain at least one letter.')
  .regex(/\d/, 'New password must contain at least one number.')
  .refine(value => !bcrypt.truncates(value), 'Password must fit within 72 UTF-8 bytes.');

export const seedSchema = z.object({
  ADMIN_EMAIL: email,
  ADMIN_PASSWORD: newPassword.refine(value => value.length >= 16 && value.trim() === value),
});

export const loginSchema = {
  body: z.object({ email, password: z.string().min(1, 'Password is required.') }),
};

export const setupSchema = {
  body: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), newPassword }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword,
  }).refine(data => data.newPassword !== data.currentPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  }),
};
