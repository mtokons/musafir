import type { DeliveryStatus, Locale } from "../types";

export const deliveryStatuses: DeliveryStatus[] = ["awaiting_coordination", "confirmed", "out_for_delivery", "delivered", "cancelled"];

export function deliveryStatusLabel(status: DeliveryStatus, locale: Locale): string {
  const labels: Record<DeliveryStatus, Record<Locale, string>> = {
    awaiting_coordination: { bn: "সমন্বয়ের অপেক্ষায়", de: "Abstimmung ausstehend" },
    confirmed: { bn: "ডেলিভারি নিশ্চিত", de: "Lieferung bestätigt" },
    out_for_delivery: { bn: "ডেলিভারি পথে", de: "Unterwegs" },
    delivered: { bn: "ডেলিভারি সম্পন্ন", de: "Zugestellt" },
    cancelled: { bn: "ডেলিভারি বাতিল", de: "Lieferung storniert" },
  };
  return labels[status][locale];
}

const berlinFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function validateRequestedFor(input: unknown, now = new Date()): string | undefined {
  if (input === undefined || input === "") return undefined;
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) {
    throw new Error("Enter a valid requested date and time in Hamburg time.");
  }
  const [year, month, day, hour, minute] = input.split(/[-T:]/).map(Number);
  if (year < 2000 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    throw new Error("Enter a valid requested date and time in Hamburg time.");
  }
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  const matches = [60, 120].map(offset => wallTime - offset * 60_000).filter(timestamp => {
    const parts = Object.fromEntries(berlinFormatter.formatToParts(new Date(timestamp)).map(part => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}` === input;
  });
  if (matches.length !== 1) throw new Error("This Hamburg time is invalid or ambiguous. Please choose another time.");
  if (matches[0] <= now.getTime()) throw new Error("Please choose a future date and time.");
  return input;
}

export function formatRequestedFor(value: string): string {
  return `${value.replace("T", " · ")} (Europe/Berlin)`;
}
