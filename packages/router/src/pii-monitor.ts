export interface PiiScanResult {
  readonly detected: boolean;
  readonly categories: readonly string[];
}

// 16 digits, optionally grouped with spaces or dashes (4-4-4-4)
const CREDIT_CARD_PATTERN = /\b(\d{4}[\s\-]?\d{4}[\s\-]?\d{4}[\s\-]?\d{4})\b/g;

// Aadhaar spaced format: 4 4 4
const AADHAAR_SPACED_PATTERN = /\b\d{4}\s\d{4}\s\d{4}\b/g;

// Aadhaar plain: exactly 12 consecutive digits (standalone)
const AADHAAR_PLAIN_PATTERN = /\b\d{12}\b/g;

// Indian phone: +91 followed by 10 digits (with optional spaces/dashes)
// or 0 followed by exactly 10 digits
const PHONE_IN_PATTERN = /(\+91[\s\-]?\d{5}[\s\-]?\d{5}\b|(?<!\d)0\d{10}\b)/g;

function luhnCheck(digits: string): boolean {
  let sum = 0;
  let isOdd = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number(digits[i]);
    if (isOdd) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    isOdd = !isOdd;
  }
  return sum % 10 === 0;
}

/**
 * Scans text for common PII patterns (OWASP LLM06).
 *
 * Pure function — no I/O. Does NOT redact content.
 * Callers should write an audit event with the returned categories
 * and return the original text unchanged to preserve tool functionality.
 */
export function scanForPii(text: string): PiiScanResult {
  const categories = new Set<string>();

  // Credit card: require Luhn validation to minimise false positives
  const cardMatches = [...text.matchAll(CREDIT_CARD_PATTERN)];
  for (const match of cardMatches) {
    const digits = (match[1] ?? '').replace(/[\s\-]/g, '');
    if (digits.length === 16 && luhnCheck(digits)) {
      categories.add('credit_card');
      break;
    }
  }

  // Aadhaar: spaced or plain 12-digit format
  if (AADHAAR_SPACED_PATTERN.test(text)) {
    categories.add('aadhaar');
  }
  AADHAAR_SPACED_PATTERN.lastIndex = 0;

  if (!categories.has('aadhaar') && AADHAAR_PLAIN_PATTERN.test(text)) {
    categories.add('aadhaar');
  }
  AADHAAR_PLAIN_PATTERN.lastIndex = 0;

  // Indian phone
  if (PHONE_IN_PATTERN.test(text)) {
    categories.add('phone_in');
  }
  PHONE_IN_PATTERN.lastIndex = 0;

  const categoryList = [...categories];
  return {
    detected: categoryList.length > 0,
    categories: categoryList,
  };
}
