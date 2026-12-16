'use strict';
const crypto = require('node:crypto');
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored).split(':');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const candidate = crypto.scryptSync(String(password), salt, 64);
    return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
  } catch { return false; }
}
const newToken = (prefix = 'hk') => `${prefix}_${crypto.randomBytes(24).toString('base64url')}`;
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const canWrite = (role) => role === 'admin' || role === 'member';
const isAdmin = (role) => role === 'admin';
module.exports = { hashPassword, verifyPassword, newToken, hashToken, canWrite, isAdmin };
