export type Locale = "bn" | "de";
export type Role = "buyer" | "seller" | "admin";
export type Tab = "menu" | "book" | "custom" | "wishlist" | "orders" | "seller" | "admin";
export type PaymentStatus = "Pending" | "Completed" | "Cancelled";
export type CookOrderStatus = "pending" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
export type DishAvailability = "available" | "coming_soon" | "out_of_stock";
export type DeliveryStatus = "awaiting_coordination" | "confirmed" | "out_for_delivery" | "delivered" | "cancelled";

export interface Localized {
  bn: string;
  de: string;
}

export interface Addon {
  id: string;
  name: Localized;
  price: number;
}

export interface DishVariant {
  id: string;
  name: Localized;
  price: number;
}

export interface Dish {
  id: string;
  code?: string;
  title: Localized;
  description: Localized;
  ingredients?: Localized;
  tradition?: Localized;
  history: Localized;
  taste: Localized;
  category: "curry" | "biryani" | "bread" | "snack" | "sweet";
  spice: 1 | 2 | 3;
  image: string;
  basePrice: number;
  fee: number;
  prep: Localized;
  sellerId: string;
  alias: string;
  addons: Addon[];
  available: boolean;
  availability?: DishAvailability;
  variants?: DishVariant[];
  illustrative?: boolean;
  /** Minimum order quantity, e.g. 2 for "min. 2 kg" specials. */
  minQuantity?: number;
  /** Unit label shown next to the price, e.g. "kg". */
  unit?: Localized;
}

export interface CartLine {
  dish: Dish;
  addons: Addon[];
  quantity: number;
  variant?: DishVariant;
}

export interface CommunityUser {
  uid: string;
  name: string;
  email: string;
  phone: string;
  district: string;
  role: Role;
  alias?: string;
  approved: boolean;
  sellerRequested?: boolean;
  sellerContacted?: boolean;
}

export interface CommunityOrder {
  id: string;
  code: string;
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  buyerAddress?: string;
  items: CartLine[];
  subtotal?: number;
  discountType?: "percent" | "fixed";
  discountValue?: number;
  discountAmount?: number;
  total: number;
  feeTotal: number;
  fulfilment: "pickup" | "delivery";
  requestedFor?: string;
  deliveryStatus?: DeliveryStatus;
  source?: "web" | "phone";
  note: string;
  status: string;
  sellerStatuses?: Record<string, CookOrderStatus>;
  payment: PaymentStatus;
  date: string;
}

export interface Wish {
  id: string;
  dish: string;
  description: string;
  date: string;
  status: "open" | "accepted";
  alias?: string;
}

export interface LedgerRecord {
  id: string;
  kind: "sale" | "fee" | "expense";
  detail: string;
  amount: number;
  payment: PaymentStatus;
  cook: string;
}
