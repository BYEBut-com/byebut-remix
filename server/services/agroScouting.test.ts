import { describe, it, expect, vi, beforeEach } from 'vitest';
import { distanceToField } from './agroScouting';

describe('agroScouting service helpers', () => {
  describe('distanceToField', () => {
    it('devuelve 0 si la coordenada es idéntica', () => {
      const field = {
        id: 'f-1',
        orgId: 'org-1',
        name: 'Lote Norte',
        boundary: {
          type: 'Polygon' as const,
          coordinates: [
            [
              [-56.1645, -34.9011],
              [-56.16, -34.9011],
              [-56.16, -34.905],
              [-56.1645, -34.905],
              [-56.1645, -34.9011],
            ],
          ],
        },
      };

      const dist = distanceToField(field, -34.903, -56.162);
      expect(dist).toBe(0);
    });

    it('calcula aproximadamente 111 km por grado de latitud de diferencia', () => {
      const field = {
        id: 'f-2',
        orgId: 'org-1',
        name: 'Lote Sur',
        boundary: {
          type: 'Polygon' as const,
          coordinates: [
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
              [0, 0],
            ],
          ],
        },
      };

      // Centro del poligono de ejemplo está en (0.5, 0.5)
      // Probemos un punto a 1 grado exacto de latitud de distancia del centro (0.5, 1.5)
      const dist = distanceToField(field, 1.5, 0.5);
      // Un grado de latitud son ~111 km
      expect(dist).toBeGreaterThan(100);
      expect(dist).toBeLessThan(120);
    });
  });
});
