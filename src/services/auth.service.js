import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { comparePassword, hashPassword, hashSetupToken } from '../utils/password.js';

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash +temporaryExpiresAt');
  if (!user?.isActive || !(await comparePassword(password, user.passwordHash))) {
    throw new AppError(401, 'Invalid email or password.');
  }
  if (user.mustChangePassword && !(user.temporaryExpiresAt > new Date())) {
    throw new AppError(401, 'Temporary password expired. Ask your administrator for a reset.');
  }
  return user;
}

async function replacePassword(filter, newPassword, failure) {
  const passwordHash = await hashPassword(newPassword);
  // Match the observed version at write time, after the asynchronous hash.
  const user = await User.findOneAndUpdate(
    { ...filter, isActive: true, ...(filter.mustChangePassword && { temporaryExpiresAt: { $gt: new Date() } }) },
    {
      $set: { passwordHash, mustChangePassword: false },
      $unset: { temporaryExpiresAt: 1, setupTokenHash: 1 },
      $inc: { tokenVersion: 1 },
    },
    { new: true }
  );
  if (!user) throw failure;
  return user;
}

export async function changeUserPassword(actor, { currentPassword, newPassword }) {
  const stale = new AppError(401, 'Session changed or temporary password expired. Sign in again or ask for a reset.');
  const user = await User.findOne({
    _id: actor._id, isActive: true, tokenVersion: actor.tokenVersion,
  }).select('+passwordHash');
  if (!user) throw stale;
  if (!(await comparePassword(currentPassword, user.passwordHash))) {
    throw new AppError(400, 'Current password is incorrect.', [
      { field: 'currentPassword', message: 'Check your current password.' },
    ]);
  }
  return replacePassword({
    _id: user._id, tokenVersion: user.tokenVersion, mustChangePassword: user.mustChangePassword,
  }, newPassword, stale);
}

export async function completeSetup({ token, newPassword }) {
  const failure = new AppError(400, 'This setup link is invalid or expired. Ask your administrator for a new one.');
  const filter = { setupTokenHash: hashSetupToken(token), mustChangePassword: true, isActive: true };
  const user = await User.findOne({ ...filter, temporaryExpiresAt: { $gt: new Date() } }).select('+passwordHash');
  if (!user) throw failure;
  if (await comparePassword(newPassword, user.passwordHash)) {
    throw new AppError(400, 'Choose a different password.');
  }
  await replacePassword({ ...filter, _id: user._id, tokenVersion: user.tokenVersion }, newPassword, failure);
}

export async function revokeSessions(user) {
  await User.updateOne(
    { _id: user._id, tokenVersion: user.tokenVersion },
    { $inc: { tokenVersion: 1 } }
  );
}
