# GDPR Article 15 Subject Access Request (SAR) Endpoint

**Date:** 2026-06-16  
**Standard:** GDPR Article 15 — Right of Access by the Data Subject  
**Status:** Approved

---

## Overview

Pine Connect must provide authenticated users with a machine-readable export of all personal data held about them, as required by GDPR Article 15. This spec defines the `GET /user/data` endpoint that fulfils that obligation synchronously.

---

## Legal Requirements (GDPR Article 15)

The response must include:

1. The **purposes** of processing
2. The **categories** of personal data held
3. **Recipients** of the data (or categories thereof)
4. **Retention period** or criteria used to determine it
5. A **copy of the personal data** undergoing processing
6. The **source** of the data (if not collected directly from the user)
7. A **rights notice** — inform the user of the right to rectification, erasure, restriction, portability, and to lodge a complaint

Response must be in a "commonly used electronic format". JSON is compliant.  
Fulfilment deadline: **30 days** from request (extendable to 90 days for complex requests with notice).

---

## API Shape

```
GET /user/data
Cookie: pine-connect-session=<session-token>
```

- Authenticated via existing session cookie (`requireEndUser` pattern)
- Synchronous — response assembled and returned in-request
- No pagination, no async job queue (data volume per user is bounded)
- Returns `Content-Type: application/json`

---

## Components

### New Files

| File | Purpose |
|------|---------|
| `apps/api/src/routes/user-sar-route.ts` | Fastify route handler for `GET /user/data` |
| `apps/api/src/user-sar/user-sar-service.ts` | Aggregates user data from repositories |
| `apps/api/src/user-sar/user-sar-assembler.ts` | Shapes raw DB data into GDPR-compliant response |

### Existing Infrastructure Reused (no modification)

| Component | Usage |
|-----------|-------|
| `requireEndUser()` | Resolves authenticated user from session cookie |
| `KyselyAuditEventReader` | Queries `audit_events` by `actor_user_id` |
| `KyselyConnectionRepository` | Queries `user_connections` by `user_id` |
| `KyselyUserRepository` | Queries `pine_users` by `id` |
| `KyselyToolPermissionRepository` | Queries `user_tool_permissions` by `user_id` |
| Audit writer | Records the SAR access event |

---

## Data Flow

```
GET /user/data
  → requireEndUser()                          → resolves userId from session
  → UserSarService.assemble(userId)
      ├── userRepo.findById(userId)           → profile
      ├── connectionRepo.findByUserId(userId) → connectedProviders
      ├── auditReader.findByActorUserId(       → activityLog
            userId, { days: 90, limit: 1000 })
      └── toolPermRepo.findByUserId(userId)   → toolPermissions
  → UserSarAssembler.toGdprResponse(data)    → wraps with GDPR envelope
  → writeAuditEvent('user.subject_access_request_fulfilled', actorUserId)
  → reply.send(sarResponse)
```

---

## Response Schema

```json
{
  "gdpr": {
    "article": "15",
    "generatedAt": "<ISO-8601 timestamp>",
    "dataController": "Pine Connect",
    "purposeOfProcessing": [
      "Providing authenticated access to registered MCP tool providers",
      "Maintaining security audit logs for compliance and incident response",
      "Managing OAuth connections between users and third-party providers"
    ],
    "categoriesOfData": [
      "Account identity (email, display name)",
      "Provider connection metadata (which services connected, when, with what scopes)",
      "Activity log (tool calls, permission decisions, authentication events)",
      "Tool permission preferences"
    ],
    "recipients": "No personal data is shared with third parties. Provider connections are made at the user's explicit request.",
    "retentionPolicy": {
      "accountData": "Retained for the lifetime of the account",
      "activityLog": "90 days rolling window",
      "connectionMetadata": "Retained until connection is revoked, then 30 days"
    },
    "yourRights": {
      "rectification": "Contact support to update your account profile",
      "erasure": "Delete your account to remove all personal data",
      "restriction": "Disconnect individual providers to stop processing for those services",
      "portability": "This response is your portable data export in JSON format",
      "complaint": "You may lodge a complaint with your national data protection authority"
    }
  },
  "profile": {
    "id": "<uuid>",
    "email": "<string>",
    "displayName": "<string>",
    "roles": ["user"],
    "createdAt": "<ISO-8601>"
  },
  "connectedProviders": [
    {
      "providerSlug": "<string>",
      "mcpServerSlug": "<string | null>",
      "environment": "<local|dev|uat|prod>",
      "status": "<active|token_expired|revoked_by_user|...>",
      "scopesGranted": ["<string>"],
      "externalAccountRef": "<string | null>",
      "connectedAt": "<ISO-8601>",
      "revokedAt": "<ISO-8601 | null>"
    }
  ],
  "toolPermissions": [
    {
      "toolSlug": "<string>",
      "providerSlug": "<string>",
      "decision": "<allow|deny>",
      "grantedAt": "<ISO-8601>"
    }
  ],
  "activityLog": {
    "periodCoveredDays": 90,
    "totalEvents": "<number>",
    "events": [
      {
        "eventType": "<string>",
        "targetType": "<string>",
        "decision": "<allow|deny|error>",
        "reason": "<string>",
        "environment": "<string>",
        "occurredAt": "<ISO-8601>"
      }
    ]
  }
}
```

### Explicit Data Exclusions

| Field | Reason Excluded |
|-------|----------------|
| `vault_tokens` | Encrypted credential material — never personal data for export |
| `audit_events.metadata` | May contain third-party tool arguments/responses; excluded to prevent inadvertent data leakage |
| `audit_events.request_id` | Internal correlation ID — not personal data |
| `user_connections.vault_token_id` | Internal FK to vault — not personal data |

---

## Activity Log Bounds

- **Window:** 90 days rolling (from request time)
- **Cap:** 1,000 events maximum per request
- **Rationale:** GDPR requires disclosure of data currently held and processed, not unbounded historical archives. The retention policy section of the response explicitly discloses the 90-day window, satisfying Article 15(1)(d).

---

## Error Handling

| Condition | HTTP | Response Body |
|-----------|------|---------------|
| Not authenticated (no/invalid session) | 401 | Standard session error body |
| User ID not found in DB | 404 | `{ "error": "user_not_found" }` |
| Internal DB or assembly error | 500 | Generic error body; full error in server logs only |

---

## Audit Trail

Every SAR request is itself audited:

```typescript
{
  eventType: 'user.subject_access_request_fulfilled',
  actorUserId: currentUser.id,
  targetType: 'user_account',
  targetId: currentUser.id,
  decision: 'allow',
  reason: 'gdpr_article_15_request',
  environment: config.environment,
}
```

This creates a traceable record that the user exercised their Article 15 right, which is required for demonstrating GDPR compliance to regulators.

---

## Route Registration

```typescript
// apps/api/src/app.ts
registerUserSarRoute(app, config, services);
// Exposes: GET /user/data
```

---

## Testing

- Unit tests for `UserSarService` — verify each repository is called with the correct `userId`, verify activity log bounds are applied
- Unit tests for `UserSarAssembler` — verify GDPR envelope is present, verify token/metadata fields are absent from output
- Integration test for `GET /user/data` — authenticated request returns 200 with all required GDPR Article 15 sections; unauthenticated returns 401
