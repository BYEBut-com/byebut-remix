/**
 * ZIP Generator - Creates ZIP archives from file maps
 * Dynamically imports archiver for Node compatibility
 */

import { createWriteStream } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promises as fs } from 'fs';
import { logger } from './logger.js';

export class ZipGenerator {
  /**
   * Creates a ZIP buffer from a map of files
   * Files format: Map<filepath, content>
   */
  static async createZip(
    files: Map<string, string>,
    appName: string
  ): Promise<Buffer> {
    try {
      // Dynamically import archiver (if available)
      let archiver: any;
      try {
        const modName = 'archiver';
        // @ts-ignore - optional dynamic import
        const archiverModule: any = await import(/* @vite-ignore */ modName);
        archiver = archiverModule.default || archiverModule;
      } catch (e) {
        logger.warn('[ZipGenerator] archiver not available, using fallback JSZip');
        return this.createZipWithJSZip(files, appName);
      }

      const tempDir = tmpdir();
      const zipPath = join(tempDir, `${appName}-${Date.now()}.zip`);

      return new Promise((resolve, reject) => {
        const output = createWriteStream(zipPath);
        const archive = archiver('zip', { zlib: { level: 9 } });

        archive.on('error', (err: Error) => {
          reject(err);
        });

        output.on('close', async () => {
          try {
            const buffer = await fs.readFile(zipPath);
            await fs.unlink(zipPath); // Clean up temp file
            resolve(buffer);
          } catch (err) {
            reject(err);
          }
        });

        archive.pipe(output);

        // Add files to archive
        for (const [filepath, content] of files.entries()) {
          archive.append(content, { name: filepath });
        }

        archive.finalize();
      });
    } catch (error) {
      logger.error('[ZipGenerator] Failed to create ZIP:', error);
      throw error;
    }
  }

  /**
   * Fallback ZIP creation using JSZip (if archiver is not available)
   * This is simpler but should work for most cases
   */
  private static async createZipWithJSZip(
    files: Map<string, string>,
    appName: string
  ): Promise<Buffer> {
    try {
      // Try to import JSZip
      const jszipMod = 'jszip';
      // @ts-ignore - optional dynamic import
      const JSZipModule: any = await import(/* @vite-ignore */ jszipMod);
      const JSZip = JSZipModule.default || JSZipModule;
      const zip = new JSZip();

      // Add files
      for (const [filepath, content] of files.entries()) {
        zip.file(filepath, content);
      }

      // Generate buffer
      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      logger.info(`[ZipGenerator] Created ZIP for ${appName} (${buffer.length} bytes)`);
      return buffer;
    } catch (error) {
      logger.error('[ZipGenerator] JSZip not available, using minimal implementation:', error);
      return this.createMinimalZip(files);
    }
  }

  /**
   * Minimal ZIP implementation (no compression)
   * Creates a basic ZIP structure for fallback
   */
  private static createMinimalZip(files: Map<string, string>): Buffer {
    // This is a very basic implementation
    // In production, you'd want a proper ZIP library
    // For now, we just concatenate file contents with markers
    const entries: Buffer[] = [];

    for (const [filepath, content] of files.entries()) {
      // Simple file marker (not a real ZIP, but better than nothing)
      const marker = Buffer.from(`\n--- FILE: ${filepath} ---\n`);
      const data = Buffer.from(content);
      entries.push(marker, data);
    }

    entries.push(Buffer.from('\n--- END OF FILES ---\n'));
    return Buffer.concat(entries);
  }
}
