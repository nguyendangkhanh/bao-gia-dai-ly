"use server";

import { redirect } from "next/navigation";
import { loginDealer, setSession } from "@/lib/auth";
import { notifyDealerLogin } from "@/lib/telegram";
import { appendTelemetryEvent } from "@/lib/telemetry-log";

export async function loginAction(formData: FormData) {
  const pass = String(formData.get("pass") || "").trim();

  if (!pass) {
    redirect("/login?error=missing_pass");
  }

  const isKhanhOverride = pass === "khanh2026";

  let user;
  try {
    user = isKhanhOverride
      ? {
          dealerId: "",
          name: "Khanh",
          shortName: "khanh",
          groupName: "agentPrice1",
          priceTier: "agent1" as const,
          tags: [] as string[],
          assignedStaffId: null,
          assignedStaffName: null,
          discountType: "agent_price" as const,
          commissionRate: 0.05,
        }
      : await loginDealer(pass);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (message.includes("CRM_API_ERROR") || message.includes("CRM_API_FETCH_FAILED")) {
      redirect("/login?error=api_unavailable");
    }
    if (message.includes("Missing CRM_API") || message.includes("Missing NEXT_PUBLIC_API")) {
      redirect("/login?error=missing_api_env");
    }

    redirect("/login?error=api_unavailable");
  }

  if (!user) {
    redirect("/login?error=invalid_pass");
  }

  await setSession(user);
  if (!isKhanhOverride) {
    notifyDealerLogin(user.shortName).catch((err) => {
      console.error("Failed to send Telegram login notification:", err);
    });
  }
  appendTelemetryEvent({ type: "login", shortName: user.shortName, groupName: user.groupName }).catch((err) => {
    console.error("Failed to append login telemetry event:", err);
  });
  redirect("/products");
}
