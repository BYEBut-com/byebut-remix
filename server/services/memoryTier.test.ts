import { describe, it, expect } from 'vitest';
import {
  classifyMemory,
  shouldPromote,
  evictionCandidates,
  describeTier,
  MEMORY_HIERARCHY,
  tierSpec,
} from '../lib/memoryTier.js';

describe('memoryTier — jerarquía de memoria formal', () => {
  it('declara los 5 tiers en orden velocidad→capacidad', () => {
    expect(MEMORY_HIERARCHY.map((t) => t.tier)).toEqual([
      'registers',
      'l1_cache',
      'l2_cache',
      'ram',
      'disk',
    ]);
    // Latencia decrece, capacidad crece al bajar de tier.
    for (let i = 1; i < MEMORY_HIERARCHY.length; i++) {
      expect(MEMORY_HIERARCHY[i].latency_class).toBeLessThan(MEMORY_HIERARCHY[i - 1].latency_class);
      expect(MEMORY_HIERARCHY[i].capacity_class).toBeLessThan(
        MEMORY_HIERARCHY[i - 1].capacity_class
      );
    }
  });

  it('ephemeral → registers (contexto de una request)', () => {
    expect(classifyMemory({ accesses_per_hour: 0, size_bytes: 10, ephemeral: true })).toBe(
      'registers'
    );
  });

  it('authoritative grande → ram (verdad en Postgres)', () => {
    expect(
      classifyMemory({ accesses_per_hour: 0.1, size_bytes: 1024 * 1024, authoritative: true })
    ).toBe('ram');
  });

  it('caliente + chico → l1_cache; tibio → l2_cache; frío → disk', () => {
    expect(classifyMemory({ accesses_per_hour: 120, size_bytes: 4096 })).toBe('l1_cache');
    expect(classifyMemory({ accesses_per_hour: 5, size_bytes: 1024 * 1024 })).toBe('l2_cache');
    expect(classifyMemory({ accesses_per_hour: 0.001, size_bytes: 10 })).toBe('disk');
    // >64MB nunca es l2_cache aunque sea caliente → cae a ram/disk.
    expect(classifyMemory({ accesses_per_hour: 10, size_bytes: 100 * 1024 * 1024 })).toBe('disk');
  });

  it('shouldPromote solo sube de tier con más acceso', () => {
    expect(shouldPromote('disk', 120, 4096)).toBe(true); // disk → l1
    expect(shouldPromote('l1_cache', 0.001, 4096)).toBe(false); // no baja por esta vía
    expect(shouldPromote('l2_cache', 120, 4096)).toBe(true); // l2 → l1
    expect(shouldPromote('registers', 999, 10)).toBe(false); // ya en el tope
  });

  it('evictionCandidates devuelve los más fríos primero', () => {
    const now = Date.now();
    const H = 3600_000;
    const files = [
      { id: 'hot', mtime_ms: now - 1 * H, size_bytes: 100 },
      { id: 'cold-old', mtime_ms: now - 100 * H, size_bytes: 100 },
      { id: 'cold-mid', mtime_ms: now - 50 * H, size_bytes: 100 },
      { id: 'cold-new', mtime_ms: now - 30 * H, size_bytes: 100 },
    ];
    const evict = evictionCandidates(files, 2, now);
    // maxKeepHot=2, hot=1 → conservar 1 frío (el menos viejo: cold-new).
    expect(evict.map((f) => f.id).sort()).toEqual(['cold-mid', 'cold-old']);
  });

  it('tierSpec y describeTier no rompen', () => {
    expect(tierSpec('ram').latency_class).toBe(2);
    expect(describeTier('l2_cache')).toContain('l2_cache');
  });
});
