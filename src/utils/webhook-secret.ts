import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit nonce recommended for GCM

function deriveKey(secret: string) {
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptWebhookSecret(secret: string, masterKey: string) {
  if (!masterKey) {
    throw new Error('WEBHOOK_SECRET_KEY is required to encrypt webhook secrets');
  }
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, deriveKey(masterKey), iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${encrypted.toString('hex')}:${tag.toString('hex')}`;
}

export function decryptWebhookSecret(ciphertext: string, masterKey: string) {
  if (!masterKey) {
    throw new Error('WEBHOOK_SECRET_KEY is required to decrypt webhook secrets');
  }
  const parts = ciphertext?.split(':') ?? [];
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }
  const [ivHex, textHex, tagHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const encrypted = Buffer.from(textHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, deriveKey(masterKey), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}
