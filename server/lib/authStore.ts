import crypto from 'node:crypto';
import { promises as fsp } from 'node:fs';
import path from 'node:path';
import {
  timingSafeStringCompare,
  timingSafeHashCompare,
  timingSafeDelay,
} from './timingSafeUtils.js';

export interface RegisterUserInput {
  email: string;
  password: string;
  displayName?: string;
}

export interface LoginUserInput {
  email: string;
  password: string;
}

interface AuthUserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthStoreFile {
  users: AuthUserRecord[];
}

const STORE_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_FILE = path.join(STORE_DIR, 'authStore.json');
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;

// SECURITY: Use process.env, never hardcode secrets
const DEFAULT_JWT_SECRET = process.env.JWT_SECRET;
if (!DEFAULT_JWT_SECRET || DEFAULT_JWT_SECRET.length < 32) {
  throw new Error(
    'JWT_SECRET environment variable is required and must be at least 32 characters (set in Railway secrets)'
  );
}

async function ensureStoreFile() {
  await fsp.mkdir(STORE_DIR, { recursive: true });
  try {
    await fsp.access(STORE_FILE);
  } catch {
    await fsp.writeFile(STORE_FILE, JSON.stringify({ users: [] }, null, 2), 'utf8');
  }
}

async function readStore(): Promise<AuthStoreFile> {
  await ensureStoreFile();
  const raw = await fsp.readFile(STORE_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw) as Partial<AuthStoreFile>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
    };
  } catch {
    await fsp.writeFile(STORE_FILE, JSON.stringify({ users: [] }, null, 2), 'utf8');
    return { users: [] };
  }
}

async function writeStore(data: AuthStoreFile) {
  await ensureStoreFile();
  await fsp.writeFile(STORE_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashPassword(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, 120000, 64, 'sha512', (err, key) => {
      if (err) reject(err);
      else resolve(key.toString('hex'));
    });
  });
}

function createToken(user: Pick<AuthUserRecord, 'id' | 'email' | 'displayName'>) {
  const secret = process.env['JWT_SECRET'] || DEFAULT_JWT_SECRET;
  const header = {
    alg: 'HS256',
    typ: 'JWT',
  };
  const payload = {
    sub: user.id,
    email: user.email,
    displayName: user.displayName,
    exp: Math.floor((Date.now() + SESSION_TTL_MS) / 1000),
    iat: Math.floor(Date.now() / 1000),
  };

  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret!)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url');

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function verifyToken(token: string) {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerSegment, payloadSegment, signature] = parts;
  if (!headerSegment || !payloadSegment || !signature) {
    return null;
  }
  const secret = process.env['JWT_SECRET'] || DEFAULT_JWT_SECRET;
  const expected = crypto
    .createHmac('sha256', secret!)
    .update(`${headerSegment}.${payloadSegment}`)
    .digest('base64url');

  // Use timing-safe comparison for JWT signature
  if (timingSafeStringCompare(signature, expected)) {
    try {
      const payload = JSON.parse(Buffer.from(payloadSegment, 'base64url').toString('utf8')) as {
        sub: string;
        email: string;
        displayName: string;
        exp: number;
      };

      if (payload.exp * 1000 < Date.now()) {
        return null;
      }

      return payload;
    } catch {
      return null;
    }
  }

  return null;
}

function sanitizeUser(user: AuthUserRecord) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function registerUser(input: RegisterUserInput) {
  const email = normalizeEmail(input.email);
  const displayName: string = input.displayName?.trim() || email.split('@')[0] || email;
  const password = input.password.trim();

  if (!isValidEmail(email)) {
    throw new Error('INVALID_EMAIL');
  }

  if (password.length < 8) {
    throw new Error('WEAK_PASSWORD');
  }

  const store = await readStore();
  const existing = store.users.find((user) => user.email === email);
  if (existing) {
    throw new Error('EMAIL_ALREADY_EXISTS');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = await hashPassword(password, salt);
  const now = new Date().toISOString();
  const userRecord: AuthUserRecord = {
    id: crypto.randomUUID(),
    email,
    displayName,
    passwordHash,
    passwordSalt: salt,
    createdAt: now,
    updatedAt: now,
  };

  store.users.push(userRecord);
  await writeStore(store);

  const token = createToken({
    id: userRecord.id,
    email: userRecord.email,
    displayName: userRecord.displayName,
  });

  return {
    token,
    userId: userRecord.id,
    email: userRecord.email,
    displayName: userRecord.displayName,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  };
}

export async function loginUser(input: LoginUserInput) {
  const email = normalizeEmail(input.email);
  const store = await readStore();
  const user = store.users.find((entry) => entry.email === email);

  if (!user) {
    // Still apply timing-safe delay even for non-existent users (defense in depth)
    await timingSafeDelay();
    throw new Error('INVALID_CREDENTIALS');
  }

  const passwordHash = await hashPassword(input.password.trim(), user.passwordSalt);

  // Use timing-safe hash comparison instead of crypto.timingSafeEqual directly
  if (!timingSafeHashCompare(passwordHash, user.passwordHash)) {
    // Apply timing-safe delay for failed authentication
    await timingSafeDelay();
    throw new Error('INVALID_CREDENTIALS');
  }

  const token = createToken({ id: user.id, email: user.email, displayName: user.displayName });
  return {
    token,
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  };
}

export async function getUserByEmail(email: string) {
  const store = await readStore();
  const user = store.users.find((entry) => entry.email === normalizeEmail(email));
  return user ? sanitizeUser(user) : null;
}

export async function getUserFromToken(token: string) {
  const payload = verifyToken(token);
  if (!payload) {
    return null;
  }

  const store = await readStore();
  const user = store.users.find((entry) => entry.id === payload.sub);
  return user ? sanitizeUser(user) : null;
}
