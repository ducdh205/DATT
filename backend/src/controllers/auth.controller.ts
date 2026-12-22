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
