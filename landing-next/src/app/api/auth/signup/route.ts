import { POST as registerHandler } from '../register/route';

/**
 * POST /api/auth/signup
 * Alias directo de /api/auth/register para retrocompatibilidad
 */
export const POST = registerHandler;
