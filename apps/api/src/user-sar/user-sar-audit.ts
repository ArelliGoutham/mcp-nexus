import type { AuditEventWriter } from '@pine-connect/audit';
import type { PineEnvironment } from '@pine-connect/config';

export interface UserSarAuditInput {
  readonly writer: AuditEventWriter;
  readonly requestId: string;
  readonly environment: PineEnvironment;
  readonly actorUserId: string;
}

export async function writeUserSarAuditEvent(input: UserSarAuditInput): Promise<void> {
  await input.writer.write({
    eventType: 'user.subject_access_request_fulfilled',
    actorUserId: input.actorUserId,
    targetType: 'user_account',
    targetId: input.actorUserId,
    requestId: input.requestId,
    environment: input.environment,
    decision: 'allow',
    reason: 'gdpr_article_15_request',
    metadata: {},
  });
}
