"use client";

import { useState } from "react";
import type { DealerApiKeyStatus } from "@/lib/dealer-api-keys";
import ApiKeyManager from "./ApiKeyManager";
import ApiDocs from "./ApiDocs";

export default function ApiKeyPageClient({
  initialStatus,
  baseUrl,
  initialApiKey,
}: {
  initialStatus: DealerApiKeyStatus;
  baseUrl: string;
  initialApiKey?: string | null;
}) {
  const [apiKey, setApiKey] = useState<string | null>(initialApiKey || null);

  return (
    <>
      <ApiKeyManager initialStatus={initialStatus} onKeyCreated={setApiKey} />
      <ApiDocs baseUrl={baseUrl} apiKey={apiKey} />
    </>
  );
}
