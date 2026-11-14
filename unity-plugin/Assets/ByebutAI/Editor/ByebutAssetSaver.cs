// ByeBut AI — base64 image data → Unity asset under Assets/Byebut/
//
// The sidecar returns PNG/JPG/WebP bytes base64-encoded in `asset_data`.
// We detect the real format by magic bytes (not by the requested `format`
// field, which is a size preset: square|hd|portrait|story|custom).
//
// NOTE: WebP is detected but Unity cannot import it natively — the file is
// still written and a warning is logged (see README limitations).

using System;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace ByeBut.AI
{
    public static class ByebutAssetSaver
    {
        /// <summary>Project-relative folder (AssetDatabase path).</summary>
        public const string RootAssetPath = "Assets/Byebut";

        /// <summary>Filesystem path of the output folder.</summary>
        static string RootFullPath
        {
            get { return Path.Combine(Application.dataPath, "Byebut"); }
        }

        /// <summary>
        /// Decodes base64 image data, writes it to Assets/Byebut/&lt;id8&gt;.&lt;ext&gt;
        /// and imports it. Returns the AssetDatabase path.
        /// </summary>
        /// <param name="base64Data">Base64-encoded image bytes.</param>
        /// <param name="assetId">Sidecar asset_id (UUID); first 8 chars used for filename.</param>
        /// <param name="importAsSprite">If true, configure TextureImporter as Sprite (2D games).</param>
        public static string SaveImage(string base64Data, string assetId, bool importAsSprite)
        {
            if (string.IsNullOrEmpty(base64Data))
                throw new ArgumentException("asset_data is empty — nothing to save.");

            byte[] bytes;
            try
            {
                bytes = Convert.FromBase64String(base64Data);
            }
            catch (FormatException e)
            {
                throw new Exception("asset_data is not valid base64: " + e.Message);
            }
            if (bytes.Length == 0)
                throw new Exception("asset_data decoded to 0 bytes.");

            string ext = DetectExtension(bytes, out bool unsupported);
            string shortId = assetId != null && assetId.Length >= 8
                ? assetId.Substring(0, 8)
                : (assetId ?? Guid.NewGuid().ToString("N").Substring(0, 8));
            string fileName = shortId + ext;

            // Make sure Unity knows the folder before writing into it.
            EnsureFolder(null);
            Directory.CreateDirectory(RootFullPath);
            string fullPath = Path.Combine(RootFullPath, fileName);
            File.WriteAllBytes(fullPath, bytes);

            string assetPath = RootAssetPath + "/" + fileName;
            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceSynchronousImport);

            // Configure the texture importer.
            var importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                if (importAsSprite)
                {
                    importer.textureType = TextureImporterType.Sprite;
                    importer.spriteImportMode = SpriteImportMode.Single;
                }
                // Keep memory-friendly defaults: no CPU readback unless needed.
                importer.isReadable = false;
                importer.SaveAndReimport();
            }
            else if (unsupported)
            {
                Debug.LogWarning($"[ByeButAI] '{fileName}' was written but Unity may not import this format ({ext}).");
            }

            return assetPath;
        }

        /// <summary>
        /// Detects image format by magic bytes.
        /// Returns ".png", ".jpg", ".webp", ".gif" or ".bin" as fallback.
        /// </summary>
        public static string DetectExtension(byte[] b, out bool unsupported)
        {
            unsupported = false;
            if (b.Length >= 4 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47)
                return ".png";                                    // PNG: 89 50 4E 47
            if (b.Length >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF)
                return ".jpg";                                    // JPEG: FF D8 FF
            if (b.Length >= 12 &&
                b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46 && // "RIFF"
                b[8] == 0x57 && b[9] == 0x45 && b[10] == 0x42 && b[11] == 0x50) // "WEBP"
            {
                unsupported = true;                               // Unity can't import WebP natively
                return ".webp";
            }
            if (b.Length >= 4 && b[0] == 0x47 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x38)
            {
                unsupported = true;                               // GIF: Unity imports first frame only
                return ".gif";
            }
            unsupported = true;
            return ".bin";
        }

        /// <summary>Ensures Assets/Byebut[/sub] exists via AssetDatabase.</summary>
        public static void EnsureFolder(string assetSubfolder)
        {
            string path = RootAssetPath;
            if (!AssetDatabase.IsValidFolder(path))
            {
                // "Assets" always exists; create "Byebut" under it.
                AssetDatabase.CreateFolder("Assets", "Byebut");
            }
            if (!string.IsNullOrEmpty(assetSubfolder))
            {
                string[] parts = assetSubfolder.Split('/');
                string current = path;
                foreach (var part in parts)
                {
                    string next = current + "/" + part;
                    if (!AssetDatabase.IsValidFolder(next))
                        AssetDatabase.CreateFolder(current, part);
                    current = next;
                }
            }
        }

        /// <summary>Writes a text file under Assets/Byebut/&lt;subfolder&gt;/ and refreshes.</summary>
        public static string SaveTextFile(string subfolder, string fileName, string contents)
        {
            EnsureFolder(subfolder);
            string assetPath = RootAssetPath + "/" + subfolder + "/" + fileName;
            string fullPath = Path.Combine(RootFullPath, subfolder, fileName);
            Directory.CreateDirectory(Path.GetDirectoryName(fullPath));
            File.WriteAllText(fullPath, contents);
            AssetDatabase.ImportAsset(assetPath);
            return assetPath;
        }
    }
}
