import { MarketplaceListingDetailView } from '../../../../components/marketplace-listing-detail-view.js';

export default async function MarketplaceListingDetailPage({
  params,
}: {
  readonly params: Promise<{ readonly providerSlug: string; readonly mcpServerSlug: string }>;
}) {
  const resolved = await params;
  return (
    <MarketplaceListingDetailView
      mcpServerSlug={resolved.mcpServerSlug}
      providerSlug={resolved.providerSlug}
    />
  );
}
