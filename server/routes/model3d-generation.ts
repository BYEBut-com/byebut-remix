/**
 * 3D Model Generation Route
 *
 * POST /api/v1/assets/generate — Generar modelos 3D mediante byebut-sculpt
 * GET  /api/v1/assets/models/:modelId — Obtener modelo GLB/STL/STEP
 * POST /api/v1/assets/render — Renderizar preview PNG
 */

import * as express from 'express';
import { exec } from 'child_process';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { promisify } from 'util';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();
const execAsync = promisify(exec);

// Directorio temporal para modelos generados
const MODELS_DIR = path.join(process.cwd(), '.local-runtime', 'generated-models');

// Garantizar que el directorio existe
(async () => {
  try {
    await fs.mkdir(MODELS_DIR, { recursive: true });
  } catch (err) {
    console.error('Error creating models directory:', err);
  }
})();

/**
 * Validar que byebut-sculpt esté disponible
 */
async function checkByeButSculptAvailable(): Promise<boolean> {
  try {
    await execAsync('byebut-sculpt --version');
    return true;
  } catch {
    return false;
  }
}

/**
 * Ejecutar byebut-sculpt para generar modelo
 */
async function generateModel(
  spec: string,
  unit: string = 'mm',
  format: 'glb' | 'stl' | 'step' | 'obj' = 'glb'
): Promise<{ filePath: string; renderTime: number }> {
  const startTime = Date.now();
  const modelId = uuidv4();
  const tempScriptPath = path.join(MODELS_DIR, `${modelId}.vzs`);
  const outputPath = path.join(MODELS_DIR, `${modelId}.${format}`);

  try {
    // Escribir script byebut-sculpt
    await fs.writeFile(tempScriptPath, spec, 'utf8');

    // Ejecutar byebut-sculpt
    const cmd = `byebut-sculpt eval --unit ${unit} --out "${outputPath}" --strict --critique < "${tempScriptPath}"`;
    const { stdout, stderr } = await execAsync(cmd, { timeout: 30000 });

    if (stderr && stderr.includes('error')) {
      throw new Error(`byebut-sculpt error: ${stderr}`);
    }

    const renderTime = Date.now() - startTime;

    // Limpiar script temporal
    await fs.unlink(tempScriptPath).catch(() => {});

    return { filePath: outputPath, renderTime };
  } catch (error) {
    // Limpiar en caso de error
    await fs.unlink(tempScriptPath).catch(() => {});
    await fs.unlink(outputPath).catch(() => {});

    throw error;
  }
}

/**
 * Generar preview PNG
 */
async function generatePreview(
  spec: string,
  unit: string = 'mm',
  view: 'iso' | 'front' | 'top' | 'quad' = 'iso'
): Promise<{ filePath: string }> {
  const modelId = uuidv4();
  const tempScriptPath = path.join(MODELS_DIR, `${modelId}.vzs`);
  const previewPath = path.join(MODELS_DIR, `${modelId}-preview.png`);

  try {
    await fs.writeFile(tempScriptPath, spec, 'utf8');

    const cmd = `byebut-sculpt eval --unit ${unit} --render "${previewPath}" --view ${view} --scene --strict < "${tempScriptPath}"`;
    await execAsync(cmd, { timeout: 30000 });

    await fs.unlink(tempScriptPath).catch(() => {});

    return { filePath: previewPath };
  } catch (error) {
    await fs.unlink(tempScriptPath).catch(() => {});
    await fs.unlink(previewPath).catch(() => {});
    throw error;
  }
}

/**
 * POST /api/v1/assets/generate
 * Generate a 3D model from byebut-sculpt specification
 */
router.post('/generate', async (req, res) => {
  try {
    // Verificar que byebut-sculpt esté disponible
    const available = await checkByeButSculptAvailable();
    if (!available) {
      return res.status(503).json({
        success: false,
        error: 'byebut-sculpt is not installed or not in PATH',
        installation_guide: '/api/v1/assets/setup',
      });
    }

    const { spec, unit = 'mm', format = 'glb', render = false, renderView = 'iso' } = req.body;

    // Validar spec
    if (!spec || typeof spec !== 'string') {
      return res.status(400).json({ error: 'spec parameter required (string)' });
    }

    if (spec.length > 50000) {
      return res.status(413).json({ error: 'spec too large (max 50KB)' });
    }

    // Validar unit
    if (!['mm', 'cm', 'm', 'in', 'ft'].includes(unit)) {
      return res.status(400).json({ error: 'invalid unit' });
    }

    // Validar format
    if (!['glb', 'stl', 'step', 'obj'].includes(format)) {
      return res.status(400).json({ error: 'invalid format' });
    }

    // Generar modelo
    const { filePath, renderTime } = await generateModel(spec, unit, format as any);

    // Leer archivo para hash y responder con URL estable por contenido:
    // el archivo en disco usa uuid, pero el GET /models/:id busca por hash —
    // renombrar para que ambos coincidan.
    const modelBuffer = await fs.readFile(filePath);
    const modelHash = crypto.createHash('sha256').update(modelBuffer).digest('hex').slice(0, 12);
    const hashedPath = path.join(MODELS_DIR, `${modelHash}.${format}`);
    await fs.rename(filePath, hashedPath).catch(async () => {
      // Si el hash ya existe (mismo modelo), borrar el duplicado uuid.
      await fs.unlink(filePath).catch(() => {});
    });

    // Generar preview si se solicita
    let previewPath: string | undefined;
    if (render) {
      try {
        const preview = await generatePreview(spec, unit, renderView as any);
        // Mismo criterio que el modelo: nombre estable por hash para que el
        // GET /models/:id lo encuentre.
        const hashedPreview = path.join(MODELS_DIR, `${modelHash}-preview.png`);
        await fs.rename(preview.filePath, hashedPreview).catch(async () => {
          await fs.unlink(preview.filePath).catch(() => {});
        });
        previewPath = hashedPreview;
      } catch (err) {
        console.warn('Preview generation failed:', err);
        // No fallar si falla el preview
      }
    }

    res.json({
      success: true,
      modelId: modelHash,
      format,
      unit,
      renderTime,
      glbUrl: `/api/v1/assets/models/${modelHash}.${format}`,
      pngPreviewUrl: previewPath ? `/api/v1/assets/models/${path.basename(previewPath)}` : null,
      spec: spec.slice(0, 500), // Echo back truncated spec for confirmation
      bytes: modelBuffer.length,
    });

    // Mantener el archivo por 24h, luego auto-limpiar
    setTimeout(
      () => {
        fs.unlink(hashedPath).catch(() => {});
        if (previewPath) fs.unlink(previewPath).catch(() => {});
      },
      24 * 60 * 60 * 1000
    );
  } catch (error) {
    console.error('Model generation error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Model generation failed',
      error_code: 'MODEL_GENERATION_FAILED',
    });
  }
});

