import { PaymentsRoute } from "@/features/payments/components/payments-route";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <PaymentsRoute rawQuery={await searchParams} />;
}
