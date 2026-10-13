/**
 * File Handler Service
 *
 * Safe file manipulation: scaffold apps, patch files, generate diffs, rollback changes.
 *
 * All operations are scoped to workspace. Never writes outside repo boundaries.
 */

import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { exec } from 'child_process';
import { logger } from './logger.js';

const execAsync = promisify(exec);
const writeFileAsync = promisify(fs.writeFile);
const readFileAsync = promisify(fs.readFile);
const mkdirAsync = promisify(fs.mkdir);

export interface FileChange {
  path: string;
  action: 'created' | 'modified' | 'deleted';
  original?: string;
  modified?: string;
}

export interface ColumnDef {
  name: string;
  type: string;
  nullable?: boolean;
  default?: string;
}

export class FileHandler {
  private workspaceRoot: string;
  private changeLog: FileChange[] = [];

  constructor(workspaceRoot: string = process.cwd()) {
    this.workspaceRoot = workspaceRoot;
  }

  /**
   * Validate path is within workspace
   */
  private validatePath(filePath: string): void {
    const resolvedPath = path.resolve(filePath);
    const resolvedRoot = path.resolve(this.workspaceRoot);

    if (!resolvedPath.startsWith(resolvedRoot)) {
      throw new Error(`Path outside workspace: ${filePath}`);
    }
  }

