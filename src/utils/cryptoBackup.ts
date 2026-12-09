import { FullBackupPayload } from '../types';
import { safeJsonParse } from './security';

export interface EncryptedBackupEnvelope {
  __e2ee: 'aes-256-gcm-v1' | 'aes-256-gcm-v2';
  iterations?: number;
  salt: string;
  iv: string;
  sha256: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS_V1 = 150_000;
const PBKDF2_ITERATIONS_V2 = 310_000;
const MIN_PBKDF2_ITERATIONS = 100_000;
const MAX_PBKDF2_ITERATIONS = 1_000_000;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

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

async function deriveAesKey(
  secret: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const normalized = secret.trim().toLowerCase();
  if (normalized.length < 6) {
    throw new Error('Ключ шифрования слишком короткий (минимум 6 символов)');
  }
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(normalized),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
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
  const validVersion = o.__e2ee === 'aes-256-gcm-v1' || o.__e2ee === 'aes-256-gcm-v2';
  const validIterations =
    o.iterations === undefined ||
    (typeof o.iterations === 'number' &&
      Number.isInteger(o.iterations) &&
      o.iterations >= MIN_PBKDF2_ITERATIONS &&
      o.iterations <= MAX_PBKDF2_ITERATIONS);
  return (
    validVersion &&
    validIterations &&
    typeof o.salt === 'string' &&
    typeof o.iv === 'string' &&
    typeof o.sha256 === 'string' &&
    SHA256_HEX_RE.test(o.sha256) &&
    typeof o.ciphertext === 'string' &&
    o.ciphertext.length > 0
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
  const aesKey = await deriveAesKey(secretKey, salt, PBKDF2_ITERATIONS_V2);

  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    aesKey,
    plainBytes as BufferSource
  );

  return {
    __e2ee: 'aes-256-gcm-v2',
    iterations: PBKDF2_ITERATIONS_V2,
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
      const obj = raw as Record<string, unknown>;
      if ('__e2ee' in obj) {
        throw new Error('Повреждённый заголовок зашифрованного бэкапа');
      }
      return raw as Partial<FullBackupPayload>;
    }
    throw new Error('Некорректный формат бэкапа');
  }

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API недоступен для расшифровки');
  }

  const salt = base64ToBytes(raw.salt);
  const iv = base64ToBytes(raw.iv);
  if (salt.length !== 16 || iv.length !== 12) {
    throw new Error('Некорректные криптографические параметры бэкапа');
  }

  const cipherBytes = base64ToBytes(raw.ciphertext);
  const iterations =
    raw.__e2ee === 'aes-256-gcm-v2'
      ? raw.iterations ?? PBKDF2_ITERATIONS_V2
      : PBKDF2_ITERATIONS_V1;

  const aesKey = await deriveAesKey(secretKey, salt, iterations);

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
  const parsed = safeJsonParse<unknown>(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Повреждённая структура расшифрованного бэкапа');
  }
  return parsed as Partial<FullBackupPayload>;
}
