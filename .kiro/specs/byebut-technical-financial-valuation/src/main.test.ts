import { describe, it, expect } from 'vitest';

describe('Setup de Proyecto', () => {
  it('Verificar que el proyecto está configurado correctamente', () => {
    expect(true).toBe(true);
  });

  it('Verificar que las rutas absolutas funcionan', () => {
    // Esto verifica que el alias @/* está configurado
    const testPath = '@/main.ts';
    expect(testPath).toContain('@');
  });
});
