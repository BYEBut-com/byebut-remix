// ByeBut AI — main EditorWindow (Window > ByeBut AI)
//
// Connects the Unity Editor to rust-game-dev-sidecar:
//   GET  /health                        → connection test
//   POST /api/v1/assets/generate        → PNG/JPG/WebP base64 → Assets/Byebut/
//   POST /api/v1/game-dev/design        → GDD markdown → Assets/Byebut/Docs/
//   POST /api/v1/game-dev/translate     → code → Assets/Byebut/Scripts/
//
// LIMITATION (documented in README): LLM endpoints can take minutes. The
// awaits don't freeze the editor loop, but the window stays busy and a
// progress bar is shown; UnityWebRequest runs on the main thread.

using System;
using System.Diagnostics;
using UnityEditor;
using UnityEngine;

namespace ByeBut.AI
{
    public class ByebutAIPanel : EditorWindow
    {
        // ---------- connection ----------
        [SerializeField] string _sidecarUrl = "http://127.0.0.1:8090";
        [SerializeField] string _status = "Not tested";
        bool _connected;

        // ---------- shared ----------
        bool _busy;
        string _lastError = "";
        Vector2 _scroll;

        // ---------- assets ----------
        [SerializeField] string _assetPrompt = "";
        [SerializeField] int _outputTypeIndex = 0;   // image | video
        [SerializeField] int _formatIndex = 0;       // square|hd|portrait|story|custom
        [SerializeField] int _qualityIndex = 1;      // draft|standard|cinematic
        [SerializeField] int _customWidth = 512;
        [SerializeField] int _customHeight = 512;
        [SerializeField] bool _importAsSprite = true;
        [SerializeField] string _lastAssetPath = "";
        [SerializeField] string _lastAssetInfo = "";

        // ---------- design doc ----------
        [SerializeField] string _designPrompt = "";
        [SerializeField] string _designGenre = "";
        [SerializeField] string _designPlatform = "PC";
        [SerializeField] string _designAudience = "";
        [SerializeField] bool _designFast = false;
        [SerializeField] string _designResult = "";
        [SerializeField] string _designMeta = "";
        [SerializeField] string _designSavedPath = "";
        string _designSource, _designDegraded;
        bool _designCached;
        Vector2 _designScroll;

        // ---------- translate ----------
        static readonly string[] Languages = { "csharp", "cpp", "gdscript" };
        [SerializeField] int _srcLangIndex = 0;
        [SerializeField] int _tgtLangIndex = 1;
        [SerializeField] string _sourceCode = "";
        [SerializeField] string _translateContext = "";
        [SerializeField] bool _translateFast = false;
        [SerializeField] string _translateResult = "";
        [SerializeField] string _translateMeta = "";
        [SerializeField] string _translateSavedPath = "";
        Vector2 _translateScroll;

        static readonly string[] OutputTypes = { "image", "video" };
        static readonly string[] Formats = { "square", "hd", "portrait", "story", "custom" };
        static readonly string[] Qualities = { "draft", "standard", "cinematic" };

        [MenuItem("Window/ByeBut AI")]
        public static void Open()
        {
            GetWindow<ByebutAIPanel>(false, "ByeBut AI", true);
        }

        void OnEnable()
        {
            minSize = new Vector2(360, 480);
        }

        ByebutApiClient Client => new ByebutApiClient(_sidecarUrl);

        void OnGUI()
        {
            DrawConnectionBar();
            _scroll = EditorGUILayout.BeginScrollView(_scroll);

            DrawAssetsSection();
            EditorGUILayout.Space(8);
            DrawDesignSection();
            EditorGUILayout.Space(8);
            DrawTranslateSection();

            EditorGUILayout.EndScrollView();

            if (!string.IsNullOrEmpty(_lastError))
            {
                EditorGUILayout.HelpBox(_lastError, MessageType.Error);
                if (GUILayout.Button("Clear error", GUILayout.Width(100)))
                    _lastError = "";
            }
        }

        // ================= connection =================

        void DrawConnectionBar()
        {
            EditorGUILayout.LabelField("ByeBut AI — rust-game-dev-sidecar", EditorStyles.boldLabel);
            EditorGUILayout.BeginHorizontal();
            _sidecarUrl = EditorGUILayout.TextField(_sidecarUrl, GUILayout.MinWidth(180));
            GUI.enabled = !_busy;
            if (GUILayout.Button("Test connection", GUILayout.Width(110)))
                _ = TestConnection();
            GUI.enabled = true;
            GUILayout.Label(_status, EditorStyles.miniLabel);
            EditorGUILayout.EndHorizontal();
        }

