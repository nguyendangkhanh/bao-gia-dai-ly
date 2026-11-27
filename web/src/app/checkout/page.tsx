import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import CheckoutClient from "./CheckoutClient";

export default async function CheckoutPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <CheckoutClient
      discountType={session.discountType}
      commissionRate={session.commissionRate}
    />
  );
}
