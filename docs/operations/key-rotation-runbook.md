# Key Rotation Runbook

This document covers rotation procedures for Pine Connect cryptographic secrets.

## Secrets Requiring Rotation

| Secret | Env Var | Rotation Frequency | Impact of Compromise |
|--------|---------|-------------------|---------------------|
| Session signing secret | `SESSION_SECRET` | Every 90 days or on suspected leak | All active sessions invalidated |
| Token encryption key (local) | `TOKEN_ENCRYPTION_LOCAL_SECRET` | Every 90 days or on suspected leak | All stored vault tokens must be re-encrypted |
| KMS key (production) | `TOKEN_ENCRYPTION_KMS_KEY_ID` | Managed by AWS/GCP KMS auto-rotation | KMS handles transparently |
| Key version tag | `TOKEN_ENCRYPTION_KEY_VERSION` | On every key rotation | Must match the active encryption key |

---

## 1. Rotating SESSION_SECRET

Session tokens are signed with HS256. Rotating this key invalidates all active sessions — users will be logged out and must re-authenticate.

**Steps:**
1. Generate a new secret (minimum 32 characters):
   ```bash
   openssl rand -base64 48
   ```
2. Update `SESSION_SECRET` in your secret manager / deployment env
3. Deploy the updated config
4. All existing sessions will be invalidated on the next request — users re-authenticate automatically via Keycloak

**Zero-downtime option:** Not supported for session signing. Session invalidation is instantaneous on deploy.

---

## 2. Rotating TOKEN_ENCRYPTION_LOCAL_SECRET (local/dev only)

Used by `LocalTokenCipher` to encrypt vault tokens at rest. Rotating requires re-encrypting all stored tokens.

> **Production note:** Production uses KMS (`TOKEN_ENCRYPTION_KMS_KEY_ID`). See section 3.

**Steps:**
1. Generate a new secret:
   ```bash
   openssl rand -base64 48
   ```
2. Update `TOKEN_ENCRYPTION_LOCAL_SECRET` in your env
3. Increment `TOKEN_ENCRYPTION_KEY_VERSION` (e.g., `local-v1` → `local-v2`)
4. Deploy — new tokens will be encrypted with the new key
5. Existing tokens encrypted with the old key will fail to decrypt on next use → user connection marked `reconnect_required` → user prompted to re-connect the provider

**To re-encrypt existing tokens without user disruption:**
This requires a migration script that reads each vault token, decrypts with the old key, and re-encrypts with the new key. This is a data migration — contact the platform team before proceeding.

---

## 3. KMS Key Rotation (Production)

AWS KMS and GCP Cloud KMS support automatic key rotation. Existing ciphertext remains decryptable with old key material. New encryptions use the new key material automatically.

**Enable automatic rotation (AWS KMS):**
```bash
aws kms enable-key-rotation --key-id <key-id>
```

**What to update in config after manual rotation:**
- `TOKEN_ENCRYPTION_KEY_VERSION` — update to the new key version or alias
- `TOKEN_ENCRYPTION_KMS_KEY_ID` — update only if the key alias or ARN changes

---

## 4. Emergency Rotation (Suspected Compromise)

If a secret is suspected to be compromised:

1. **Rotate immediately** using the steps above
2. **Revoke all user connections** — use the admin kill-switch panel if necessary
3. **Check audit logs** for suspicious activity in the 48h before the suspected compromise:
   ```sql
   SELECT * FROM audit_events
   WHERE created_at >= now() - interval '48 hours'
   AND decision = 'allow'
   AND event_type LIKE 'mcp.%'
   ORDER BY created_at DESC;
   ```
4. **Notify affected users** if vault tokens may have been exposed

---

## 5. Verification After Rotation

After any rotation, verify the system is healthy:

```bash
# Health check
curl http://localhost:4000/health

# Confirm new session can be created (login via UI, then)
curl -s http://localhost:4000/user/data \
  -H "Cookie: pine-connect-session=<new-session>" | jq '.profile.email'
```
