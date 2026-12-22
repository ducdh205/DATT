import * as authService from '../services/auth.service';
import { asyncHandler } from '../utils/request';

export const register = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await authService.register(req.body) });
});

export const login = asyncHandler(async (req, res) => {
  res.json({ data: await authService.login(req.body) });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ data: await authService.me(req.user!.id) });
});

export const updateMe = asyncHandler(async (req, res) => {
  res.json({ data: await authService.updateMe(req.user!.id, req.body) });
});

export const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.user!.id, req.body);
  res.json({ data: { changed: true } });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  await authService.requestPasswordReset(req.body.email);
  res.json({ data: { received: true } });
});
