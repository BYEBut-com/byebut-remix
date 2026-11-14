// ByeBut AI — HTTP client for rust-game-dev-sidecar (http://127.0.0.1:8090)
//
// DTOs mirror the Rust serde structs EXACTLY:
//   rust-game-dev-sidecar/src/api/assets.rs       (AssetGenerationRequest/Response, AssetMetadata)
//   rust-game-dev-sidecar/src/api/intelligence.rs (DesignBody, TranslateBody, error {"error":...})
//   rust-game-dev-sidecar/src/modules/game_designer.rs    (GameDesignResponse)
//   rust-game-dev-sidecar/src/modules/code_translator.rs  (CodeTranslationResponse)
//   rust-game-dev-sidecar/src/main.rs             (health_check)
//
// Notes:
// - JsonUtility ignores unknown JSON fields, so `balance_curves` (arbitrary
//   serde_json::Value in Rust) and `cached` are safely skipped / mapped.
// - `degraded` is `skip_serializing_if = Option::is_none` in Rust → the field
//   may be ABSENT; JsonUtility leaves the C# field null. OK.
// - Design/translate errors come back as HTTP 500 {"error":"..."}.

using System;
using System.Text;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Networking;

namespace ByeBut.AI
{
    // ---------- DTOs (response schemas) ----------

    [Serializable]
    public class HealthResponse
    {
        public string status;
        public string service;
        public string version;
        public int port;
        public string timestamp;
    }

    [Serializable]
    public class AssetMetadataDto
    {
        public int width;
        public int height;
        public string format;
        public long size_bytes;
        public double carbon_footprint_g;
        public string carbon_source; // "media-sidecar:..." o "game-dev-estimate"
        public string engine;
        public string created_at;
    }

    [Serializable]
    public class AssetGenerationResponse
    {
        public bool success;
        public string asset_id;
        public string asset_url;
        public string asset_data;   // base64, may be null
        public AssetMetadataDto metadata; // may be null
        public string error;        // may be null
    }

    [Serializable]
    public class DesignResponse
    {
        public string game_design_doc;
        public string[] mechanics;
        public string[] qa_test_cases;
        public string source;       // "ollama:<model>" or "template"
        public string degraded;     // optional in Rust, may be absent
        public bool cached;         // injected by LlmCache on cache hits
        // NOTE: `balance_curves` is arbitrary JSON in Rust — intentionally
        // omitted; JsonUtility ignores unknown fields.
    }

    [Serializable]
    public class TranslateResponse
    {
        public string translated_code;
        public float confidence;    // f32 in Rust
        public string[] warnings;
        public string source;       // "ollama:<model>" or "pattern-match"
        public string degraded;     // optional in Rust, may be absent
        public bool cached;
    }

    [Serializable]
    public class ErrorResponse
    {
        public string error;
    }

    // ---------- Request DTOs ----------

    [Serializable]
    public class DesignRequest
    {
        public string prompt;
        public string genre;
        public string platform;
        public string target_audience;
        public bool fast;
        // Asset-aware prompting: strings "<prompt> (asset_id: <id8>, <path>)"
        // de assets ya generados. null → JsonUtility emite []; el sidecar
        // (serde Option<Vec<String>>) lo tolera igual.
        public string[] asset_context;
    }

    [Serializable]
    public class TranslateRequest
    {
        public string source_code;
        public string source_language;
        public string target_language;
        public string context;
        public bool fast;
        public string[] asset_context;
    }

    // ---------- Client ----------

    public class ByebutApiClient
    {
        public string BaseUrl;

        public ByebutApiClient(string baseUrl)
        {
            BaseUrl = string.IsNullOrEmpty(baseUrl) ? "http://127.0.0.1:8090" : baseUrl;
        }

        /// <summary>GET /health</summary>
        public async Task<HealthResponse> GetHealth()
        {
            string url = BaseUrl.TrimEnd('/') + "/health";
            using (var www = UnityWebRequest.Get(url))
            {
                await SendAsync(www);
                EnsureSuccess(www);
                return JsonUtility.FromJson<HealthResponse>(www.downloadHandler.text);
            }
        }

        /// <summary>
        /// POST /api/v1/assets/generate
        /// customWidth/customHeight are Option&lt;u32&gt; in Rust — only sent
        /// when &gt; 0 (format == "custom").
        /// </summary>
        public async Task<AssetGenerationResponse> GenerateAsset(
            string prompt, string outputType, string format, string quality,
            int customWidth, int customHeight)
        {
            string json = BuildAssetRequestJson(prompt, outputType, format, quality, customWidth, customHeight);
            return await PostAsync<AssetGenerationResponse>("/api/v1/assets/generate", json);
        }

