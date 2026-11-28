"use client";

import { useState } from "react";
import type { DealerApiKeyStatus } from "@/lib/dealer-api-keys";
import ApiKeyManager from "./ApiKeyManager";
import ApiDocs from "./ApiDocs";

export default function ApiKeyPageClient({
  initialStatus,
  baseUrl,
}: {
  initialStatus: DealerApiKeyStatus;
  baseUrl: string;
}) {
  const [apiKey, setApiKey] = useState<string | null>(null);

  return (
    <>
      <ApiKeyManager initialStatus={initialStatus} onKeyCreated={setApiKey} />
      <ApiDocs baseUrl={baseUrl} apiKey={apiKey} />
    </>
  );
}
