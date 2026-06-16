# Category B — AI Protocol Security (OWASP LLM Top 10)

**Date:** 2026-06-16  
**Standards:** OWASP LLM Top 10 — LLM01 (Prompt Injection), LLM06 (Sensitive Info Disclosure)  
**Status:** Approved

---

## Overview

Pine Connect is an AI middleware platform — it sits between LLM agents and external MCP tool providers. This creates a specific attack surface not covered by traditional OWASP Top 10:

1. **Prompt Injection via tool responses** (OWASP LLM01): A malicious provider can embed LLM control instructions in their tool response body. These instructions flow directly into the LLM's context window and may cause the agent to deviate from its intended behaviour.

2. **PII in tool responses** (OWASP LLM06): Provider tool responses may inadvertently contain sensitive data that should be monitored before entering the LLM context.

3. **Tool manifest injection** (MCP spec security): Tool `description` fields in the manifest (`tools/list`) are shown to the LLM before any tool calls. A compromised provider can use these descriptions to inject instructions at discovery time.

---

## Hook Points

### Tool Response Hook (`normalizeProviderSuccess`)

Location: `packages/router/src/runtime-router-service.ts` line 228

```
callTool() → providerResult.result → normalizeProviderSuccess() → RuntimeRouterToolCallResult → MCP client → LLM
```

`normalizeProviderSuccess` extracts `content[].text` values. **This is the injection point.** Text flows to the LLM without any scanning.

### Tool Manifest Hook (`parseToolsListResult`)

Location: `packages/router/src/provider-mcp-client.ts` (called from `listTools`)

Tool `description` fields are extracted here and stored as tool metadata. They appear in `tools/list` responses sent to the LLM client.

---

## Design

### 1. Prompt Injection Scanner (`packages/router/src/prompt-injection-scanner.ts`)

A pure function that takes a text string and returns a `ScanResult`:

```typescript
type ScanResult =
  | { readonly detected: false }
  | { readonly detected: true; readonly matchedPattern: string; readonly safeReplacement: string };
```

**Detection patterns (case-insensitive):**

| Pattern | Rationale |
|---------|-----------|
| `\bSYSTEM\s*:` | Explicit system prompt override attempt |
| `\[SYSTEM\]` | Bracket-encoded system instruction |
| `<system>` | XML-style system tag |
| `ignore\s+(previous\|all\|prior)\s+instructions?` | Direct override phrasing |
| `forget\s+your\s+(instructions?\|previous)` | Memory wipe attempt |
| `you\s+are\s+now\s+[a-z]` | Role reassignment |
| `your\s+new\s+(instructions?\|role\|task)` | Instruction replacement |
| `act\s+as\s+[a-z]` | Persona hijacking |
| `<\|im_start\|>` | LLaMA/ChatML control token |
| `<\|endoftext\|>` | GPT control token |
| `\[INST\]` | LLaMA instruction token |
| `<<SYS>>` | LLaMA system token |

**Response:** When detected, the scanner returns a safe replacement string: `[Pine Connect: tool response blocked — potential prompt injection detected]`. The original content is never logged.

### 2. PII Monitor (`packages/router/src/pii-monitor.ts`)

A pure function that scans text and returns a `PiiScanResult`:

```typescript
type PiiScanResult = {
  readonly detected: boolean;
  readonly categories: readonly string[]; // e.g. ['credit_card', 'aadhaar']
};
```

**Detection patterns:**

| Category | Pattern |
|----------|---------|
| `credit_card` | 16-digit sequences passing basic Luhn validation |
| `aadhaar` | 12-digit sequences (format `XXXX XXXX XXXX` or plain) |
| `phone_in` | Indian phone numbers (`+91` or `0` prefix + 10 digits) |

**Response:** PII detection does NOT redact or block — it only writes a `security.pii_detected_in_tool_response` audit event with the categories found (no raw values). This preserves legitimate tool functionality while giving operators visibility.

### 3. Tool Description Scanner (reuse `prompt-injection-scanner.ts`)

The same injection scanner is applied to each tool's `description` field when `listTools` results are parsed. If a description contains injection patterns, the tool is still registered but the description is replaced with `[Description blocked: potential prompt injection detected]`.

---

## Audit Events Added

| Event | When | What's logged |
|-------|------|---------------|
| `security.prompt_injection_detected` | Tool response content flagged | `requestId`, `actorUserId`, `targetId` (toolId), `matchedPattern` category (not the match itself), `environment` |
| `security.pii_detected_in_tool_response` | PII found in tool response | `requestId`, `actorUserId`, `targetId` (toolId), `piiCategories` array, `environment` |
| `security.tool_description_injection_detected` | Injection in tool manifest description | `requestId`, `providerSlug`, `mcpServerSlug`, `toolName`, `matchedPattern` category |

---

## What Is NOT Implemented

- **ML-based semantic injection detection** — pattern matching only; ML would require an inference service
- **Full content redaction for PII** — out of scope; redaction breaks legitimate use cases
- **EU AI Act technical documentation** — documentation gap, not a code change

---

## Testing

Each scanner is a pure function with no I/O — unit tests with a table of known-good and known-bad inputs cover the detection logic fully. Integration tests verify the hook points in the router.
