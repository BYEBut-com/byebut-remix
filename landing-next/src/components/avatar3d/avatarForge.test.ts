import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AVATAR_SKINS, getAvatarSkinById, normalizeAvatarSkinId } from './avatarCatalog';
import { buildAvatarRig } from './avatarRig';
import { forgeFromSeed } from './avatarForge';
import { avatarMetadata, canonicalSpecJson } from './avatarMint';
import { avatarPersonaFor } from './avatarPersona';

describe('3D avatar catalog and forge', () => {
  it('keeps legacy specs unchanged while binding new specs to a 3D character', () => {
    const legacy = forgeFromSeed('shared-seed');
    const characterSpec = forgeFromSeed('shared-seed', 'book');

    expect(legacy.rig).not.toHaveProperty('character');
    expect(characterSpec.rig.character).toBe('book');
    expect(characterSpec.rig.appearance_variant).toBeGreaterThanOrEqual(0);
    expect(characterSpec.rig.appearance_variant).toBeLessThan(3);
    expect(canonicalSpecJson(legacy)).not.toBe(canonicalSpecJson(characterSpec));
    expect(forgeFromSeed('shared-seed', 'book')).toEqual(characterSpec);
  });

  it('includes the 3D character in new mint metadata only', () => {
    const oldMetadata = avatarMetadata(forgeFromSeed('legacy-seed'), 'hash');
    const newSpec = forgeFromSeed('new-seed', 'moth');
    const newMetadata = avatarMetadata(newSpec, 'hash');

    expect(oldMetadata.attributes).not.toContainEqual({ trait_type: 'Character', value: 'moth' });
    expect(oldMetadata.attributes).not.toContainEqual(
      expect.objectContaining({ trait_type: 'Variant' })
    );
    expect(newMetadata.attributes).toContainEqual({ trait_type: 'Character', value: 'moth' });
    expect(newMetadata.attributes).toContainEqual({
      trait_type: 'Variant',
      value: newSpec.rig.appearance_variant,
    });
  });

  it('gives each new 3D character its own conversational identity', () => {
    for (const character of ['humanoid', 'moth', 'book'] as const) {
      const persona = avatarPersonaFor(character);
      expect(persona.traits.length).toBeGreaterThan(30);
      expect(persona).not.toEqual(avatarPersonaFor('robot'));
    }
  });

  it('uses a stable, bounded structural variant for a seed', () => {
    const variant = forgeFromSeed('avatar-seed', 'humanoid').rig.appearance_variant;

    expect(forgeFromSeed('avatar-seed', 'humanoid').rig.appearance_variant).toBe(variant);
    expect(variant).toBeDefined();
    expect(variant).toBeGreaterThanOrEqual(0);
    expect(variant).toBeLessThan(3);
  });

  it('falls back safely from retired skin identifiers', () => {
    expect(normalizeAvatarSkinId('serafin')).toBe('brujula');
    expect(getAvatarSkinById('removed-skin').id).toBe('brujula');
    expect(normalizeAvatarSkinId('marea')).toBe('marea');
  });

  it('builds compact 3D rigs with expressive eyes for the full selection catalog', () => {
    for (const skin of AVATAR_SKINS) {
      const rig = buildAvatarRig(THREE, {
        character: skin.character,
        appearance_variant: 1,
      });
      let meshCount = 0;
      rig.root.traverse((node) => {
        if (node instanceof THREE.Mesh) meshCount += 1;
      });

      expect(meshCount).toBeGreaterThan(10);
      expect(rig.eyeL.children.length).toBeGreaterThanOrEqual(4);
      expect(rig.eyeR.children.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('preserves version 2 face geometry for existing mints', () => {
    const legacy = buildAvatarRig(THREE, { character: 'robot', rig_version: 2 });
    const current = buildAvatarRig(THREE, { character: 'robot', rig_version: 3 });

    expect(legacy.eyeL.children).toHaveLength(2);
    expect(current.eyeL.children).toHaveLength(4);
  });
});
