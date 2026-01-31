// src/utils/normalize.ts
import { parsePhoneNumberFromString } from 'libphonenumber-js';

export function normalizeNumber(input?: string) {
  const raw = (input || '').trim();
  const digitsOnly = raw.replace(/\D/g, '');
  try {
    const parsed = parsePhoneNumberFromString(raw);
    if (parsed && parsed.isValid()) {
      return { normalized: parsed.number, digitsOnly: parsed.nationalNumber.replace(/\D/g, '' ) };
    }
  } catch (e) {
    // fallback to digitsOnly
  }
  return { normalized: null, digitsOnly };
}
