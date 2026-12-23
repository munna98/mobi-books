export type PaymentMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash (Cash in Hand)",
  UPI: "UPI (Bank Account)",
  CARD: "Card / POS (Bank Account)",
  BANK_TRANSFER: "Bank Transfer / NEFT / IMPS",
};

export function resolvePaymentAccountId<
  T extends { id: string; code?: string; subGroup: string }
>(accounts: T[], method: PaymentMethod): string {
  if (method === "CASH") {
    return (
      accounts.find((a) => a.subGroup === "CASH")?.id ??
      accounts[0]?.id ??
      ""
    );
  }
  return (
    accounts.find((a) => a.subGroup === "BANK")?.id ??
    accounts[0]?.id ??
    ""
  );
}
