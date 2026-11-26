import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";

const WEBHOOK_SECRET = process.env.DEALER_WEBHOOK_SECRET || "";

export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-secret-key") || req.headers.get("x-webhook-secret") || "";
  if (!WEBHOOK_SECRET || secret !== WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const payload = await req.json();
    const { event, topic, data } = payload;
    const eventName = event || topic;

    console.log(`[webhook] Received: ${eventName}, data: ${JSON.stringify(data).slice(0, 200)}`);

    if (eventName === "dealer.product_filter.updated") {
      revalidateTag("product-filters", "max");
      console.log("[webhook] Revalidated product-filters cache");
    }

    if (eventName?.includes("order")) {
      revalidateTag("products", "max");
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    console.error("[webhook] Error:", err.message);
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
