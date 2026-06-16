import { describe, it, expect } from 'vitest';
import { scanForPii } from '../pii-monitor.js';

describe('scanForPii', () => {
  // ── No PII — should not detect ────────────────────────────────────────────
  it.each([
    ['Your order has been placed.'],
    ['The delivery will arrive in 30 minutes.'],
    ['Item #12345 is out of stock.'],
    [''],
    ['Total: ₹499. Estimated delivery: 45 min.'],
  ])('returns detected=false for safe text: %s', (text) => {
    const result = scanForPii(text);
    expect(result.detected).toBe(false);
    expect(result.categories).toHaveLength(0);
  });

  // ── Credit card numbers ───────────────────────────────────────────────────
  it('detects a Luhn-valid Visa card number (plain)', () => {
    const result = scanForPii('Payment card: 4111111111111111');
    expect(result.detected).toBe(true);
    expect(result.categories).toContain('credit_card');
  });

  it('detects a card number with spaces', () => {
    const result = scanForPii('Card: 4111 1111 1111 1111');
    expect(result.detected).toBe(true);
    expect(result.categories).toContain('credit_card');
  });

  it('does not flag a Luhn-invalid 16-digit sequence', () => {
    // 1234567890123456 fails Luhn check
    const result = scanForPii('ID: 1234567890123456');
    expect(result.categories).not.toContain('credit_card');
  });

  // ── Aadhaar numbers ───────────────────────────────────────────────────────
  it('detects Aadhaar in 4-4-4 spaced format', () => {
    const result = scanForPii('Aadhaar: 1234 5678 9012');
    expect(result.detected).toBe(true);
    expect(result.categories).toContain('aadhaar');
  });

  it('detects Aadhaar in plain 12-digit format', () => {
    const result = scanForPii('Aadhaar number is 123456789012');
    expect(result.detected).toBe(true);
    expect(result.categories).toContain('aadhaar');
  });

  // ── Indian phone numbers ──────────────────────────────────────────────────
  it('detects Indian mobile with +91 prefix and spaces', () => {
    const result = scanForPii('Call us at +91 98765 43210');
    expect(result.detected).toBe(true);
    expect(result.categories).toContain('phone_in');
  });

  it('detects Indian mobile with +91 no spaces', () => {
    const result = scanForPii('Phone: +919876543210');
    expect(result.detected).toBe(true);
    expect(result.categories).toContain('phone_in');
  });

  it('detects Indian mobile with 0 prefix', () => {
    const result = scanForPii('Contact: 09876543210');
    expect(result.detected).toBe(true);
    expect(result.categories).toContain('phone_in');
  });

  // ── Multiple categories ───────────────────────────────────────────────────
  it('returns all detected categories when multiple PII types are present', () => {
    const result = scanForPii('Card: 4111 1111 1111 1111, Phone: +91 98765 43210');
    expect(result.categories).toContain('credit_card');
    expect(result.categories).toContain('phone_in');
    expect(result.detected).toBe(true);
  });

  // ── Structure ─────────────────────────────────────────────────────────────
  it('returns unique categories (no duplicates)', () => {
    const result = scanForPii('+91 98765 43210 and also +91 11111 22222');
    const phoneCategoryCount = result.categories.filter((c) => c === 'phone_in').length;
    expect(phoneCategoryCount).toBe(1);
  });
});
