import { z } from 'zod';
import { validateEmail, validatePassword, sanitizeInput } from '@/lib/security';

// Schemas de auth compartidos por AuthenticationForm (/auth, /signup) y
// AuthModal (landing). Antes eran dos copias que derivaban (mensajes,
// transforms de email distintos) — una sola fuente evita drift.

const emailField = z
  .string()
  .min(1, 'Email es requerido')
  .max(254, 'Email demasiado largo')
  .refine((email) => validateEmail(email), {
    message: 'Email inválido',
  })
  .transform((email) => sanitizeInput(email.toLowerCase().trim()));

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(8, 'Mínimo 8 caracteres').max(128, 'Contraseña demasiado larga'),
});

export const registerSchema = z.object({
  fullName: z
    .string()
    .min(2, 'Nombre requerido')
    .max(100, 'Nombre demasiado largo')
    .transform((name) => sanitizeInput(name)),
  email: emailField,
  password: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .max(128, 'Contraseña demasiado larga')
    .refine((password) => validatePassword(password).valid, {
      // validatePassword exige largo+no-común; los mensajes viejos
      // prometían mayúsculas/números que en realidad no se exigen.
      message: 'Mínimo 8 caracteres y que no sea una clave común',
    }),
});

export const forgotSchema = z.object({
  email: emailField,
});

export type LoginFormData = z.infer<typeof loginSchema>;
export type RegisterFormData = z.infer<typeof registerSchema>;
export type ForgotFormData = z.infer<typeof forgotSchema>;

// Medidor de fortaleza de contraseña (misma heurística que usaban ambos
// forms por separado).
export function getPasswordStrength(pass: string) {
  if (!pass) return { score: 0, label: '', color: 'bg-zinc-700' };
  let score = 0;
  if (pass.length >= 8) score += 1;
  if (/[A-Z]/.test(pass)) score += 1;
  if (/[0-9]/.test(pass)) score += 1;
  if (/[^A-Za-z0-9]/.test(pass)) score += 1;

  if (score <= 1) return { score: 25, label: 'Débil', color: 'bg-rose-500' };
  if (score === 2) return { score: 50, label: 'Media', color: 'bg-amber-500' };
  if (score === 3) return { score: 75, label: 'Buena', color: 'bg-emerald-400' };
  return { score: 100, label: 'Excelente', color: 'bg-emerald-500' };
}
