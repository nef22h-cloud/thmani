// تشفير النسخة الاحتياطية بكلمة سر (AES-GCM 256، والمفتاح من كلمة السر بـ PBKDF2)

const ITER = 250_000;
const enc = new TextEncoder();
const toB64 = (buf) => {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export const isEncryptedBackup = (obj) => obj?.app === 'damani' && obj.encrypted === true;

/** يرجع نص JSON للملف المشفّر */
export async function encryptBackupText(plainText, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITER);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plainText));
  return JSON.stringify({ app: 'damani', encrypted: true, version: 1, kdf: 'PBKDF2-SHA256', iterations: ITER, salt: toB64(salt), iv: toB64(iv), data: toB64(data) });
}

/** يرجع النص الأصلي، أو يرمي WrongPasswordError */
export class WrongPasswordError extends Error {}
export async function decryptBackup(obj, password) {
  const key = await deriveKey(password, fromB64(obj.salt), obj.iterations ?? ITER);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(obj.iv) }, key, fromB64(obj.data));
    return new TextDecoder().decode(plain);
  } catch {
    throw new WrongPasswordError('كلمة السر غلط');
  }
}
