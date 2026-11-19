/**
 * ByeBut Backend - Bulk User Import Service
 *
 * Importación masiva de usuarios para empresas desde CSV.
 * Soporta creación de usuarios y asignación a organizaciones.
 *
 * Formato CSV esperado:
 * email,firstName,lastName,role,department
 * john.doe@company.com,John,Doe,member,Engineering
 * jane.smith@company.com,Jane,Smith,admin,HR
 */

import { supabaseAdmin } from './supabaseClient.js';
import { auditLog, extractIp } from './auditLogger.js';
import type { AuditLogEntry } from './auditLogger.js';
import { randomInt } from 'node:crypto';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface CSVUserRow {
  email: string;
  firstName?: string;
  lastName?: string;
  role?: 'owner' | 'admin' | 'member' | 'viewer';
  department?: string;
}

export interface BulkImportResult {
  success: boolean;
  totalRows: number;
  imported: number;
  failed: number;
  skipped: number;
  errors: Array<{
    row: number;
    email: string;
    error: string;
  }>;
  importedUsers: Array<{
    userId: string;
    email: string;
    role: string;
  }>;
}

export interface BulkImportOptions {
  organizationId: string;
  defaultRole?: 'owner' | 'admin' | 'member' | 'viewer';
  sendInvitations?: boolean;
  skipExisting?: boolean;
}

// ─── CSV Parsing ───────────────────────────────────────────────────────────

/**
 * Parse CSV string into array of user rows
 */
export function parseCSV(csvContent: string): CSVUserRow[] {
  const lines = csvContent.trim().split('\n');
  const users: CSVUserRow[] = [];

  // Skip header row if present
  const firstLine = lines[0] ?? '';
  const startIndex = firstLine.toLowerCase().includes('email') ? 1 : 0;

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i]?.trim() ?? '';
    if (!line) continue;

    // Parse CSV (handle quoted values)
    const values = parseCSVLine(line);

    if (values.length < 1) continue;

    users.push({
      email: values[0]?.trim() || '',
      firstName: values[1]?.trim() || '',
      lastName: values[2]?.trim() || '',
      role: (values[3]?.trim() as 'owner' | 'admin' | 'member' | 'viewer') || undefined,
      department: values[4]?.trim() || '',
    });
  }

  return users;
}

/**
 * Parse a single CSV line handling quoted values
 */
function parseCSVLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      values.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  values.push(current);
  return values;
}

// ─── Validation ───────────────────────────────────────────────────────────

/**
 * Validate CSV user row
 */
export function validateUserRow(
  row: CSVUserRow,
  rowIndex: number
): { valid: boolean; error?: string } {
  if (!row.email) {
    return { valid: false, error: 'Email is required' };
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(row.email)) {
    return { valid: false, error: 'Invalid email format' };
  }

  if (row.role && !['owner', 'admin', 'member', 'viewer'].includes(row.role)) {
    return {
      valid: false,
      error: `Invalid role: ${row.role}. Must be owner, admin, member, or viewer`,
    };
  }

  return { valid: true };
}

// ─── Bulk Import ───────────────────────────────────────────────────────────

/**
 * Import users from CSV content
 */