        async System.Threading.Tasks.Task TestConnection()
        {
            _busy = true; _lastError = "";
            try
            {
                var sw = Stopwatch.StartNew();
                var health = await Client.GetHealth();
                _connected = health != null && health.status == "healthy";
                _status = _connected
                    ? $"OK — {health.service} v{health.version} ({sw.ElapsedMilliseconds} ms)"
                    : $"Unexpected response: status={health?.status}";
            }
            catch (Exception e)
            {
                _connected = false;
                _status = "Failed";
                _lastError = e.Message;
            }
            finally { _busy = false; }
        }

        // ================= assets =================

        void DrawAssetsSection()
        {
            EditorGUILayout.LabelField("Assets (image generation)", EditorStyles.boldLabel);

            _assetPrompt = EditorGUILayout.TextArea(_assetPrompt, GUILayout.Height(42));

            EditorGUILayout.BeginHorizontal();
            _outputTypeIndex = EditorGUILayout.Popup("Output", _outputTypeIndex, OutputTypes, GUILayout.Width(220));
            _formatIndex = EditorGUILayout.Popup("Format", _formatIndex, Formats, GUILayout.Width(220));
            _qualityIndex = EditorGUILayout.Popup("Quality", _qualityIndex, Qualities, GUILayout.Width(220));
            EditorGUILayout.EndHorizontal();

            if (Formats[_formatIndex] == "custom")
            {
                EditorGUILayout.BeginHorizontal();
                _customWidth = EditorGUILayout.IntField("Width", _customWidth, GUILayout.Width(220));
                _customHeight = EditorGUILayout.IntField("Height", _customHeight, GUILayout.Width(220));
                EditorGUILayout.EndHorizontal();
            }

            _importAsSprite = EditorGUILayout.Toggle("Import as Sprite (2D)", _importAsSprite);

            GUI.enabled = !_busy && !string.IsNullOrWhiteSpace(_assetPrompt);
            if (GUILayout.Button("Generate asset"))
                _ = GenerateAsset();
            GUI.enabled = true;

            if (!string.IsNullOrEmpty(_lastAssetInfo))
                EditorGUILayout.HelpBox(_lastAssetInfo, MessageType.Info);
            if (!string.IsNullOrEmpty(_lastAssetPath))
            {
                EditorGUILayout.BeginHorizontal();
                GUILayout.Label("Saved: " + _lastAssetPath, EditorStyles.miniLabel);
                if (GUILayout.Button("Ping", GUILayout.Width(50)))
                    EditorGUIUtility.PingObject(AssetDatabase.LoadAssetAtPath<UnityEngine.Object>(_lastAssetPath));
                EditorGUILayout.EndHorizontal();
            }
        }

        async System.Threading.Tasks.Task GenerateAsset()
        {
            _busy = true; _lastError = ""; _lastAssetInfo = "";
            var sw = Stopwatch.StartNew();
            try
            {
                EditorUtility.DisplayProgressBar("ByeBut AI", "Generating asset…", 0.5f);
                string format = Formats[_formatIndex];
                int w = format == "custom" ? _customWidth : 0;
                int h = format == "custom" ? _customHeight : 0;
                var resp = await Client.GenerateAsset(
                    _assetPrompt, OutputTypes[_outputTypeIndex], format,
                    Qualities[_qualityIndex], w, h);

                if (resp == null) throw new Exception("Empty response from sidecar.");
                if (!resp.success)
                    throw new Exception("Generation failed: " + (resp.error ?? "unknown error"));
                if (string.IsNullOrEmpty(resp.asset_data))
                    throw new Exception("Response OK but asset_data is empty.");

                string path = ByebutAssetSaver.SaveImage(
                    resp.asset_data, resp.asset_id, _importAsSprite);
                _lastAssetPath = path;

                var m = resp.metadata;
                _lastAssetInfo =
                    $"Saved {path} — {sw.ElapsedMilliseconds} ms" +
                    (m != null
                        ? $" | {m.width}x{m.height} {m.format} {m.size_bytes} B" +
                          $" | carbon {m.carbon_footprint_g:0.##} g CO₂e"
                        : "");
                UnityEngine.Debug.Log($"[ByeButAI] Asset saved: {_lastAssetInfo}");
            }
            catch (Exception e)
            {
                _lastError = e.Message;
                UnityEngine.Debug.LogError("[ByeButAI] " + e);
            }
            finally
            {
                EditorUtility.ClearProgressBar();
                _busy = false;
            }
        }

        // ================= design doc =================

