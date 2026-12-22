import { z } from 'zod';

const name = z.string().trim().min(1).max(100);
const email = z.string().trim().toLowerCase().email();
const newPassword = z.string().min(8).max(100);
// Bắt buộc: khách và chủ nhà cần gọi được cho nhau.
export const phone = z.string().trim().max(20).regex(/^\+?[\d\s.-]{9,16}$/, 'Số điện thoại chưa đúng');

export const registerSchema = z.object({
  name,
  email,
  password: newPassword,
  phone,
  role: z.enum(['guest', 'host']),
});

export const loginSchema = z.object({ email, password: z.string().min(1) });
export const updateMeSchema = z.object({ name, phone }).partial();
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(100), newPassword });
export const forgotPasswordSchema = z.object({ email });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
