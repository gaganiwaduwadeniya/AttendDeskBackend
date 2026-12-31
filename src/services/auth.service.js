import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { comparePassword, hashPassword } from '../utils/password.js';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  if (!user || !user.isActive) {
    throw new AppError(401, INVALID_CREDENTIALS_MESSAGE);
  }

  const isPasswordValid = await comparePassword(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, INVALID_CREDENTIALS_MESSAGE);
  }

  return user;
}

export async function changeUserPassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !user.isActive) {
    throw new AppError(401, 'Account is not available. Please log in again.');
  }

  const isCurrentValid = await comparePassword(currentPassword, user.passwordHash);
  if (!isCurrentValid) {
    throw new AppError(401, 'Current password is incorrect.');
  }

  if (currentPassword === newPassword) {
    throw new AppError(400, 'New password must be different from your current password.');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  // Invalidates any older JWT cookies issued before this password change
  user.tokenVersion += 1;
  await user.save();

  return user;
}
