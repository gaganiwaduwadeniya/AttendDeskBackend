import { changeUserPassword, completeSetup, loginUser, revokeSessions } from '../services/auth.service.js';
import { clearAuthCookie, setAuthCookie } from '../utils/jwt.js';

export async function login(req, res) {
  const user = await loginUser(req.validated.body);
  setAuthCookie(res, user);
  res.json({
    success: true,
    data: { user: user.toJSON() },
  });
}

export async function logout(req, res) {
  await revokeSessions(req.user);
  clearAuthCookie(res);
  res.json({
    success: true,
    data: { message: 'Logged out successfully.' },
  });
}

export async function getMe(req, res) {
  res.json({
    success: true,
    data: { user: req.user.toJSON() },
  });
}

export async function changePassword(req, res) {
  const updatedUser = await changeUserPassword(req.user, req.validated.body);
  // Issue a fresh cookie so the user stays signed in with the new tokenVersion
  setAuthCookie(res, updatedUser);
  res.json({
    success: true,
    data: { user: updatedUser.toJSON() },
  });
}

export async function setupPassword(req, res) {
  await completeSetup(req.validated.body);
  res.json({ success: true, data: { message: 'Password set. Sign in to continue.' } });
}
