import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IDE_EDITOR_PREFERENCES,
  parseIDEEditorPreferences,
} from './editorPreferences';

describe('parseIDEEditorPreferences', () => {
  it('uses defaults when stored data is absent or invalid', () => {
    expect(parseIDEEditorPreferences(null)).toEqual(DEFAULT_IDE_EDITOR_PREFERENCES);
    expect(parseIDEEditorPreferences('{')).toEqual(DEFAULT_IDE_EDITOR_PREFERENCES);
    expect(parseIDEEditorPreferences('[]')).toEqual(DEFAULT_IDE_EDITOR_PREFERENCES);
  });

  it('bounds font size and validates each stored preference', () => {
    expect(
      parseIDEEditorPreferences(
        JSON.stringify({
          fontSize: 80,
          theme: 'invalid',
          minimapEnabled: false,
          lineNumbers: 'yes',
          wordWrap: true,
        })
      )
    ).toEqual({
      ...DEFAULT_IDE_EDITOR_PREFERENCES,
      fontSize: 24,
      minimapEnabled: false,
      wordWrap: true,
    });
  });
});
