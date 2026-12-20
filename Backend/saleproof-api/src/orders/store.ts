export const ORDER_KINDS = ["order", "inquiry"] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];
export const ORDER_STATUSES = ["new", "seen", "done"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderItem = { title: string; qty: number; price: number };

export type OrderRecord = {
  id: string;
  // Short number the shop owner and the customer can both read out, for example SP-A1B2C3.
  ref: string;
  shopId: string;
  // Copied when the order arrives, so the inbox still makes sense after a shop is renamed or removed.
  shopName: string;
  shopSub: string;
  kind: OrderKind;
  status: OrderStatus;
  name: string;
  phone: string;
  email: string;
  message: string;
  items: OrderItem[];
  total: number;
  // Private note written by the team. The customer never sees it.
  note: string;
  createdAt: Date | null;
  updatedAt: Date | null;
};

export type OrderFilter = { search?: string; kind?: OrderKind; status?: OrderStatus; shopId?: string };
export type OrderListQuery = OrderFilter & { page: number; limit: number; sort: string };
export type OrderStats = { total: number; new: number; seen: number; done: number; orders: number; inquiries: number };

export type NewOrder = {
  id: string;
  shopId: string;
  shopName: string;
  shopSub: string;
  kind: OrderKind;
  name: string;
  phone: string;
  email: string;
  message: string;
  items: OrderItem[];
  total: number;
};

export const refOf = (id: string): string => "SP-" + id.slice(-6).toUpperCase();

export type OrderStore = {
  listOrders(q: OrderListQuery): Promise<{ items: OrderRecord[]; total: number }>;
  // For the CSV file: newest first, at most `max` rows.
  exportOrders(f: OrderFilter, max: number): Promise<OrderRecord[]>;
  stats(shopId?: string): Promise<OrderStats>;
  findOrder(id: string): Promise<OrderRecord | null>;
  createOrder(input: NewOrder): Promise<OrderRecord>;
  updateOrder(id: string, patch: { status?: OrderStatus; note?: string }): Promise<OrderRecord | null>;
  deleteOrder(id: string): Promise<boolean>;
};