/**
 * GET /api/v1/assets/models/:modelId
 * Retrieve a generated model file
 */
router.get('/models/:modelId', async (req, res) => {
  try {
    const { modelId } = req.params;

    // Validar ID (SHA256 short form, extensión opcional, -preview.png permitido)
    if (!/^[a-f0-9]{12}(-preview)?(\.(glb|stl|step|obj|png))?$/.test(modelId)) {
      return res.status(400).json({ error: 'invalid model id' });
    }

    // Normalizar: quitar extensión del param y derivar el nombre base en disco.
    // El param puede venir como "abc123", "abc123.glb" o "abc123-preview.png".
    const isPreview = modelId.includes('-preview');
    const base = modelId.replace(/(-preview)?(\.(glb|stl|step|obj|png))?$/, '');
    const candidates = isPreview
      ? [`${base}-preview.png`]
      : ['.glb', '.stl', '.step', '.obj'].map((e) => `${base}${e}`);

    let filePath: string | null = null;
    for (const name of candidates) {
      const candidate = path.join(MODELS_DIR, name);
      try {
        await fs.access(candidate);
        filePath = candidate;
        break;
      } catch {
        // Try next
      }
    }

    if (!filePath) {
      return res.status(404).json({ error: 'model not found' });
    }

    // Validar que el path está dentro de MODELS_DIR (evitar traversal)
    const resolvedPath = path.resolve(filePath);
    if (!resolvedPath.startsWith(path.resolve(MODELS_DIR))) {
      return res.status(403).json({ error: 'forbidden' });
    }

    // Determinar content-type
    const contentTypes: Record<string, string> = {
      '.glb': 'model/gltf-binary',
      '.stl': 'model/stl',
      '.step': 'application/step',
      '.obj': 'model/obj',
      '.png': 'image/png',
    };

    const ext = path.extname(filePath);
    res.type(contentTypes[ext] || 'application/octet-stream');

    // Stream el archivo
    const fileStream = require('fs').createReadStream(filePath);
    fileStream.pipe(res);

    fileStream.on('error', (err: any) => {
      console.error('Stream error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'file stream error' });
      }
    });
  } catch (error) {
    console.error('Model retrieval error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'retrieval failed' });
    }
  }
});

/**
 * POST /api/v1/assets/render
 * Generate a preview PNG from an existing spec
 */
router.post('/render', async (req, res) => {
  try {
    const available = await checkByeButSculptAvailable();
    if (!available) {
      return res.status(503).json({ error: 'byebut-sculpt not available' });
    }

    const { spec, unit = 'mm', view = 'iso' } = req.body;

    if (!spec || typeof spec !== 'string' || spec.length > 50000) {
      return res.status(400).json({ error: 'invalid spec' });
    }

    const { filePath } = await generatePreview(spec, unit, view);
    const buffer = await fs.readFile(filePath);

    res.type('image/png').send(buffer);

    // Auto-cleanup
    fs.unlink(filePath).catch(() => {});
  } catch (error) {
    console.error('Render error:', error);
    res.status(500).json({ error: 'render failed' });
  }
});

/**
 * GET /api/v1/assets/setup
 * Setup guide for byebut-sculpt
 */
router.get('/setup', (req, res) => {
  res.json({
    message: 'byebut-sculpt installation guide',
    options: [
      {
        name: 'Option A: Download binary (Windows)',
        url: 'https://github.com/BYEBut-com/byebut-sculpt/releases',
        steps: [
          'Download latest release',
          'Extract to PATH or ~/.cargo/bin/',
          'Verify: byebut-sculpt --version',
        ],
      },
      {
        name: 'Option B: Compile from source',
        command:
          'git clone https://github.com/BYEBut-com/byebut-sculpt.git && cd byebut-sculpt && cargo build --release',
        binary: 'target/release/byebut-sculpt',
      },
      {
        name: 'Option C: NPM package (MCP server)',
        command: 'npm install -g @byebut/sculpt-mcp',
      },
    ],
    documentation: 'byebut-sculpt/SETUP.md',
  });
});

export default router;
