import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import OrdersListClient from "./OrdersListClient";

export default async function OrdersPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return <OrdersListClient dealerName={session.shortName} />;
}
