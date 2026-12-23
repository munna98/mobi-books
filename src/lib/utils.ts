export { cn } from "cn"

/**
 * Formats an underscore-separated enum or status code for UI display
 * (e.g. "IN_STOCK" -> "IN STOCK").
 */
export function formatEnumLabel(value: string): string {
  return value.replace(/_/g, " ");
}
