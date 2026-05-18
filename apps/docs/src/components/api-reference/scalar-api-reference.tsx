'use client';

import { useMemo } from 'react';
import { ApiReferenceReact } from '@scalar/api-reference-react';
import { createScalarApiReferenceConfig } from '../../lib/api-reference/scalar-config';

export function ScalarApiReference() {
  const configuration = useMemo(
    () =>
      createScalarApiReferenceConfig({
        environment: process.env.NODE_ENV,
        enableLocalTryIt: process.env.NEXT_PUBLIC_DOCS_ENABLE_LOCAL_TRY_IT === 'true',
        apiServerUrl: process.env.NEXT_PUBLIC_PINE_CONNECT_API_BASE_URL,
      }),
    [],
  );

  return (
    <section className="scalar-reference" aria-label="Pine Connect API Reference">
      <div className="scalar-reference__notice" role="note">
        <strong>Read-only by default.</strong> Request execution and generated clients are disabled unless a
        local development session explicitly opts in to a local API server.
      </div>
      <ApiReferenceReact configuration={configuration} />
    </section>
  );
}
