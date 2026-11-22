import { describe, expect, it } from 'vitest';
import { buildReelTrack, REEL_SAMPLE_HZ, type ReelTrackSpec } from './reelEngine';

const strip = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];

const base: ReelTrackSpec = {
  strip,
  from: -20,
  to: 9,
  duration: 1700,
  delay: 0,
};

describe('buildReelTrack', () => {
  it('arranca en `from` y termina exactamente en `to`', () => {
    const t = buildReelTrack(base);
    expect(t.samples[0]).toBe(base.from);
    expect(t.samples[t.samples.length - 1]).toBe(base.to);
    expect(t.samples[t.durIdx]).toBe(base.to);
  });

  it('recorre la distancia completa (29 celdas) en la duración dada', () => {
    const t = buildReelTrack(base);
    const expectedN = Math.ceil((base.duration / 1000) * REEL_SAMPLE_HZ);
    expect(t.durIdx).toBe(expectedN);
    // La posición en durIdx es `to`: la distancia recorrida es exacta.
    expect(t.samples[t.durIdx] - t.samples[0]).toBeCloseTo(base.to - base.from, 5);
  });

  it('es monótona creciente durante el giro (sin retrocesos)', () => {
    const t = buildReelTrack(base);
    for (let i = 1; i <= t.durIdx; i++) {
      expect(t.samples[i]).toBeGreaterThanOrEqual(t.samples[i - 1] - 1e-4);
    }
  });

  it('tiene bounce amortiguado post-stop (overshoot hacia adelante)', () => {
    const t = buildReelTrack({ ...base, bounceCells: 0.13 });
    let maxAfter = -Infinity;
    for (let i = t.durIdx; i < t.samples.length; i++) {
      maxAfter = Math.max(maxAfter, t.samples[i]);
    }
    // Debe pasar de `to` (overshoot) y volver.
    expect(maxAfter).toBeGreaterThan(base.to);
    expect(t.samples[t.samples.length - 1]).toBe(base.to);
  });

  it('el creep produce un tramo final más lento que el crucero', () => {
    const normal = buildReelTrack(base);
    const creep = buildReelTrack({
      ...base,
      duration: 3200,
      creep: { ms: 900, ratio: 0.09 },
      decelMs: 800,
    });
    const speedAt = (t: ReturnType<typeof buildReelTrack>, frac: number) => {
      const i = Math.floor(t.durIdx * frac);
      return (t.samples[i + 1] - t.samples[i]) * REEL_SAMPLE_HZ;
    };
    // En el último 10% del giro, el creep va notablemente más lento.
    expect(speedAt(creep, 0.97)).toBeLessThan(speedAt(normal, 0.97) * 0.5);
  });

  it('es determinista: mismo spec → mismas samples', () => {
    const a = buildReelTrack(base);
    const b = buildReelTrack(base);
    expect(Array.from(a.samples)).toEqual(Array.from(b.samples));
  });

  it('distancia cero no explota (rodillo quieto)', () => {
    const t = buildReelTrack({ ...base, from: 5, to: 5 });
    expect(t.samples[t.samples.length - 1]).toBe(5);
  });
});
