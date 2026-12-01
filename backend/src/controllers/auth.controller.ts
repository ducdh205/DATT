import { ah } from '../utils/async-handler';
import * as authService from '../services/auth.service';

export const register = ah(async (req, res) => {
  res.status(201).json({ data: await authService.register(req.body) });
});

export const login = ah(async (req, res) => {
  res.json({ data: await authService.login(req.body) });
});

export const me = ah(async (req, res) => {
  res.json({ data: await authService.me(req.user!.id) });
});
