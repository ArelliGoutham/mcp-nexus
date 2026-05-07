import { ConnectorActionView } from '../../../../../components/connector-action-view.js';

export default async function ConnectorConnectPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly providerSlug: string; readonly mcpServerSlug: string }>;
  readonly searchParams: Promise<{ readonly session?: string | string[] }>;
}) {
  const [resolvedParams, resolvedSearch] = await Promise.all([params, searchParams]);
  const session = Array.isArray(resolvedSearch.session)
    ? resolvedSearch.session[0]
    : resolvedSearch.session;

  return (
    <ConnectorActionView
      action="connect_connector"
      mcpServerSlug={resolvedParams.mcpServerSlug}
      providerSlug={resolvedParams.providerSlug}
      sessionToken={session}
    />
  );
}
