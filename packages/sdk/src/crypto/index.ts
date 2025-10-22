/**
 * Cryptography utilities for encrypting/decrypting health records
 */

import type { EncryptedRecord } from '@fhirblocks/types';

/**
 * Generate a random AES-256 key
 */
export async function generateSymmetricKey(): Promise<CryptoKey> {
  return await crypto.subtle.generateKey(
    {
      name: 'AES-GCM',
      length: 256
    },
    true,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt data with AES-256-GCM
 */
export async function encryptData(
  data: string,
  key: CryptoKey
): Promise<{ encrypted: string; iv: string }> {
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);

  // Generate random IV
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // Encrypt
  const encrypted = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv
    },
    key,
    dataBuffer
  );

  return {
    encrypted: bufferToBase64(encrypted),
    iv: bufferToBase64(iv)
  };
}

/**
 * Decrypt data with AES-256-GCM
 */
export async function decryptData(
  encryptedData: string,
  key: CryptoKey,
  iv: string
): Promise<string> {
  const encrypted = base64ToBuffer(encryptedData);
  const ivBuffer = base64ToBuffer(iv);

  const decrypted = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: ivBuffer
    },
    key,
    encrypted
  );

  const decoder = new TextDecoder();
  return decoder.decode(decrypted);
}

/**
 * Export symmetric key to base64
 */
export async function exportSymmetricKey(key: CryptoKey): Promise<string> {
  const exported = await crypto.subtle.exportKey('raw', key);
  return bufferToBase64(exported);
}

/**
 * Import symmetric key from base64
 */
export async function importSymmetricKey(keyString: string): Promise<CryptoKey> {
  const keyBuffer = base64ToBuffer(keyString);
  return await crypto.subtle.importKey(
    'raw',
    keyBuffer,
    'AES-GCM',
    true,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt FHIR record for storage
 * Returns encrypted data and IV
 */
export async function encryptRecord(
  fhirData: any,
  symmetricKey: CryptoKey
): Promise<EncryptedRecord> {
  const jsonString = JSON.stringify(fhirData);
  const { encrypted, iv } = await encryptData(jsonString, symmetricKey);
  const exportedKey = await exportSymmetricKey(symmetricKey);

  return {
    encryptedData: encrypted,
    encryptedSymmetricKey: exportedKey, // Note: In production, this should be encrypted with user's public key
    iv
  };
}

/**
 * Decrypt FHIR record
 */
export async function decryptRecord(
  encryptedRecord: EncryptedRecord
): Promise<any> {
  const symmetricKey = await importSymmetricKey(encryptedRecord.encryptedSymmetricKey);
  const decrypted = await decryptData(
    encryptedRecord.encryptedData,
    symmetricKey,
    encryptedRecord.iv
  );

  return JSON.parse(decrypted);
}

// ============================================================
// Helper Functions
// ============================================================

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}
