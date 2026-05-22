const unsafePhase10EvidencePattern =
  /(?:\bbearer\s+[A-Za-z0-9._~+/=-]{12,}|\bauthorization\s*:\s*(?:bearer|basic)\b|\bcookie\s*:|\bset-cookie\s*:|\b(?:client_secret|clientSecret|access_token|accessToken|refresh_token|refreshToken|api_key|apiKey|password|provider_token|providerToken|token|secret|KEYCLOAK_SESSION)\b["']?\s*[:=]|\b(?:session|state|code)\b\s*=|postgres(?:ql)?:\/\/|redis:\/\/|rediss:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|https?:\/\/[^/\s"'<>|`:@]+:[^@\s"'<>|`/]+@[^\s"'<>|`]+|https?:\/\/[^\s"'<>|`]*\?(?:[^"'<>|`]*)(?:code|state|token|session|api_key|apiKey|provider_token|providerToken|password)=|\braw\s+(?:provider\s+payload|provider\s+response|prompts?|tool\s+arguments?)\b)/iu;

export function assertNoSensitivePhase10Evidence(value, label) {
  if (unsafePhase10EvidencePattern.test(value)) {
    throw new Error(`Generated content contains sensitive Phase 10 ${label} evidence.`);
  }
}
