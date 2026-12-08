import { Router, type Request, type Response } from 'express';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = Router();
const ROOT = path.resolve(process.cwd());

router.use(requireAdmin);

router.get('/:hash', (req: Request, res: Response) => {
  const hash = String(req.params.hash || '');
  if (!/^[0-9a-f]{7,64}$/i.test(hash)) {
    return res.status(400).json({ error: 'invalid_hash', message: 'Se requiere un hash Git hexadecimal.' });
  }
  try {
    const format = '%H%n%h%n%an%n%ae%n%aI%n%s';
    const raw = execFileSync('git', ['show', '-s', `--format=${format}`, hash], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const [full, short, author, email, date, subject] = raw.split('\n');
    return res.status(200).json({
      hash: full,
      short,
      author,
      email,
      date,
      subject,
      source: 'git',
    });
  } catch (error) {
    return res.status(404).json({
      error: 'provenance_not_found',
      message: error instanceof Error ? error.message : 'No se encontró el commit.',
    });
  }
});

export default router;
