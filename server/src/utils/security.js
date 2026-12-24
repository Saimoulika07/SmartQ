import crypto from 'node:crypto';

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SPECIAL = '@#$%!&*';
const ALL = UPPER + LOWER + DIGITS + SPECIAL;

const pickRandomChar = (charset) => charset[crypto.randomInt(0, charset.length)];

/**
 * Generates a cryptographically secure temporary password guaranteed to satisfy
 * SmartQ's password policy (uppercase, lowercase, digit, special char).
 */
export const generateTemporaryPassword = (length = 14) => {
  const targetLength = Math.max(12, length);
  const chars = [
    pickRandomChar(UPPER),
    pickRandomChar(LOWER),
    pickRandomChar(DIGITS),
    pickRandomChar(SPECIAL),
  ];

  while (chars.length < targetLength) {
    chars.push(pickRandomChar(ALL));
  }

  // Fisher-Yates shuffle using crypto.randomInt
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
};

export const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
