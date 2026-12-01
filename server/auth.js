import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getTokenSecret() {
  if (process.env.TOKEN_SECRET && process.env.TOKEN_SECRET.length >= 16) {
    return process.env.TOKEN_SECRET;
  }
  const dataDir = process.env.DB_DIR || path.join(__dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const secretPath = path.join(dataDir, '.token_secret');
  if (fs.existsSync(secretPath)) {
    return fs.readFileSync(secretPath, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretPath, generated, { mode: 0o600 });
  return generated;
}

const TOKEN_SECRET = getTokenSecret();
const TOKEN_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function base64UrlEncode(str) {
  return Buffer.from(str, 'utf8').toString('base64url');
}

function base64UrlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

export function createToken(user) {
  const payload = {
    uid: user.id,
    role: user.role,
    store_id: user.store_id ?? null,
    exp: Date.now() + TOKEN_TTL_MS
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(encoded));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function isCashier(user) {
  return user?.role === 'cashier';
}

export function isStoreOwner(user) {
  return user?.role === 'owner' || user?.role === 'store_owner';
}

export function isOwnerOrAdmin(user) {
  return user?.role === 'super_admin' || isStoreOwner(user);
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const user = db
    .prepare('SELECT id, store_id, name, email, role, phone, is_active, created_at FROM users WHERE id = ?')
    .get(payload.uid);
  if (!user) {
    return res.status(401).json({ error: 'User not found' });
  }
  if (user.is_active === 0) {
    return res.status(403).json({ error: 'ACCOUNT_DISABLED' });
  }

  req.user = user;

  // Determine active store context (super_admin can inspect any store via X-Inspect-Store-Id header)
  if (user.role === 'super_admin') {
    const inspectId = Number(req.headers['x-inspect-store-id'] || req.query.inspect_store_id || 0);
    req.activeStoreId = inspectId > 0 ? inspectId : null;
    req.isInspecting = inspectId > 0;
  } else {
    req.activeStoreId = user.store_id;
    req.isInspecting = false;
    const store = db.prepare('SELECT id, subscription_status FROM stores WHERE id = ?').get(user.store_id);
    if (!store) {
      return res.status(403).json({ error: 'Store not found' });
    }
    if (store.subscription_status === 'suspended') {
      return res.status(403).json({ error: 'STORE_SUSPENDED' });
    }
  }

  next();
}

export function requireStoreContext(req, res, next) {
  if (!req.activeStoreId) {
    return res.status(400).json({ error: 'No active store selected' });
  }
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.activeStoreId);
  if (!store) {
    return res.status(404).json({ error: 'Store not found' });
  }
  req.store = store;
  next();
}

export function requireOwnerOrAdmin(req, res, next) {
  if (!isOwnerOrAdmin(req.user)) {
    return res.status(403).json({ error: 'FORBIDDEN_CASHIER' });
  }
  next();
}

export function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'super_admin') {
    return res.status(403).json({ error: 'Super admin access required' });
  }
  next();
}
