// ByeBut AI — translation result viewer.
// Opened automatically after POST /api/v1/game-dev/translate succeeds.
// Shows translated_code read-only, metadata (confidence/source/warnings/
// degraded) and saves the code with the extension matching target_language
// (csharp→.cs, cpp→.cpp, gdscript→.gd) under Assets/Byebut/Scripts/.

using System;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace ByeBut.AI
{
    public class ByebutTranslatorWindow : EditorWindow
    {
        Vector2 _scroll;
        string _code = "";
        string _sourceLang = "";
        string _targetLang = "";
        float _confidence;
        string _source = "";
        string[] _warnings = new string[0];
        string _degraded = "";
        bool _cached;
        string _savedPath = "";

        /// <summary>File extension for a target language.</summary>
        public static string ExtensionFor(string language)
        {
            switch ((language ?? "").ToLowerInvariant())
            {
                case "csharp": return ".cs";
                case "cpp": return ".cpp";
                case "gdscript": return ".gd";
                default: return ".txt";
            }
        }

        /// <summary>Opens (or focuses) the window and loads a translation result.</summary>
        public static ByebutTranslatorWindow Show(
            string code, string sourceLang, string targetLang,
            float confidence, string source, string[] warnings,
            string degraded, bool cached)
        {
            var win = GetWindow<ByebutTranslatorWindow>(false, "ByeBut Translate", true);
            win._code = code ?? "";
            win._sourceLang = sourceLang ?? "";
            win._targetLang = targetLang ?? "";
            win._confidence = confidence;
            win._source = source ?? "";
            win._warnings = warnings ?? new string[0];
            win._degraded = degraded ?? "";
            win._cached = cached;
            win._savedPath = "";
            win.Repaint();
            return win;
        }

        void OnGUI()
        {
            EditorGUILayout.LabelField(
                $"Translation: {_sourceLang} → {_targetLang}", EditorStyles.boldLabel);

            EditorGUILayout.BeginHorizontal();
            GUILayout.Label(
                $"confidence: {_confidence:0.00} | source: {_source}{(_cached ? " (cached)" : "")}",
                EditorStyles.miniLabel);
            EditorGUILayout.EndHorizontal();
            if (!string.IsNullOrEmpty(_degraded))
                EditorGUILayout.HelpBox("Degraded (fallback): " + _degraded, MessageType.Warning);
            foreach (var w in _warnings)
                EditorGUILayout.HelpBox(w, MessageType.Info);

            _scroll = EditorGUILayout.BeginScrollView(_scroll);
            EditorGUI.BeginDisabledGroup(true);
            EditorGUILayout.TextArea(_code, EditorStyles.textField, GUILayout.ExpandHeight(true));
            EditorGUI.EndDisabledGroup();
            EditorGUILayout.EndScrollView();

            EditorGUILayout.Space(4);
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button("Save to Assets/Byebut/Scripts", GUILayout.Width(200)))
                SaveCode();
            if (!string.IsNullOrEmpty(_savedPath) && GUILayout.Button("Ping", GUILayout.Width(60)))
                EditorGUIUtility.PingObject(AssetDatabase.LoadAssetAtPath<UnityEngine.Object>(_savedPath));
            GUILayout.Label(_savedPath, EditorStyles.miniLabel);
            EditorGUILayout.EndHorizontal();
        }

        /// <summary>
        /// Static save helper — writes translated code under
        /// Assets/Byebut/Scripts/ with a provenance header. Returns asset path.
        /// </summary>
        public static string SaveTranslatedCode(
            string code, string sourceLang, string targetLang,
            float confidence, string source, bool cached)
        {
            string ext = ExtensionFor(targetLang);
            string fileName = $"Translated_{sourceLang}_to_{targetLang}_{DateTime.Now:yyyyMMdd-HHmmss}{ext}";

            string header;
            switch ((targetLang ?? "").ToLowerInvariant())
            {
                case "csharp": header = "//"; break;
                case "cpp": header = "//"; break;
                case "gdscript": header = "#"; break;
                default: header = "//"; break;
            }
            string contents =
                $"{header} ByeBut AI translation {sourceLang} → {targetLang} " +
                $"| confidence {confidence:0.00} | source {source}" +
                (cached ? " (cached)" : "") + "\n" + (code ?? "");

            return ByebutAssetSaver.SaveTextFile("Scripts", fileName, contents);
        }

        void SaveCode()
        {
            try
            {
                _savedPath = SaveTranslatedCode(
                    _code, _sourceLang, _targetLang, _confidence, _source, _cached);
                Debug.Log($"[ByeButAI] Translated code saved to {_savedPath}");
            }
            catch (Exception e)
            {
                EditorUtility.DisplayDialog("ByeBut AI", "Failed to save code: " + e.Message, "OK");
            }
        }
    }
}