export async function bulkImportUsers(
  csvContent: string,
  options: BulkImportOptions,
  auditContext?: { ipAddress?: string; userAgent?: string; userId?: string }
): Promise<BulkImportResult> {
  const {
    organizationId,
    defaultRole = 'member',
    sendInvitations = true,
    skipExisting = true,
  } = options;

  // Parse CSV
  const users = parseCSV(csvContent);
  const result: BulkImportResult = {
    success: true,
    totalRows: users.length,
    imported: 0,
    failed: 0,
    skipped: 0,
    errors: [],
    importedUsers: [],
  };

  console.log(
    `[BulkImport] Starting import for organization ${organizationId} with ${users.length} users`
  );

  // Process each user
  for (let i = 0; i < users.length; i++) {
    const row = users[i];
    if (!row) {
      continue;
    }
    const rowIndex = i + 1;

    // Validate row
    const validation = validateUserRow(row, rowIndex);
    if (!validation.valid) {
      result.failed++;
      result.errors.push({
        row: rowIndex,
        email: row.email,
        error: validation.error || 'Validation failed',
      });
      continue;
    }

    try {
      // Check if user already exists
      const { data: existingUser, error: checkError } = await supabaseAdmin
        .from('profiles')
        .select('id, email')
        .eq('email', row.email)
        .single();

      let userId: string;

      if (existingUser && !checkError) {
        // User exists
        if (skipExisting) {
          result.skipped++;
          console.log(`[BulkImport] Skipping existing user: ${row.email}`);
          continue;
        }

        userId = existingUser.id;
      } else {
        // Create new user
        const password = generateRandomPassword();
        const displayName =
          `${row.firstName || ''} ${row.lastName || ''}`.trim() || row.email.split('@')[0];

        const { data: authData, error: createError } = await supabaseAdmin.auth.admin.createUser({
          email: row.email,
          password,
          email_confirm: true,
          user_metadata: {
            displayName,
            firstName: row.firstName,
            lastName: row.lastName,
            department: row.department,
          },
        });

        if (createError || !authData.user) {
          result.failed++;
          result.errors.push({
            row: rowIndex,
            email: row.email,
            error: createError?.message || 'Failed to create user',
          });
          continue;
        }

        userId = authData.user.id;
        console.log(`[BulkImport] Created user: ${row.email} (${userId})`);

        // Audit log: user created
        if (auditContext) {
          await auditLog(supabaseAdmin, {
            userId,
            eventType: 'user_created_bulk_import',
            ipAddress: auditContext.ipAddress,
            userAgent: auditContext.userAgent,
            success: true,
            additionalMetadata: {
              organizationId,
              importedBy: auditContext.userId,
            },
          } satisfies AuditLogEntry);
        }
      }

      // Assign role to organization
      const role = row.role || defaultRole;
      const { error: memberError } = await supabaseAdmin.from('organization_members').upsert(
        {
          org_id: organizationId,
          user_id: userId,
          role,
          invited_at: new Date().toISOString(),
          joined_at: new Date().toISOString(),
        },
        {
          onConflict: 'org_id,user_id',
        }
      );

      if (memberError) {
        result.failed++;
        result.errors.push({
          row: rowIndex,
          email: row.email,
          error: `Failed to assign to organization: ${memberError.message}`,
        });
        continue;
      }

      result.imported++;
      result.importedUsers.push({
        userId,
        email: row.email,
        role,
      });

      console.log(`[BulkImport] Imported user: ${row.email} as ${role}`);

      // TODO: Send invitation email if sendInvitations is true
      // This would integrate with the emailService
    } catch (error: any) {
      result.failed++;
      result.errors.push({
        row: rowIndex,
        email: row.email,
        error: error.message || 'Unknown error',
      });
      console.error(`[BulkImport] Error processing row ${rowIndex}:`, error);
    }
  }

  result.success = result.failed === 0;

  // Audit log: bulk import completed
  if (auditContext) {
    await auditLog(supabaseAdmin, {
      userId: auditContext.userId,
      eventType: 'bulk_import_completed',
      ipAddress: auditContext.ipAddress,
      userAgent: auditContext.userAgent,
      success: result.success,
      additionalMetadata: {
        organizationId,
        totalRows: result.totalRows,
        imported: result.imported,
        failed: result.failed,
        skipped: result.skipped,
      },
    } satisfies AuditLogEntry);
  }

  console.log(
    `[BulkImport] Import completed: ${result.imported} imported, ${result.failed} failed, ${result.skipped} skipped`
  );

  return result;
}

// ─── Helpers ─────────────────────────────────────────────────────────────

/**
 * Generate a random password for new users
 */
function generateRandomPassword(): string {
  const length = 16;
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
  let password = '';

  for (let i = 0; i < length; i++) {
    password += charset.charAt(randomInt(charset.length));
  }

  return password;
}

/**
 * Generate CSV template
 */
export function generateCSVTemplate(): string {
  return `email,firstName,lastName,role,department
john.doe@company.com,John,Doe,member,Engineering
jane.smith@company.com,Jane,Smith,admin,HR
bob.wilson@company.com,Bob,Wilson,member,Sales`;
}

export default {
  parseCSV,
  validateUserRow,
  bulkImportUsers,
  generateCSVTemplate,
};
