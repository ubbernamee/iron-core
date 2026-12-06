import { FullBackupPayload } from '../types';

export interface EncryptedBackupEnvelope {
  __e2ee: 'aes-256-gcm-v1';
  salt: string;
  iv: string;
  sha256: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 150_000;

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(secret: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret.trim().toLowerCase()),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedBackupEnvelope(val: unknown): val is EncryptedBackupEnvelope {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const o = val as Record<string, unknown>;
  return (
    o.__e2ee === 'aes-256-gcm-v1' &&
    typeof o.salt === 'string' &&
    typeof o.iv === 'string' &&
    typeof o.sha256 === 'string' &&
    typeof o.ciphertext === 'string'
  );
}

export async function encryptBackupEnvelope(
  payload: FullBackupPayload,
  secretKey: string
): Promise<EncryptedBackupEnvelope> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API недоступен в этом окружении');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const sha256 = await sha256Hex(plainBytes);
  const aesKey = await deriveAesKey(secretKey, salt);

  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    aesKey,
    plainBytes as BufferSource
  );

  return {
    __e2ee: 'aes-256-gcm-v1',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    sha256,
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptBackupEnvelope(
  raw: unknown,
  secretKey: string
): Promise<Partial<FullBackupPayload>> {
  // Backward-compatible passthrough for legacy unencrypted backups
  if (!isEncryptedBackupEnvelope(raw)) {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return raw as Partial<FullBackupPayload>;
    }
    throw new Error('Некорректный формат бэкапа');
  }

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API недоступен для расшифровки');
  }

  const salt = base64ToBytes(raw.salt);
  const iv = base64ToBytes(raw.iv);
  const cipherBytes = base64ToBytes(raw.ciphertext);
  const aesKey = await deriveAesKey(secretKey, salt);

  let plainBuf: ArrayBuffer;
  try {
    plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      aesKey,
      cipherBytes as BufferSource
    );
  } catch {
    throw new Error('Неверный ключ шифрования или повреждённые данные бэкапа');
  }

  const plainBytes = new Uint8Array(plainBuf);
  const actualHash = await sha256Hex(plainBytes);
  if (actualHash !== raw.sha256) {
    throw new Error('Нарушена целостность бэкапа (SHA-256 mismatch)');
  }

  const text = new TextDecoder('utf-8', { fatal: true }).decode(plainBytes);
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Повреждённая структура расшифрованного бэкапа');
  }
  return parsed as Partial<FullBackupPayload>;
}