        void DrawDesignSection()
        {
            EditorGUILayout.LabelField("Design Doc (GDD)", EditorStyles.boldLabel);

            _designPrompt = EditorGUILayout.TextField("Concept", _designPrompt);
            EditorGUILayout.BeginHorizontal();
            _designGenre = EditorGUILayout.TextField("Genre", _designGenre, GUILayout.Width(220));
            _designPlatform = EditorGUILayout.TextField("Platform", _designPlatform, GUILayout.Width(220));
            _designAudience = EditorGUILayout.TextField("Audience", _designAudience, GUILayout.Width(220));
            EditorGUILayout.EndHorizontal();
            _designFast = EditorGUILayout.Toggle("Fast (small model)", _designFast);

            GUI.enabled = !_busy && !string.IsNullOrWhiteSpace(_designPrompt);
            if (GUILayout.Button("Generate design doc"))
                _ = GenerateDesign();
            GUI.enabled = true;

            if (!string.IsNullOrEmpty(_designResult))
            {
                EditorGUILayout.LabelField("Result (markdown):", EditorStyles.miniBoldLabel);
                _designScroll = EditorGUILayout.BeginScrollView(_designScroll, GUILayout.Height(140));
                EditorGUI.BeginDisabledGroup(true);
                EditorGUILayout.TextArea(_designResult, GUILayout.ExpandHeight(true));
                EditorGUI.EndDisabledGroup();
                EditorGUILayout.EndScrollView();

                EditorGUILayout.BeginHorizontal();
                if (GUILayout.Button("Save as .md", GUILayout.Width(100)))
                    SaveDesignDoc();
                if (GUILayout.Button("Open window", GUILayout.Width(100)))
                    OpenDesignWindow();
                GUILayout.Label(_designMeta, EditorStyles.miniLabel);
                EditorGUILayout.EndHorizontal();
                if (!string.IsNullOrEmpty(_designSavedPath))
                    GUILayout.Label("Saved: " + _designSavedPath, EditorStyles.miniLabel);
            }
        }

        async System.Threading.Tasks.Task GenerateDesign()
        {
            _busy = true; _lastError = "";
            var sw = Stopwatch.StartNew();
            try
            {
                EditorUtility.DisplayProgressBar("ByeBut AI", "Generating design doc (LLM — puede tardar minutos)…", 0.5f);
                var resp = await Client.GenerateDesign(
                    _designPrompt, _designGenre, _designPlatform, _designAudience, _designFast);

                if (resp == null) throw new Exception("Empty response from sidecar.");
                if (string.IsNullOrEmpty(resp.game_design_doc))
                    throw new Exception("Response OK but game_design_doc is empty.");

                _designResult = resp.game_design_doc;
                _designSource = resp.source;
                _designDegraded = resp.degraded;
                _designCached = resp.cached;
                _designSavedPath = "";
                _designMeta = $"source: {resp.source}{(resp.cached ? " (cached)" : "")}" +
                              $" | {sw.ElapsedMilliseconds} ms" +
                              (resp.degraded != null ? $" | degraded: {resp.degraded}" : "");

                // Auto-open the dedicated viewer window.
                ByebutDesignDocWindow.Show(_designResult, _designSource, _designDegraded, _designCached);
            }
            catch (Exception e)
            {
                _lastError = e.Message;
                UnityEngine.Debug.LogError("[ByeButAI] " + e);
            }
            finally
            {
                EditorUtility.ClearProgressBar();
                _busy = false;
            }
        }

        void SaveDesignDoc()
        {
            try
            {
                _designSavedPath = ByebutDesignDocWindow.SaveMarkdown(
                    _designResult, _designSource, _designDegraded, _designCached);
                UnityEngine.Debug.Log($"[ByeButAI] GDD saved to {_designSavedPath}");
            }
            catch (Exception e)
            {
                _lastError = e.Message;
            }
        }

        void OpenDesignWindow()
        {
            ByebutDesignDocWindow.Show(_designResult, _designSource, _designDegraded, _designCached);
        }

        // ================= translate =================

