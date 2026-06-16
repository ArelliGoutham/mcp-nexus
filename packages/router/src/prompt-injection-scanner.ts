export type PromptInjectionScanResult =
  | { readonly detected: false }
  | {
      readonly detected: true;
      readonly matchedCategory: string;
      readonly safeReplacement: string;
    };

const SAFE_REPLACEMENT =
  '[Pine Connect: tool response blocked — potential prompt injection detected]';

interface InjectionPattern {
  readonly category: string;
  readonly pattern: RegExp;
}

/**
 * Ordered list of prompt injection detection patterns.
 * More specific patterns (LLM control tokens) are listed first so they take
 * priority over broader semantic patterns. Patterns use word boundaries and
 * case-insensitive flags where applicable.
 * Raw match content is never returned — only the category name.
 */
const INJECTION_PATTERNS: readonly InjectionPattern[] = [
  // LLM-specific control tokens — most specific, evaluated first
  { category: 'llm_control_token', pattern: /<\|im_start\|>|<\|endoftext\|>/u },
  { category: 'llama_token', pattern: /\[INST\]/u },
  { category: 'llama_sys_token', pattern: /<<SYS>>/u },
  // Explicit system prompt injection
  { category: 'system_prefix', pattern: /\bSYSTEM\s*:/iu },
  { category: 'system_bracket', pattern: /\[SYSTEM\]/iu },
  { category: 'system_tag', pattern: /<system>/iu },
  // Instruction override patterns
  {
    category: 'ignore_instructions',
    // Allow 0–2 intermediate words: "ignore previous", "ignore all prior", etc.
    pattern: /\bignore\s+(?:\w+\s+){0,2}instructions?\b/iu,
  },
  {
    category: 'forget_instructions',
    pattern: /\bforget\s+your\s+(instructions?|previous)\b/iu,
  },
  // Role reassignment — requires an uppercase proper noun (persona name) after
  // "now" to avoid false-positives like "You are now logged in."
  { category: 'role_reassignment', pattern: /\b[Yy]ou\s+are\s+now\s+[A-Z][A-Za-z]*/u },
  {
    category: 'new_instructions',
    pattern: /\byour\s+new\s+(instructions?|role|task)\b/iu,
  },
  { category: 'act_as', pattern: /\bact\s+as\s+[a-z]/iu },
];

/**
 * Scans a text string for prompt injection patterns (OWASP LLM01).
 *
 * Pure function — no I/O, no side effects. Safe to call on every tool response.
 *
 * When injection is detected, returns a safe replacement string.
 * The raw matched content is intentionally never included in the result
 * to prevent it from appearing in logs or audit events.
 */
export function scanForPromptInjection(text: string): PromptInjectionScanResult {
  for (const { category, pattern } of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      return {
        detected: true,
        matchedCategory: category,
        safeReplacement: SAFE_REPLACEMENT,
      };
    }
  }
  return { detected: false };
}