        /// <summary>
        /// POST /api/v1/game-dev/design
        /// assetContext: asset-aware prompting — hasta ~10 strings con los
        /// assets ya generados (null = sin contexto, comportamiento anterior).
        /// </summary>
        public async Task<DesignResponse> GenerateDesign(
            string prompt, string genre, string platform, string targetAudience, bool fast,
            string[] assetContext = null)
        {
            var req = new DesignRequest
            {
                prompt = prompt,
                genre = genre,
                platform = platform,
                target_audience = targetAudience,
                fast = fast,
                asset_context = assetContext
            };
            return await PostAsync<DesignResponse>("/api/v1/game-dev/design", JsonUtility.ToJson(req));
        }

        /// <summary>POST /api/v1/game-dev/translate (ver GenerateDesign para assetContext)</summary>
        public async Task<TranslateResponse> TranslateCode(
            string sourceCode, string sourceLanguage, string targetLanguage,
            string context, bool fast, string[] assetContext = null)
        {
            var req = new TranslateRequest
            {
                source_code = sourceCode,
                source_language = sourceLanguage,
                target_language = targetLanguage,
                context = context,
                fast = fast,
                asset_context = assetContext
            };
            return await PostAsync<TranslateResponse>("/api/v1/game-dev/translate", JsonUtility.ToJson(req));
        }

        // ---------- internals ----------

        async Task<T> PostAsync<T>(string path, string json) where T : class
        {
            string url = BaseUrl.TrimEnd('/') + path;
            byte[] body = Encoding.UTF8.GetBytes(json);
            using (var www = new UnityWebRequest(url, UnityWebRequest.kHttpVerbPOST))
            {
                www.uploadHandler = new UploadHandlerRaw(body);
                www.downloadHandler = new DownloadHandlerBuffer();
                www.SetRequestHeader("Content-Type", "application/json");
                await SendAsync(www);
                EnsureSuccess(www);
                return JsonUtility.FromJson<T>(www.downloadHandler.text);
            }
        }

        /// <summary>
        /// Awaits SendWebRequest without relying on UnityWebRequestAsyncOperation
        /// being awaitable (safe on Unity 2021.3+).
        /// </summary>
        static Task<UnityWebRequest> SendAsync(UnityWebRequest www)
        {
            var tcs = new TaskCompletionSource<UnityWebRequest>();
            var op = www.SendWebRequest();
            op.completed += _ => tcs.TrySetResult(www);
            return tcs.Task;
        }

        static void EnsureSuccess(UnityWebRequest www)
        {
            if (www.result == UnityWebRequest.Result.Success) return;

            string body = www.downloadHandler != null ? www.downloadHandler.text : "";
            string detail = www.error ?? "unknown error";
            // Try to surface the Rust {"error": "..."} payload if present.
            if (!string.IsNullOrEmpty(body))
            {
                try
                {
                    var err = JsonUtility.FromJson<ErrorResponse>(body);
                    if (err != null && !string.IsNullOrEmpty(err.error))
                        detail = err.error;
                }
                catch { /* keep raw error */ }
            }
            throw new Exception($"HTTP {www.responseCode}: {detail}");
        }

        /// <summary>
        /// Builds the assets request JSON by hand so custom_width/custom_height
        /// (Option&lt;u32&gt; in Rust) are OMITTED entirely when not applicable —
        /// JsonUtility cannot express optional fields.
        /// </summary>
        static string BuildAssetRequestJson(
            string prompt, string outputType, string format, string quality,
            int customWidth, int customHeight)
        {
            var sb = new StringBuilder(256);
            sb.Append('{');
            sb.Append("\"prompt\":").Append(JsonString(prompt)).Append(',');
            sb.Append("\"output_type\":").Append(JsonString(outputType)).Append(',');
            sb.Append("\"format\":").Append(JsonString(format)).Append(',');
            sb.Append("\"quality\":").Append(JsonString(quality)).Append(',');
            sb.Append("\"engine\":\"unity\"");
            if (customWidth > 0)
                sb.Append(",\"custom_width\":").Append(customWidth);
            if (customHeight > 0)
                sb.Append(",\"custom_height\":").Append(customHeight);
            sb.Append('}');
            return sb.ToString();
        }

        static string JsonString(string s)
        {
            if (s == null) return "\"\"";
            var sb = new StringBuilder(s.Length + 8);
            sb.Append('"');
            foreach (char c in s)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < ' ')
                            sb.Append("\\u").Append(((int)c).ToString("x4"));
                        else
                            sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
            return sb.ToString();
        }
    }
}
