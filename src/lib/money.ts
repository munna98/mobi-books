/**
 * Integer paise helpers. Never use floating-point arithmetic for money.
 */

export function rupeesToPaise(input: string | number | bigint): bigint {
  if (typeof input === "bigint") return input;
  const raw = String(input).trim().replace(/,/g, "");
  if (!raw || raw === "-" || raw === ".") {
    throw new Error(`Invalid rupee amount: "${input}"`);
  }
  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  if (!/^\d+(\.\d{1,2})?$/.test(unsigned)) {
    throw new Error(`Invalid rupee amount (max 2 decimal places): "${input}"`);
  }
  const [wholePart, fracPart = ""] = unsigned.split(".");
  const paddedFrac = fracPart.padEnd(2, "0");
  const paise = BigInt(wholePart) * 100n + BigInt(paddedFrac);
  return negative ? -paise : paise;
}

export function paiseToBigInt(value: bigint | number | string): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isInteger(value)) {
      throw new Error(`Expected integer paise, got float: ${value}`);
    }
    return BigInt(value);
  }
  return BigInt(value);
}

export function formatPaise(paiseInput: bigint | number | string): string {
  const paise = paiseToBigInt(paiseInput);
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = abs / 100n;
  const rem = abs % 100n;
  const formattedRupees = Number(rupees).toLocaleString("en-IN");
  const frac = rem.toString().padStart(2, "0");
  return `${negative ? "-" : ""}₹${formattedRupees}.${frac}`;
}

export function formatPaisePlain(paiseInput: bigint | number | string): string {
  const paise = paiseToBigInt(paiseInput);
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = abs / 100n;
  const rem = abs % 100n;
  return `${negative ? "-" : ""}${rupees.toString()}.${rem.toString().padStart(2, "0")}`;
}

/**
 * Indian Financial Year (April 1 to March 31).
 * E.g. 2026-04-15 -> "2026-27", 2027-02-10 -> "2026-27".
 */
export function getFinancialYear(date: Date): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1; // 1-12
  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = ((startYear + 1) % 100).toString().padStart(2, "0");
  return `${startYear}-${endYearShort}`;
}

export function getShortFY(financialYear: string): string {
  // "2026-27" -> "26-27"
  const parts = financialYear.split("-");
  if (parts.length !== 2) return financialYear;
  return `${parts[0].slice(-2)}-${parts[1]}`;
}
