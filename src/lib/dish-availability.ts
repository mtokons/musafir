import type { Dish, DishAvailability, Locale } from "../types";

export const dishAvailabilityOptions: DishAvailability[] = ["available", "coming_soon", "out_of_stock"];

export function dishAvailability(dish: Pick<Dish, "available" | "availability">): DishAvailability {
  return dish.availability ?? (dish.available ? "available" : "out_of_stock");
}

export function availabilityLabel(status: DishAvailability, locale: Locale): string {
  const labels: Record<DishAvailability, Record<Locale, string>> = {
    available: { bn: "অর্ডার নেওয়া হচ্ছে", de: "Verfügbar" },
    coming_soon: { bn: "শিগগিরই আসছে", de: "Demnächst verfügbar" },
    out_of_stock: { bn: "এখন পাওয়া যাচ্ছে না", de: "Zurzeit nicht verfügbar" },
  };
  return labels[status][locale];
}
