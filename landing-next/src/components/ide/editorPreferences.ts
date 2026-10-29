export type IDEEditorTheme = 'dark' | 'light' | 'high-contrast';

export interface IDEEditorPreferences {
  fontSize: number;
  theme: IDEEditorTheme;
  minimapEnabled: boolean;
  lineNumbers: boolean;
  wordWrap: boolean;
  renderWhitespace: boolean;
  bracketPairColorization: boolean;
  indentGuides: boolean;
  folding: boolean;
  smoothScrolling: boolean;
  fontLigatures: boolean;
}

export const IDE_EDITOR_PREFERENCES_KEY = 'byebut-ide-editor-preferences';

export const DEFAULT_IDE_EDITOR_PREFERENCES: IDEEditorPreferences = {
  fontSize: 13,
  theme: 'dark',
  minimapEnabled: true,
  lineNumbers: true,
  wordWrap: false,
  renderWhitespace: false,
  bracketPairColorization: true,
  indentGuides: true,
  folding: true,
  smoothScrolling: true,
  fontLigatures: true,
};

type BooleanPreferenceKey = Exclude<keyof IDEEditorPreferences, 'fontSize' | 'theme'>;

export function parseIDEEditorPreferences(value: string | null): IDEEditorPreferences {
  if (!value) return DEFAULT_IDE_EDITOR_PREFERENCES;

  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_IDE_EDITOR_PREFERENCES;
    }

    const settings = parsed as Record<string, unknown>;
    const theme =
      settings.theme === 'light' || settings.theme === 'high-contrast'
        ? settings.theme
        : DEFAULT_IDE_EDITOR_PREFERENCES.theme;

    return {
      fontSize:
        typeof settings.fontSize === 'number' && Number.isFinite(settings.fontSize)
          ? Math.min(24, Math.max(10, Math.round(settings.fontSize)))
          : DEFAULT_IDE_EDITOR_PREFERENCES.fontSize,
      theme,
      minimapEnabled: readBoolean(settings, 'minimapEnabled'),
      lineNumbers: readBoolean(settings, 'lineNumbers'),
      wordWrap: readBoolean(settings, 'wordWrap'),
      renderWhitespace: readBoolean(settings, 'renderWhitespace'),
      bracketPairColorization: readBoolean(settings, 'bracketPairColorization'),
      indentGuides: readBoolean(settings, 'indentGuides'),
      folding: readBoolean(settings, 'folding'),
      smoothScrolling: readBoolean(settings, 'smoothScrolling'),
      fontLigatures: readBoolean(settings, 'fontLigatures'),
    };
  } catch {
    return DEFAULT_IDE_EDITOR_PREFERENCES;
  }
}

function readBoolean(settings: Record<string, unknown>, key: BooleanPreferenceKey): boolean {
  const value = settings[key];
  return typeof value === 'boolean' ? value : DEFAULT_IDE_EDITOR_PREFERENCES[key];
}