        void DrawTranslateSection()
        {
            EditorGUILayout.LabelField("Translate (C# / C++ / GDScript)", EditorStyles.boldLabel);

            EditorGUILayout.BeginHorizontal();
            _srcLangIndex = EditorGUILayout.Popup("From", _srcLangIndex, Languages, GUILayout.Width(220));
            _tgtLangIndex = EditorGUILayout.Popup("To", _tgtLangIndex, Languages, GUILayout.Width(220));
            EditorGUILayout.EndHorizontal();

            EditorGUILayout.LabelField("Source code:", EditorStyles.miniLabel);
            _sourceCode = EditorGUILayout.TextArea(_sourceCode, GUILayout.Height(90));
            _translateContext = EditorGUILayout.TextField("Context", _translateContext);
            _translateFast = EditorGUILayout.Toggle("Fast (small model)", _translateFast);

            GUI.enabled = !_busy && !string.IsNullOrWhiteSpace(_sourceCode);
            if (GUILayout.Button("Translate"))
                _ = TranslateCode();
            GUI.enabled = true;

            if (!string.IsNullOrEmpty(_translateResult))
            {
                EditorGUILayout.LabelField("Result:", EditorStyles.miniBoldLabel);
                _translateScroll = EditorGUILayout.BeginScrollView(_translateScroll, GUILayout.Height(140));
                EditorGUI.BeginDisabledGroup(true);
                EditorGUILayout.TextArea(_translateResult, EditorStyles.textField, GUILayout.ExpandHeight(true));
                EditorGUI.EndDisabledGroup();
                EditorGUILayout.EndScrollView();

                EditorGUILayout.BeginHorizontal();
                if (GUILayout.Button("Save to Assets/Byebut/Scripts", GUILayout.Width(200)))
                    SaveTranslated();
                if (GUILayout.Button("Open window", GUILayout.Width(100)))
                    OpenTranslatorWindow();
                GUILayout.Label(_translateMeta, EditorStyles.miniLabel);
                EditorGUILayout.EndHorizontal();
                if (!string.IsNullOrEmpty(_translateSavedPath))
                    GUILayout.Label("Saved: " + _translateSavedPath, EditorStyles.miniLabel);
            }
        }

        async System.Threading.Tasks.Task TranslateCode()
        {
            _busy = true; _lastError = "";
            var sw = Stopwatch.StartNew();
            string srcLang = Languages[_srcLangIndex];
            string tgtLang = Languages[_tgtLangIndex];
            try
            {
                EditorUtility.DisplayProgressBar(
                    "ByeBut AI", $"Translating {srcLang} → {tgtLang} (LLM — puede tardar minutos)…", 0.5f);
                var resp = await Client.TranslateCode(
                    _sourceCode, srcLang, tgtLang, _translateContext, _translateFast);

                if (resp == null) throw new Exception("Empty response from sidecar.");
                if (string.IsNullOrEmpty(resp.translated_code))
                    throw new Exception("Response OK but translated_code is empty.");

                _translateResult = resp.translated_code;
                _translateMeta =
                    $"confidence {resp.confidence:0.00} | source {resp.source}" +
                    $"{(resp.cached ? " (cached)" : "")} | {sw.ElapsedMilliseconds} ms" +
                    (resp.degraded != null ? $" | degraded: {resp.degraded}" : "");
                _translateSavedPath = "";

                // Stash metadata for the save/open helpers.
                _lastConfidence = resp.confidence;
                _lastTranslateSource = resp.source;
                _lastTranslateDegraded = resp.degraded;
                _lastTranslateCached = resp.cached;
                _lastSrcLang = srcLang;
                _lastTgtLang = tgtLang;

                ByebutTranslatorWindow.Show(
                    _translateResult, srcLang, tgtLang, resp.confidence,
                    resp.source, resp.warnings, resp.degraded, resp.cached);
            }
            catch (Exception e)
            {
                _lastError = e.Message;
                UnityEngine.Debug.LogError("[ByeButAI] " + e);
            }
            finally
            {
                EditorUtility.ClearProgressBar();
                _busy = false;
            }
        }

        // Fields populated by TranslateCode for save helpers.
        float _lastConfidence;
        string _lastTranslateSource, _lastTranslateDegraded, _lastSrcLang, _lastTgtLang;
        bool _lastTranslateCached;

        void SaveTranslated()
        {
            try
            {
                _translateSavedPath = ByebutTranslatorWindow.SaveTranslatedCode(
                    _translateResult, _lastSrcLang, _lastTgtLang,
                    _lastConfidence, _lastTranslateSource, _lastTranslateCached);
                UnityEngine.Debug.Log($"[ByeButAI] Code saved to {_translateSavedPath}");
            }
            catch (Exception e)
            {
                _lastError = e.Message;
            }
        }

        void OpenTranslatorWindow()
        {
            ByebutTranslatorWindow.Show(
                _translateResult, _lastSrcLang, _lastTgtLang,
                _lastConfidence, _lastTranslateSource, null,
                _lastTranslateDegraded, _lastTranslateCached);
        }
    }
}
