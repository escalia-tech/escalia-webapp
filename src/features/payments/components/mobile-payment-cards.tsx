import { type MobileDataCard, MobileDataCards } from "@/components/ui/mobile-data-cards";

export type MobilePaymentCard = MobileDataCard;

/** Compatibility alias for payment tables backed by the shared mobile data-card pattern. */
export function MobilePaymentCards(props: { label: string; items: MobilePaymentCard[] }) {
  return <MobileDataCards {...props} />;
}
