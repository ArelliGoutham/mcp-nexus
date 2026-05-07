import { ConnectorDetailView } from '../../../../components/connector-detail-view.js';

export default async function ConnectorDetailPage({
  params,
}: {
  readonly params: Promise<{ readonly providerSlug: string; readonly mcpServerSlug: string }>;
}) {
  const resolved = await params;
  return (
    <ConnectorDetailView
      mcpServerSlug={resolved.mcpServerSlug}
      providerSlug={resolved.providerSlug}
    />
  );
}
