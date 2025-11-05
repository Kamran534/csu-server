import crypto from 'crypto';

/**
 * Generate a secure API key for terminal authentication
 */
export function generateApiKey(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Verify terminal API key
 */
export async function verifyApiKey(apiKey: string): Promise<boolean> {
  // This is a simple verification - in production, you might want to use JWT or more sophisticated auth
  return apiKey.length === 64; // hex string of 32 bytes
}

/**
 * Hash sensitive data
 */
export function hashData(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}
