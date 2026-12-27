
import { authClient } from "../lib/auth";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

async function request<T>(
  path: string,
  options: RequestInit = {},
  requiresAuth = false,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (requiresAuth) {
    // Neon Managed Auth exposes the short-lived API JWT on the session.
    // getSession() also refreshes/reads the cross-origin cookie-backed session.
    const { data, error } = await authClient.getSession();
    const token = data?.session?.token;

    if (error || !token) {
      throw new Error("Your sign-in session could not be verified. Please sign in again.");
    }

    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `API error: ${response.status}`);
  }

  return result as T;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  isOpen: boolean;
  priceBand: string;
}

export interface Dish {
  id: string;
  restaurantId: string;
  name: string;
  vegType: "VEG" | "EGG" | "NONVEG";
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: string;
  prepMinutes: number;
  rating: number;
}

export interface CartItem {
  itemId: string;
  dishId: string;
  dishName: string;
  restaurantId: string;
  restaurantName: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface Cart {
  cartId: string;
  userId: string;
  status: string;
  items: CartItem[];
  itemCount: number;
  subtotal: string;
  total: string;
  currency: string;
}
export interface CheckoutOrderItem {
  id: string;
  dishId: string;
  dishName: string;
  quantity: number;
  unitPrice: string;
}
export interface CheckoutQuote {
  subtotal: string;
  deliveryFee: string;
  total: string;
  currency: string;
  restaurants: {
    restaurantId: string;
    restaurantName: string;
    distanceKm: number;
    subtotal: string;
    deliveryFee: string;
    items: {
      dishId: string;
      dishName: string;
      quantity: number;
      unitPrice: string;
    }[];
  }[];
}

export interface CheckoutFulfillment {
  id: string;
  restaurantId: string;
  restaurantName: string;
  status: string;
  distanceKm: number;
  deliveryFee: string;
  subtotal: string;
  items: CheckoutOrderItem[];
}

export interface CheckoutOrder {
  id: string;
  status: string;
  subtotal: string;
  deliveryFee: string;
  total: string;
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
  items: CheckoutOrderItem[];
  fulfillments: CheckoutFulfillment[];
  payment: {
    id: string;
    method: string;
    status: string;
    amount: string;
    currency: string;
  };
}

export function getRestaurants(city: string) {
  const params = new URLSearchParams({
    city,
    limit: "100",
  });

  return request<{
    success: boolean;
    data: Restaurant[];
  }>(`/api/restaurants?${params.toString()}`);
}

export function getMenu(restaurantId: string) {
  return request<{
    success: boolean;
    data: Dish[];
  }>(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu?limit=50`);
}

export function getCart() {
  return request<{
    success: boolean;
    data: Cart;
  }>("/api/cart", {}, true);
}

export function addToCart(dishId: string, quantity = 1) {
  return request<{
    success: boolean;
    data: Cart;
  }>(
    "/api/cart/items",
    {
      method: "POST",
      body: JSON.stringify({ dishId, quantity }),
    },
    true,
  );
}

export function updateCartItem(itemId: string, quantity: number) {
  return request<{
    success: boolean;
    data: Cart;
  }>(
    `/api/cart/items/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    },
    true,
  );
}

export function removeCartItem(itemId: string) {
  return request<{
    success: boolean;
    data: Cart;
  }>(
    `/api/cart/items/${encodeURIComponent(itemId)}`,
    {
      method: "DELETE",
    },
    true,
  );
}

export function clearCart() {
  return request<{
    success: boolean;
    data: Cart;
  }>("/api/cart", { method: "DELETE" }, true);
}

export function sendGenieMessage(
  message: string,
  history: { role: "user" | "assistant"; content: string }[] = []
) {
  return request<{
    success: boolean;
    reply: string;
    cartProposal?: {
      dishId: string;
      dishName: string;
      restaurantName: string;
      quantity: number;
      unitPrice: string;
    } | null;
  }>("/api/ai/chat", {
    method: "POST",
    body: JSON.stringify({ message, history }),
  }, true);
}
export function placeCodOrder(input: {
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
}) {
  return request<{
    success: boolean;
    message: string;
    data: CheckoutOrder;
  }>(
    "/api/orders/cod",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    true,
  );
}
export function getCheckoutQuote(input: {
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
}) {
  return request<{
    success: boolean;
    message: string;
    data: CheckoutQuote;
  }>(
    "/api/orders/quote",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    true,
  );
}
export interface OrderHistoryOrder {
  id: string;
  status: string;
  subtotal: string;
  deliveryFee: string;
  total: string;
  deliveryAddress: string;
  createdAt: string;
  items: CheckoutOrderItem[];
  fulfillments: CheckoutFulfillment[];
  payment: {
    id: string;
    method: string;
    status: string;
    amount: string;
    currency: string;
  } | null;
}

export interface OrderHistoryResponse {
  success: boolean;
  message: string;
  data: OrderHistoryOrder[];
  pagination: {
    page: number;
    limit: number;
    totalOrders: number;
    totalPages: number;
  };
}

export function getUserOrders(page = 1, limit = 10) {
  return request<OrderHistoryResponse>(
    `/api/orders?page=${page}&limit=${limit}`,
    {},
    true,
  );
}

export function getUserOrder(orderId: string) {
  return request<{
    success: boolean;
    message: string;
    data: OrderHistoryOrder;
  }>(
    `/api/orders/${encodeURIComponent(orderId)}`,
    {},
    true,
  );
}
export function advanceDemoOrder(orderId: string) {
  return request<{
    success: boolean;
    message: string;
    data: OrderHistoryOrder;
  }>(
    `/api/orders/${encodeURIComponent(orderId)}/demo/advance`,
    { method: "POST" },
    true,
  );
}


export interface RazorpayCreateResponse {
  orderId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string;
  name: string;
  description: string;
}

export function createRazorpayOrder(input: {
  deliveryAddress: string;
  deliveryLat: number;
  deliveryLng: number;
}) {
  return request<{ success: boolean; data: RazorpayCreateResponse }>(
    "/api/orders/razorpay/create",
    { method: "POST", body: JSON.stringify(input) },
    true,
  );
}

export function verifyRazorpayPayment(input: {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  return request<{ success: boolean; message: string; data: CheckoutOrder }>(
    "/api/orders/razorpay/verify",
    { method: "POST", body: JSON.stringify(input) },
    true,
  );
}
