import { HighRiskConfirmationView } from '../../../components/high-risk-confirmation-view.js';

export default async function HighRiskConfirmationPage({
  params,
}: {
  readonly params: Promise<{ readonly sessionId: string }>;
}) {
  const resolved = await params;
  return <HighRiskConfirmationView sessionId={resolved.sessionId} />;
}