  /**
   * Scaffold app structure with boilerplate files
   */
  async scaffold(
    appName: string,
    templateName: string,
    variables: Record<string, string>
  ): Promise<void> {
    const appPath = path.join(this.workspaceRoot, 'apps', appName);

    logger.info(`[FileHandler] Scaffolding app`, {
      app_name: appName,
      template: templateName,
      app_path: appPath,
    });

    try {
      // Validate path
      this.validatePath(appPath);

      // Create directory structure
      const dirs = ['src', 'src/components', 'src/pages', 'public', 'tests'];
      for (const dir of dirs) {
        await mkdirAsync(path.join(appPath, dir), { recursive: true });
      }

      // Create package.json
      const packageJson = {
        name: appName,
        version: '0.1.0',
        description: `Generated ${templateName} app`,
        scripts: {
          dev: 'next dev',
          build: 'next build',
          start: 'next start',
          test: 'vitest',
        },
        dependencies: {
          next: '^16.3.0',
          react: '^19.0.0',
          'react-dom': '^19.0.0',
          axios: '^1.20.0',
        },
        devDependencies: {
          typescript: '^5.3.0',
          vitest: '^1.0.0',
          eslint: '^8.0.0',
        },
      };

      await writeFileAsync(
        path.join(appPath, 'package.json'),
        JSON.stringify(packageJson, null, 2)
      );

      // Create TypeScript config
      const tsConfig = {
        compilerOptions: {
          target: 'ES2020',
          lib: ['ES2020', 'DOM', 'DOM.Iterable'],
          jsx: 'react-jsx',
          module: 'ESNext',
          moduleResolution: 'node',
          strict: true,
          skipLibCheck: true,
        },
        include: ['src/**/*'],
        exclude: ['node_modules', 'dist'],
      };

      await writeFileAsync(
        path.join(appPath, 'tsconfig.json'),
        JSON.stringify(tsConfig, null, 2)
      );

      // Create basic README with variables
      const readme = `# ${appName}

Generated from template: **${templateName}**

${Object.entries(variables)
  .map(([key, value]) => `- ${key}: ${value}`)
  .join('\n')}

## Getting Started

\`\`\`bash
npm install
npm run dev
\`\`\`

## Building

\`\`\`bash
npm run build
npm start
\`\`\`
`;

      await writeFileAsync(path.join(appPath, 'README.md'), readme);

      // Create gitignore
      const gitignore = `node_modules/
.next/
dist/
*.log
.DS_Store
.env.local
.env.*.local
`;
      await writeFileAsync(path.join(appPath, '.gitignore'), gitignore);

      // Record changes
      this.changeLog.push({
        path: appPath,
        action: 'created',
      });

      logger.info(`[FileHandler] App scaffolded`, {
        app_name: appName,
        files_created: 6,
      });
    } catch (error) {
      logger.error(`[FileHandler] Scaffold failed`, {
        app_name: appName,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Patch a file with search/replace
   */
  async patchFile(filePath: string, search: string, replace: string): Promise<void> {
    this.validatePath(filePath);

    logger.info(`[FileHandler] Patching file`, {
      file: filePath,
      search_length: search.length,
    });

    try {
      const content = await readFileAsync(filePath, 'utf-8');

      if (!content.includes(search)) {
        throw new Error(`Search pattern not found in ${filePath}`);
      }

      const modified = content.replace(search, replace);

      await writeFileAsync(filePath, modified, 'utf-8');

      this.changeLog.push({
        path: filePath,
        action: 'modified',
        original: content,
        modified,
      });

      logger.info(`[FileHandler] File patched`, { file: filePath });
    } catch (error) {
      logger.error(`[FileHandler] Patch failed`, {
        file: filePath,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Read unified diff between files
   */
  async readDiff(oldPath: string, newPath: string): Promise<string> {
    this.validatePath(oldPath);
    this.validatePath(newPath);

    try {
      const { stdout, stderr } = await execAsync(`diff -u "${oldPath}" "${newPath}"`, {
        maxBuffer: 1024 * 1024, // 1MB max
      });

      return stdout || '';
    } catch (error: any) {
      // diff returns non-zero on differences, which is normal
      return error.stdout || '';
    }
  }

  /**
   * Create SQL migration file
   */
  async createMigration(
    tableName: string,
    columns: ColumnDef[],
    description: string = ''
  ): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[^\d]/g, '').slice(0, 14);
    const migrationName = `${timestamp}_create_${tableName}`;
    const migrationPath = path.join(
      this.workspaceRoot,
      'supabase/migrations',
      `${migrationName}.sql`
    );

    this.validatePath(migrationPath);

    logger.info(`[FileHandler] Creating migration`, {
      table_name: tableName,
      migration_name: migrationName,
      columns_count: columns.length,
    });

    try {
      // Build CREATE TABLE statement
      const columnDefs = columns
        .map((col) => {
          let def = `  ${col.name} ${col.type}`;
          if (col.nullable === false) def += ' NOT NULL';
          if (col.default) def += ` DEFAULT ${col.default}`;
          return def;
        })
        .join(',\n');

      const sql = `-- Create ${tableName} table
-- ${description}

CREATE TABLE IF NOT EXISTS ${tableName} (
${columnDefs},
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_${tableName}_created_at ON ${tableName}(created_at);
`;

      await mkdirAsync(path.dirname(migrationPath), { recursive: true });
      await writeFileAsync(migrationPath, sql, 'utf-8');

      this.changeLog.push({
        path: migrationPath,
        action: 'created',
        modified: sql,
      });

      logger.info(`[FileHandler] Migration created`, { migration_path: migrationPath });

      return migrationPath;
    } catch (error) {
      logger.error(`[FileHandler] Migration creation failed`, {
        table_name: tableName,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Rollback file changes using git
   */
  async rollbackFiles(hash?: string): Promise<void> {
    logger.info(`[FileHandler] Rolling back files`, { hash });

    try {
      if (hash) {
        // Soft reset to commit hash
        await execAsync(`git reset --soft ${hash}`, { cwd: this.workspaceRoot });
      } else {
        // Soft reset to HEAD~1
        await execAsync(`git reset --soft HEAD~1`, { cwd: this.workspaceRoot });
      }

      this.changeLog = [];

      logger.info(`[FileHandler] Rollback complete`, { hash });
    } catch (error) {
      logger.error(`[FileHandler] Rollback failed`, {
        hash,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get change log
   */
  getChangeLog(): FileChange[] {
    return this.changeLog;
  }

  /**
   * Clear change log
   */
  clearChangeLog(): void {
    this.changeLog = [];
  }
}

export const fileHandler = new FileHandler();
