export const SHOP_STATE_CODE = process.env.SHOP_STATE_CODE || "27";

/**
 * Configurable GST rate in basis points for Used Phone Margin Scheme (1800 = 18.00%).
 * Note: Exact invoice wording for Margin Scheme must be confirmed by the shop's CA.
 */
export const USED_PHONE_MARGIN_GST_RATE_BPS = Number(
  process.env.USED_PHONE_MARGIN_GST_RATE_BPS || "1800"
);

export interface GstSplit {
  cgstPaise: bigint;
  sgstPaise: bigint;
  igstPaise: bigint;
  totalGstPaise: bigint;
}

export function splitNormalGst(
  taxablePaise: bigint,
  gstRateBps: number,
  isInterState: boolean
): GstSplit {
  if (taxablePaise <= 0n || gstRateBps <= 0) {
    return { cgstPaise: 0n, sgstPaise: 0n, igstPaise: 0n, totalGstPaise: 0n };
  }
  const totalGstPaise = (taxablePaise * BigInt(gstRateBps) + 5000n) / 10000n;
  if (isInterState) {
    return {
      cgstPaise: 0n,
      sgstPaise: 0n,
      igstPaise: totalGstPaise,
      totalGstPaise,
    };
  }
  const cgstPaise = totalGstPaise / 2n;
  const sgstPaise = totalGstPaise - cgstPaise;
  return {
    cgstPaise,
    sgstPaise,
    igstPaise: 0n,
    totalGstPaise,
  };
}

export function splitInclusiveNormalGst(
  inclusivePaise: bigint,
  gstRateBps: number,
  isInterState: boolean
): GstSplit & { taxablePaise: bigint } {
  if (inclusivePaise <= 0n || gstRateBps <= 0) {
    return {
      taxablePaise: inclusivePaise,
      cgstPaise: 0n,
      sgstPaise: 0n,
      igstPaise: 0n,
      totalGstPaise: 0n,
    };
  }
  const denom = 10000n + BigInt(gstRateBps);
  const taxablePaise = (inclusivePaise * 10000n + denom / 2n) / denom;
  const totalGstPaise = inclusivePaise - taxablePaise;
  if (isInterState) {
    return {
      taxablePaise,
      cgstPaise: 0n,
      sgstPaise: 0n,
      igstPaise: totalGstPaise,
      totalGstPaise,
    };
  }
  const cgstPaise = totalGstPaise / 2n;
  const sgstPaise = totalGstPaise - cgstPaise;
  return {
    taxablePaise,
    cgstPaise,
    sgstPaise,
    igstPaise: 0n,
    totalGstPaise,
  };
}

/**
 * Used Phone Margin Scheme (GST on margin = selling price - purchase cost).
 * If margin <= 0, GST = 0.
 * NOTE: The exact Margin Scheme invoice wording must be confirmed by the shop's CA.
 */
export function computeMarginSchemeGst(
  sellingPricePaise: bigint,
  purchaseCostPaise: bigint,
  gstRateBps: number = USED_PHONE_MARGIN_GST_RATE_BPS,
  isInterState = false
): GstSplit & { marginPaise: bigint; netRevenuePaise: bigint } {
  const marginPaise = sellingPricePaise - purchaseCostPaise;
  if (marginPaise <= 0n || gstRateBps <= 0) {
    return {
      marginPaise,
      netRevenuePaise: sellingPricePaise,
      cgstPaise: 0n,
      sgstPaise: 0n,
      igstPaise: 0n,
      totalGstPaise: 0n,
    };
  }
  const denom = 10000n + BigInt(gstRateBps);
  const totalGstPaise = (marginPaise * BigInt(gstRateBps) + denom / 2n) / denom;
  const netRevenuePaise = sellingPricePaise - totalGstPaise;
  if (isInterState) {
    return {
      marginPaise,
      netRevenuePaise,
      cgstPaise: 0n,
      sgstPaise: 0n,
      igstPaise: totalGstPaise,
      totalGstPaise,
    };
  }
  const cgstPaise = totalGstPaise / 2n;
  const sgstPaise = totalGstPaise - cgstPaise;
  return {
    marginPaise,
    netRevenuePaise,
    cgstPaise,
    sgstPaise,
    igstPaise: 0n,
    totalGstPaise,
  };
}
