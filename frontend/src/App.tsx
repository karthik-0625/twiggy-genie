
import { useEffect, useMemo, useState } from "react";
import AuthPanel from "./components/AuthPanel";
import { authClient } from "./lib/auth";
import {
  addToCart as apiAddToCart,
  getCart,
  getMenu,
  getRestaurants,
  removeCartItem,
  updateCartItem,
  sendGenieMessage,
  getCheckoutQuote,
  placeCodOrder,
  createRazorpayOrder,
  verifyRazorpayPayment,
  getUserOrders,
  getUserOrder,
  advanceDemoOrder,
  type OrderHistoryOrder,
  type CheckoutQuote,
  type CheckoutOrder,
  type Cart,
  type CartItem,
  type Dish,
  type Restaurant,
} from "./services/api";
import "./App.css";

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      order_id: string;
      config?: {
        display?: {
          hide?: Array<{ method: string }>;
          preferences?: { show_default_blocks?: boolean };
        };
      };
      handler: (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void | Promise<void>;
      modal?: { ondismiss?: () => void };
      theme?: { color?: string };
    }) => {
      open: () => void;
      on: (event: "payment.failed", callback: (response: { error: { description?: string } }) => void) => void;
    };
  }
}


const cities = [
  "Hyderabad",
  "Bengaluru",
  "Chennai",
  "Mumbai",
  "Delhi",
  "Pune",
] as const;

type City = (typeof cities)[number];

const categories = [
  "All",
  "Biryani",
  "South Indian",
  "North Indian",
  "Seafood",
  "Chinese",
  "Fast Food",
  "Desserts",
];

// Curated, distinct food photographs. Each restaurant in a city receives
// one stable photo based on its position in that city's complete API result.
const restaurantPhotos = [
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1559847844-5315695dadae?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1565299507177-b0ac66763828?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1515003197210-e0cd7184f8b6?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1505576399273-565b52d4ac71?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1547592180-5d4f6b3f2f5f?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1506084868230-bb9d95c24759?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1482049016688-2d3e1b311543?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1529042410759-befb1204b468?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1534939561126-855b8675edd7?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1547592180-8f3d5b2f6f3c?auto=format&fit=crop&w=1000&q=85",
  "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=85&crop=entropy",
  "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1000&q=85&sat=-20",
];

function restaurantImage(index: number) {
  return restaurantPhotos[index] ?? null;
}

function formatINR(value: string | number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function priceBand(value: string | number) {
  const band = Number(value);

  if (band <= 1) return "Budget friendly";
  if (band === 2) return "Moderate pricing";

  return "Premium pricing";
}

type CartProposal = {
  dishId: string;
  dishName: string;
  restaurantName: string;
  quantity: number;
  unitPrice: string;
};

type ChatMessage = {
  role: "assistant" | "user";
  text: string;
  cartProposal?: CartProposal;
  confirmed?: boolean;
};

function App() {
  const [authOpen, setAuthOpen] = useState(false);

  const {
    data: authSession,
    isPending: authPending,
  } = authClient.useSession();

  const isAuthenticated = Boolean(authSession?.user);

  // Restaurant and city state
  const [city, setCity] = useState<City>(() => {
    const savedCity = window.localStorage.getItem("twiggy-selected-city");
    return cities.includes(savedCity as City)
      ? (savedCity as City)
      : "Hyderabad";
  });
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  // Cart state
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  // Restaurant menu state
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<Restaurant | null>(null);

  const [menu, setMenu] = useState<Dish[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);

  // General loading and errors
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyItem, setBusyItem] = useState("");

  // Genie chat state
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hey! I'm Genie ✨ Tell me what you're craving. I can help you discover something delicious!",
    },
  ]);

  // Checkout state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);

  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");

  const [checkoutQuote, setCheckoutQuote] =
    useState<CheckoutQuote | null>(null);

  const [quoteLoading, setQuoteLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "RAZORPAY">("COD");

  const [placedOrder, setPlacedOrder] =
    useState<CheckoutOrder | null>(null);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [orders, setOrders] = useState<OrderHistoryOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersTotalPages, setOrdersTotalPages] = useState(1);
  const [trackingOrder, setTrackingOrder] = useState<OrderHistoryOrder | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState("");


  // Refresh tracking while the order is active; stop for delivered/cancelled orders.
  useEffect(() => {
    if (!trackingOrder || !isAuthenticated) return;

    let cancelled = false;
    const isTerminal = (order: OrderHistoryOrder) =>
      ["DELIVERED", "CANCELLED"].includes(order.status) ||
      (order.fulfillments.length > 0 &&
        order.fulfillments.every((fulfillment) =>
          ["DELIVERED", "CANCELLED"].includes(fulfillment.status),
        ));

    let timer: number | undefined;

    const refreshTracking = async () => {
      try {
        const response = await getUserOrder(trackingOrder.id);
        if (!cancelled) {
          setTrackingOrder(response.data);
          setTrackingError("");
          if (isTerminal(response.data) && timer !== undefined) {
            window.clearInterval(timer);
            timer = undefined;
          }
        }
      } catch (error) {
        if (!cancelled) {
          setTrackingError(
            error instanceof Error ? error.message : "Unable to refresh tracking.",
          );
        }
      } finally {
        if (!cancelled) setTrackingLoading(false);
      }
    };

    setTrackingLoading(true);
    void refreshTracking();

    if (!isTerminal(trackingOrder)) {
      timer = window.setInterval(() => void refreshTracking(), 10000);
    }

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [trackingOrder?.id, isAuthenticated]);

  // Persist the selected city so it remains selected after refresh.
  useEffect(() => {
    window.localStorage.setItem("twiggy-selected-city", city);
  }, [city]);

  // Load restaurants for the selected city.
  // Changing cities automatically triggers a fresh API request.
  useEffect(() => {
    let cancelled = false;

    async function loadRestaurants() {
      try {
        setLoading(true);
        setError("");
        setRestaurants([]);

        const response = await getRestaurants(city);

        if (!cancelled) {
          setRestaurants(response.data);
        }
      } catch (err) {
        if (!cancelled) {
          setRestaurants([]);
          setError(
            err instanceof Error
              ? err.message
              : `Unable to load restaurants in ${city}.`,
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadRestaurants();

    return () => {
      cancelled = true;
    };
  }, [city]);

  function handleCityChange(nextCity: City) {
    if (nextCity === city) return;

    setCity(nextCity);
    setCityPickerOpen(false);
    setSearch("");
    setCategory("All");
    setSelectedRestaurant(null);
    setMenu([]);
    setActionError("");
  }

  // Load the cart only for an authenticated user.
  // Clear the cart immediately when the user signs out.
  useEffect(() => {
    let cancelled = false;

    if (authPending) {
      return;
    }

    if (!isAuthenticated) {
      setCart(null);
      setCartOpen(false);
      setBusyItem("");
      setActionError("");
      setCheckoutOpen(false);
      setCheckoutQuote(null);
      return;
    }

    async function loadUserCart() {
      try {
        const response = await getCart();

        if (!cancelled) {
          setCart(response.data);
          setActionError("");
        }
      } catch (err) {
        if (!cancelled) {
          setCart(null);
          setActionError(
            err instanceof Error
              ? err.message
              : "Unable to load your cart.",
          );
        }
      }
    }

    void loadUserCart();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, authPending, authSession?.user?.id]);

  const filteredRestaurants = useMemo(() => {
    const query = search.toLowerCase().trim();

    return restaurants.filter((restaurant) => {
      const matchesCategory =
        category === "All" ||
        restaurant.cuisine
          .toLowerCase()
          .includes(category.toLowerCase());

      const matchesSearch =
        !query ||
        restaurant.name.toLowerCase().includes(query) ||
        restaurant.cuisine.toLowerCase().includes(query) ||
        restaurant.description.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [restaurants, search, category]);

  const cartItems: CartItem[] = cart?.items ?? [];
  const cartCount = cart?.itemCount ?? 0;
  const cartTotal = Number(cart?.subtotal ?? 0);

  async function refreshCart() {
    if (!isAuthenticated) {
      throw new Error("Please sign in to access your cart.");
    }

    const response = await getCart();

    setCart(response.data);
    setCheckoutQuote(null);
  }
  async function loadOrders(page = 1) {
    setOrdersLoading(true);
    setOrdersError("");

    try {
      const response = await getUserOrders(page, 10);

      setOrders(response.data);
      setOrdersPage(response.pagination.page);
      setOrdersTotalPages(response.pagination.totalPages);
    } catch (error) {
      setOrdersError(
        error instanceof Error ? error.message : "Unable to load your orders.",
      );
    } finally {
      setOrdersLoading(false);
    }
  }


  async function advanceDemoTracking() {
    if (!trackingOrder || trackingLoading) return;
    setTrackingLoading(true);
    setTrackingError("");
    try {
      const response = await advanceDemoOrder(trackingOrder.id);
      setTrackingOrder(response.data);
      setOrders((current) =>
        current.map((order) => order.id === response.data.id ? response.data : order),
      );
    } catch (error) {
      setTrackingError(error instanceof Error ? error.message : "Unable to advance demo order.");
    } finally {
      setTrackingLoading(false);
    }
  }

  function openOrderTracking(order: OrderHistoryOrder) {
    setTrackingError("");
    setTrackingOrder(order);
  }

  async function openMyOrders() {
    if (!isAuthenticated) {
      setAuthOpen(true);
      return;
    }

    setOrdersOpen(true);
    await loadOrders(1);
  }

  async function openMenu(restaurant: Restaurant) {
    setSelectedRestaurant(restaurant);
    setMenu([]);
    setMenuLoading(true);
    setActionError("");

    try {
      const response = await getMenu(restaurant.id);
      setMenu(response.data);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to load this menu.",
      );
    } finally {
      setMenuLoading(false);
    }
  }

  async function addDishToCart(dish: Dish) {
    if (authPending) return;

    if (!isAuthenticated) {
      setActionError("Please sign in to add dishes to your cart.");
      setAuthOpen(true);
      return;
    }

    setBusyItem(dish.id);
    setActionError("");

    try {
      const response = await apiAddToCart(dish.id, 1);

      setCart(response.data);
      setCheckoutQuote(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to add this dish.",
      );
    } finally {
      setBusyItem("");
    }
  }

  async function confirmCartProposal(
    proposal: CartProposal,
    messageIndex: number,
  ) {
    if (authPending) return;

    if (!isAuthenticated) {
      setActionError(
        "Please sign in before confirming this cart addition.",
      );
      setAuthOpen(true);
      return;
    }

    setBusyItem(proposal.dishId);
    setActionError("");

    try {
      const response = await apiAddToCart(
        proposal.dishId,
        proposal.quantity,
      );

      setCart(response.data);
      setCheckoutQuote(null);

      setMessages((current) => [
        ...current.map((message, index) =>
          index === messageIndex
            ? { ...message, confirmed: true }
            : message,
        ),
        {
          role: "assistant",
          text: `Done! Added ${proposal.quantity} × ${proposal.dishName} to your cart. Your cart has been updated.`,
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text:
            error instanceof Error
              ? `I couldn't add that item: ${error.message}`
              : "I couldn't add that item. Please try again.",
        },
      ]);
    } finally {
      setBusyItem("");
    }
  }

  async function changeQuantity(item: CartItem, change: number) {
    if (!isAuthenticated) {
      setAuthOpen(true);
      return;
    }

    const nextQuantity = item.quantity + change;

    setBusyItem(item.itemId);
    setActionError("");

    try {
      if (nextQuantity <= 0) {
        const response = await removeCartItem(item.itemId);
        setCart(response.data);
      } else {
        const response = await updateCartItem(
          item.itemId,
          nextQuantity,
        );
        setCart(response.data);
      }

      setCheckoutQuote(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to update your cart.",
      );
    } finally {
      setBusyItem("");
    }
  }

  async function openCart() {
    setActionError("");

    if (authPending) {
      setActionError("Checking your sign-in status. Please wait.");
      return;
    }

    if (!isAuthenticated) {
      setAuthOpen(true);
      setActionError("Please sign in to view your cart.");
      return;
    }

    setCartOpen(true);

    try {
      await refreshCart();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to load your cart.",
      );
    }
  }

  // Open checkout
  function openCheckout() {
    if (!isAuthenticated) {
      setAuthOpen(true);
      setActionError("Please sign in before checkout.");
      return;
    }

    if (!cartItems.length) {
      setCheckoutError("Your cart is empty.");
      return;
    }

    setCheckoutError("");
    setCheckoutQuote(null);
    setPlacedOrder(null);
    setCheckoutOpen(true);
    setCartOpen(false);
  }

  // Get current GPS location
  function getCurrentLocation() {
    setCheckoutError("");
    setCheckoutQuote(null);

    if (!navigator.geolocation) {
      setCheckoutError(
        "Geolocation is not supported by your browser.",
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDeliveryLat(position.coords.latitude);
        setDeliveryLng(position.coords.longitude);
        setCheckoutQuote(null);
      },
      () => {
        setCheckoutError(
          "Unable to get your location. Please allow location access and try again.",
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  }

  // Calculate read-only checkout quote
  async function calculateCheckoutQuote() {
    if (quoteLoading || checkoutLoading) return;

    if (
      !deliveryAddress.trim() ||
      deliveryAddress.trim().length < 5
    ) {
      setCheckoutError("Please enter a valid delivery address.");
      return;
    }

    if (deliveryLat === null || deliveryLng === null) {
      setCheckoutError(
        "Please select your delivery location using GPS.",
      );
      return;
    }

    setQuoteLoading(true);
    setCheckoutError("");
    setCheckoutQuote(null);

    try {
      const response = await getCheckoutQuote({
        deliveryAddress: deliveryAddress.trim(),
        deliveryLat,
        deliveryLng,
      });

      setCheckoutQuote(response.data);
    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : "Unable to calculate checkout total.",
      );
    } finally {
      setQuoteLoading(false);
    }
  }

  // Place a real COD order only after explicit confirmation
  async function submitCodOrder() {
    if (checkoutLoading || quoteLoading) return;

    if (!checkoutQuote) {
      setCheckoutError(
        "Please calculate your checkout total first.",
      );
      return;
    }

    if (
      !deliveryAddress.trim() ||
      deliveryAddress.trim().length < 5
    ) {
      setCheckoutError("Please enter a valid delivery address.");
      return;
    }

    if (deliveryLat === null || deliveryLng === null) {
      setCheckoutError(
        "Please select your current delivery location using GPS.",
      );
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError("");

    try {
      const response = await placeCodOrder({
        deliveryAddress: deliveryAddress.trim(),
        deliveryLat,
        deliveryLng,
      });

      setPlacedOrder(response.data);
      setCart(null);
      setCheckoutQuote(null);
    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : "Unable to place your order. Please try again.",
      );
    } finally {
      setCheckoutLoading(false);
    }
  }



  // Launch Razorpay Checkout; the backend verifies the signature before placing the order.
  async function submitOnlinePayment() {
    if (checkoutLoading || quoteLoading || !checkoutQuote) return;
    if (!deliveryAddress.trim() || deliveryAddress.trim().length < 5 ||
        deliveryLat === null || deliveryLng === null) {
      setCheckoutError("Enter your delivery address and select GPS location first.");
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError("");
    try {
      const created = await createRazorpayOrder({
        deliveryAddress: deliveryAddress.trim(),
        deliveryLat,
        deliveryLng,
      });

      const loadRazorpay = () => new Promise<boolean>((resolve) => {
        if (window.Razorpay) return resolve(true);
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
      });
      const loaded = await loadRazorpay();
      const RazorpayConstructor = window.Razorpay;
      if (!loaded || !RazorpayConstructor) {
        throw new Error("Unable to load Razorpay Checkout. Please try again.");
      }

      await new Promise<void>((resolve, reject) => {
        const checkout = new RazorpayConstructor({
          key: created.data.keyId,
          amount: created.data.amount,
          currency: created.data.currency,
          name: created.data.name,
          description: created.data.description,
          order_id: created.data.razorpayOrderId,
          // Keep Razorpay's standard non-UPI options (cards, netbanking, wallets, etc.)
          // while hiding UPI, which is where the desktop QR payment option appears.
          config: {
            display: {
              hide: [{ method: "upi" }],
              preferences: { show_default_blocks: true },
            },
          },
          handler: async (result) => {
            try {
              const verified = await verifyRazorpayPayment({
                orderId: created.data.orderId,
                razorpayOrderId: result.razorpay_order_id,
                razorpayPaymentId: result.razorpay_payment_id,
                razorpaySignature: result.razorpay_signature,
              });
              setPlacedOrder(verified.data);
              setCart(null);
              setCheckoutQuote(null);
              resolve();
            } catch (error) {
              reject(error);
            }
          },
          modal: { ondismiss: () => reject(new Error("Payment window closed. Your order has not been placed.")) },
          theme: { color: "#f97316" },
        });
        checkout.on("payment.failed", (response) => {
          reject(new Error(response.error.description || "Payment failed. Please try again."));
        });
        checkout.open();
      });
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "Online payment could not be completed.");
    } finally {
      setCheckoutLoading(false);
    }
  }

  async function handleSignOut() {
    try {
      await authClient.signOut();

      setCart(null);
      setCartOpen(false);
      setOrders([]);
setOrdersOpen(false);
setOrdersError("");
setOrdersPage(1);
setOrdersTotalPages(1);
      setCheckoutOpen(false);
      setCheckoutQuote(null);
      setActionError("");
      setAuthOpen(false);
    } catch {
      setActionError("Unable to sign out. Please try again.");
    }
  }

  // Genie AI chat
  async function sendMessage() {
    const message = chatInput.trim();

    if (!message || isChatLoading) return;

    setMessages((current) => [
      ...current,
      { role: "user", text: message },
    ]);

    setChatInput("");
    setIsChatLoading(true);

    try {
      const history = [
        ...messages,
        { role: "user" as const, text: message },
      ].map((chatMessage) => ({
        role: chatMessage.role,
        content: chatMessage.text,
      }));

      const response = await sendGenieMessage(message, history);

      if (!response.success || !response.reply) {
        throw new Error(
          "The AI assistant returned an empty response.",
        );
      }

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: response.reply,
          cartProposal: response.cartProposal ?? undefined,
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text:
            error instanceof Error
              ? `Sorry, I couldn't process that message: ${error.message}`
              : "Sorry, something went wrong. Please try again.",
        },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home">
          <span className="brand-icon">✦</span>
          <span>
            Twiggy<span className="brand-accent">Genie</span>
          </span>
        </a>

        <div className="delivery-location-wrap">
          <button
            className={`delivery-location ${cityPickerOpen ? "is-open" : ""}`}
            type="button"
            aria-expanded={cityPickerOpen}
            aria-label={`Delivery city: ${city}. Change city`}
            onClick={() => setCityPickerOpen((open) => !open)}
          >
            <span className="location-pin" aria-hidden="true">⌖</span>
            <span className="delivery-location-copy">
              <small>DELIVERING TO</small>
              <strong>{city}, India</strong>
            </span>
            <span className="chevron" aria-hidden="true">{cityPickerOpen ? "⌃" : "⌄"}</span>
          </button>
          {cityPickerOpen && (
            <div className="city-picker-panel">
              <div className="city-picker-heading">
                <strong>Choose your city</strong>
                <span>Explore restaurants near you</span>
              </div>
              <div className="city-picker-grid">
                {cities.map((cityName) => (
                  <button
                    key={cityName}
                    type="button"
                    className={`city-option ${city === cityName ? "selected" : ""}`}
                    onClick={() => handleCityChange(cityName)}
                  >
                    <span className="city-option-icon">⌖</span>
                    <span>{cityName}</span>
                    {city === cityName && <span className="city-option-check">✓</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="top-actions">
          <button
            className="cart-button"
            onClick={() => void openMyOrders()}
          >
            📦 <span>My Orders</span>
          </button>
          <button
            className="cart-button"
            onClick={() => void openCart()}
          >
            🛒 <span>Cart</span>
            {cartCount > 0 && <b>{cartCount}</b>}
          </button>

          <button
            className="profile-button"
            aria-label={isAuthenticated ? "Sign out" : "Sign in"}
            title={
              authSession?.user
                ? `Signed in as ${authSession.user.name} — click to sign out`
                : "Sign in"
            }
            disabled={authPending}
            onClick={() => {
              if (isAuthenticated) {
                void handleSignOut();
              } else {
                setActionError("");
                setAuthOpen(true);
              }
            }}
          >
            {authPending
              ? "..."
              : authSession?.user?.name?.trim()?.charAt(0).toUpperCase() || "👤"}
          </button>
        </div>
      </header>

      <main id="home">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span /> YOUR PERSONAL FOOD COMPANION
            </div>

            <h1>
              Good food.
              <br />
              <span>Great mood.</span>
            </h1>

            <p>
              Discover amazing food around you. Let Genie find your next
              favourite meal.
            </p>

            <a className="hero-cta" href="#restaurants">
              Explore restaurants <span>→</span>
            </a>
          </div>

          <div className="hero-art">
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="hero-food">🍱</div>
            <span className="floating-food food-one">🍕</span>
            <span className="floating-food food-two">🥑</span>
            <span className="floating-food food-three">🍜</span>
            <div className="hero-note">
              Made with <span>♥</span> for foodies
            </div>
          </div>

          <div className="hero-bottom">
            <span>✦ Fresh picks</span>
            <span>✦ Local favourites</span>
            <span>✦ Delivered with care</span>
          </div>
        </section>

        <section className="content-section" id="restaurants">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                WHAT'S ON YOUR MIND?
              </span>
              <h2>Explore restaurants</h2>
              <p>
                {loading
                  ? `Discovering restaurants in ${city}...`
                  : `${restaurants.length} restaurants available in ${city}.`}
              </p>
            </div>

            <div className="search-box">
              <span>⌕</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search food or restaurants..."
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <div className="category-list">
            {categories.map((item) => (
              <button
                key={item}
                className={`category-chip ${category === item ? "active" : ""
                  }`}
                onClick={() => setCategory(item)}
              >
                {item === "All" ? "✦ " : ""}
                {item}
              </button>
            ))}
          </div>

          {error && (
            <div className="empty-state">
              <h3>Couldn't load restaurants</h3>
              <p>{error}</p>
              <button onClick={() => window.location.reload()}>
                Try again
              </button>
            </div>
          )}

          {loading && !error && (
            <div className="empty-state">
              <h3>Finding delicious food...</h3>
              <p>Connecting to Hyderabad restaurants.</p>
            </div>
          )}

          {!loading && !error && (
            <>
              <div className="restaurant-grid">
                {filteredRestaurants.map((restaurant) => (
                  <article
                    className="restaurant-card"
                    key={restaurant.id}
                  >
                    <div className="restaurant-art">
                      <img
                        className="restaurant-photo"
                        src={restaurantImage(restaurants.findIndex((item) => item.id === restaurant.id)) ?? ""}
                        alt={`${restaurant.name} food`}
                        loading="eager"
                        decoding="async"
                        onError={(event) => {
                          const image = event.currentTarget;
                          image.style.display = "none";
                          image.parentElement?.classList.add("restaurant-art-fallback");
                        }}
                      />
                      <span className="offer-tag">
                        {restaurant.isOpen ? "OPEN NOW" : "CLOSED"}
                      </span>
                    </div>

                    <div className="restaurant-info">
                      <div className="restaurant-title-row">
                        <h3>{restaurant.name}</h3>
                        <span className="rating">
                          ★ {restaurant.rating.toFixed(1)}
                        </span>
                      </div>

                      <p>{restaurant.cuisine}</p>

                      <div className="restaurant-meta">
                        <span>
                          {restaurant.isOpen ? "● Open" : "● Closed"}
                        </span>
                        <span>{priceBand(restaurant.priceBand)}</span>
                      </div>

                      <button
                        className="add-button"
                        onClick={() => void openMenu(restaurant)}
                      >
                        View menu <span>＋</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {filteredRestaurants.length === 0 && (
                <div className="empty-state">
                  <span>🔎</span>
                  <h3>No restaurants found</h3>
                  <p>
                    Try another search or select a different category.
                  </p>
                  <button
                    onClick={() => {
                      setSearch("");
                      setCategory("All");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <section className="genie-section">
          <div className="genie-intro">
            <div className="genie-symbol">✦</div>
            <span className="section-kicker">
              MEET YOUR FOOD ASSISTANT
            </span>

            <h2>
              Your cravings.
              <br />
              <span>Genie's command.</span>
            </h2>

            <p>
              Not sure what to eat? Tell Genie your mood, preferences or
              budget. Your next meal starts with a conversation.
            </p>

            <div className="suggestions">
              <span>Try asking</span>
              <button
                onClick={() =>
                  setChatInput("Suggest a dinner under ₹200")
                }
              >
                Dinner under ₹200
              </button>
              <button
                onClick={() =>
                  setChatInput("I want something spicy")
                }
              >
                Something spicy
              </button>
            </div>
          </div>

          <div className="chat-panel">
            <div className="chat-header">
              <div className="chat-avatar">✦</div>
              <div>
                <strong>Genie Assistant</strong>
                <small>
                  <span /> Ready to help
                </small>
              </div>
              <span className="chat-header-mark">TWIGGY AI</span>
            </div>

            <div className="chat-messages">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`chat-message ${message.role === "user" ? "user-message" : ""
                    }`}
                >
                  {message.role === "assistant" && (
                    <span className="message-avatar">✦</span>
                  )}

                  <p>{message.text}</p>

                  {message.cartProposal && !message.confirmed && (
                    <div className="chat-cart-proposal">
                      <div>
                        <strong>
                          {message.cartProposal.dishName}
                        </strong>

                        <p>
                          Restaurant:{" "}
                          {message.cartProposal.restaurantName}
                        </p>

                        <p>
                          Quantity: {message.cartProposal.quantity}
                        </p>

                        <p>
                          Unit price: ₹
                          {Number(
                            message.cartProposal.unitPrice,
                          ).toFixed(2)}
                        </p>

                        <strong>
                          Total: ₹
                          {(
                            Number(message.cartProposal.unitPrice) *
                            message.cartProposal.quantity
                          ).toFixed(2)}
                        </strong>
                      </div>

                      <button
                        type="button"
                        disabled={
                          busyItem === message.cartProposal.dishId
                        }
                        onClick={() =>
                          void confirmCartProposal(
                            message.cartProposal!,
                            index,
                          )
                        }
                      >
                        {busyItem === message.cartProposal.dishId
                          ? "Adding..."
                          : "Confirm & Add to Cart"}
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {isChatLoading && (
                <div className="chat-message">
                  <span className="message-avatar">✦</span>
                  <p>Genie is thinking...</p>
                </div>
              )}
            </div>

            <div className="chat-input-row">
              <input
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    void sendMessage();
                  }
                }}
                placeholder="Tell Genie what you're craving..."
              />

              <button
                onClick={() => void sendMessage()}
                aria-label="Send message"
                disabled={isChatLoading}
              >
                ↑
              </button>
            </div>

            <div className="chat-footnote">
              Genie is getting smarter every day ✨
            </div>
          </div>
        </section>

        <footer className="footer">
          <a className="brand" href="#home">
            <span className="brand-icon">✦</span>
            <span>
              Twiggy<span className="brand-accent">Genie</span>
            </span>
          </a>

          <span>Good food brings people together.</span>
          <span>© 2026 Twiggy Genie</span>
        </footer>
      </main>

      {/* Restaurant menu overlay */}
      {selectedRestaurant && (
        <div
          className="menu-backdrop"
          onClick={() => setSelectedRestaurant(null)}
        >
          <section
            className="menu-panel"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="menu-heading">
              <div>
                <span className="section-kicker">
                  EXPLORE THE MENU
                </span>
                <h2>{selectedRestaurant.name}</h2>
                <p>
                  {selectedRestaurant.cuisine} · ★{" "}
                  {selectedRestaurant.rating.toFixed(1)}
                </p>
              </div>

              <button
                onClick={() => setSelectedRestaurant(null)}
                aria-label="Close menu"
              >
                ×
              </button>
            </div>

            {actionError && (
              <p className="api-error">{actionError}</p>
            )}

            {menuLoading ? (
              <div className="empty-state">
                <h3>Loading menu...</h3>
                <p>Fetching dishes from the database.</p>
              </div>
            ) : (
              <div className="dish-list">
                {menu.map((dish) => (
                  <article className="dish-card" key={dish.id}>
                    <div className="dish-details">
                      <span
                        className={`diet-indicator ${dish.vegType === "VEG"
                            ? "veg"
                            : "nonveg"
                          }`}
                      >
                        {dish.vegType === "VEG"
                          ? "VEG"
                          : dish.vegType === "EGG"
                            ? "EGG"
                            : "NON-VEG"}
                      </span>

                      <h3>{dish.name}</h3>
                      <strong>{formatINR(dish.price)}</strong>

                      <p>
                        ★ {dish.rating.toFixed(1)} ·{" "}
                        {dish.prepMinutes} min preparation
                      </p>

                      {dish.jainFriendly && (
                        <small>Jain friendly</small>
                      )}
                    </div>

                    <button
                      className="dish-add-button"
                      disabled={
                        busyItem === dish.id || authPending
                      }
                      onClick={() => void addDishToCart(dish)}
                    >
                      {busyItem === dish.id ? "Adding..." : "ADD +"}
                    </button>
                  </article>
                ))}

                {!menu.length && !menuLoading && (
                  <div className="empty-state">
                    <h3>No dishes found</h3>
                    <p>
                      This restaurant currently has no available menu
                      items.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="menu-footer">
              <button
                className="checkout-button"
                onClick={() => {
                  setSelectedRestaurant(null);
                  void openCart();
                }}
              >
                View cart ({cartCount}) · {formatINR(cartTotal)}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Database-backed cart drawer */}
      {cartOpen && isAuthenticated && (
        <div
          className="cart-backdrop"
          onClick={() => setCartOpen(false)}
        >
          <aside
            className="cart-drawer"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="cart-heading">
              <div>
                <span className="section-kicker">YOUR ORDER</span>
                <h2>Your cart ({cartCount})</h2>
              </div>

              <button
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
              >
                ×
              </button>
            </div>

            {actionError && (
              <p className="api-error">{actionError}</p>
            )}

            {cartItems.length === 0 ? (
              <div className="cart-empty">
                <span>🛒</span>
                <h3>Your cart is waiting</h3>
                <p>Add something delicious to get started.</p>
              </div>
            ) : (
              <>
                <div className="cart-items">
                  {cartItems.map((item) => (
                    <div className="cart-item" key={item.itemId}>
                      <div>
                        <strong>{item.dishName}</strong>

                        <small>
                          {item.restaurantName} ·{" "}
                          {formatINR(item.unitPrice)} each
                        </small>

                        <small>
                          Total: {formatINR(item.lineTotal)}
                        </small>
                      </div>

                      <div className="quantity-control">
                        <button
                          disabled={busyItem === item.itemId}
                          onClick={() =>
                            void changeQuantity(item, -1)
                          }
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>

                        <span>{item.quantity}</span>

                        <button
                          disabled={busyItem === item.itemId}
                          onClick={() =>
                            void changeQuantity(item, 1)
                          }
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="cart-total">
                  <span>Subtotal</span>
                  <strong>{formatINR(cartTotal)}</strong>
                </div>

                <p className="cart-disclaimer">
                  Taxes and delivery charges will be calculated at
                  checkout.
                </p>

                <button
                  className="checkout-button"
                  onClick={openCheckout}
                >
                  Proceed to Checkout →
                </button>
              </>
            )}
          </aside>
        </div>
      )}

      {/* Checkout screen */}
      {checkoutOpen && (
        <div className="cart-backdrop">
          <section className="cart-drawer checkout-drawer">
            <div className="cart-heading">
              <div>
                <span className="section-kicker">
                  SECURE CHECKOUT
                </span>
                <h2>Delivery details</h2>
              </div>

              <button
                onClick={() => {
                  setCheckoutOpen(false);
                  setCheckoutQuote(null);
                  setCheckoutError("");
                }}
                aria-label="Close checkout"
              >
                ×
              </button>
            </div>

            {placedOrder ? (
              <div className="cart-empty">
                <span>🎉</span>
                <h3>Order placed successfully!</h3>

                <p>Order ID: {placedOrder.id}</p>
                <p>Total: {formatINR(placedOrder.total)}</p>
                <p>Payment: {placedOrder.payment?.method ?? "COD"} · {placedOrder.payment?.status ?? "PENDING"}</p>

                {placedOrder.fulfillments.map((fulfillment) => (
                  <p key={fulfillment.id}>
                    {fulfillment.restaurantName} —{" "}
                    {fulfillment.status}
                  </p>
                ))}

                <button
                  className="checkout-button"
                  onClick={() => {
                    setCheckoutOpen(false);
                    setPlacedOrder(null);
                    setCheckoutQuote(null);
                    setDeliveryAddress("");
                    setDeliveryLat(null);
                    setDeliveryLng(null);
                    setCheckoutError("");
                  }}
                >
                  Continue exploring
                </button>
              </div>
            ) : (
              <>
                <div className="checkout-form">
                  <label htmlFor="delivery-address">
                    Delivery address
                  </label>

                  <textarea
                    id="delivery-address"
                    value={deliveryAddress}
                    onChange={(event) => {
                      setDeliveryAddress(event.target.value);
                      setCheckoutQuote(null);
                      setCheckoutError("");
                    }}
                    placeholder="Enter your full delivery address..."
                    rows={3}
                  />

                  <button
                    type="button"
                    className="checkout-button"
                    onClick={getCurrentLocation}
                    disabled={quoteLoading || checkoutLoading}
                  >
                    📍 Use my current GPS location
                  </button>

                  {deliveryLat !== null &&
                    deliveryLng !== null && (
                      <p>
                        <span>✓ GPS location selected</span>
                        <br />
                        <small>
                          {deliveryLat.toFixed(5)},{" "}
                          {deliveryLng.toFixed(5)}
                        </small>
                      </p>
                    )}

                  <button
                    type="button"
                    className="checkout-button"
                    onClick={() =>
                      void calculateCheckoutQuote()
                    }
                    disabled={quoteLoading || checkoutLoading}
                  >
                    {quoteLoading
                      ? "Calculating..."
                      : "Calculate delivery & total"}
                  </button>
                </div>

                {checkoutError && (
                  <p className="api-error">{checkoutError}</p>
                )}

                {checkoutQuote && (
                  <div className="checkout-summary">
                    <h3>Order summary</h3>

                    {checkoutQuote.restaurants.map(
                      (restaurant) => (
                        <div key={restaurant.restaurantId}>
                          <h4>{restaurant.restaurantName}</h4>

                          <p>
                            Distance: {restaurant.distanceKm} km
                          </p>

                          {restaurant.items.map((item) => (
                            <p key={item.dishId}>
                              {item.dishName} × {item.quantity}
                              {" — "}
                              {formatINR(
                                Number(item.unitPrice) *
                                item.quantity,
                              )}
                            </p>
                          ))}

                          <p>
                            Restaurant subtotal:{" "}
                            {formatINR(restaurant.subtotal)}
                          </p>

                          <p>
                            Delivery fee:{" "}
                            {formatINR(restaurant.deliveryFee)}
                          </p>
                        </div>
                      ),
                    )}

                    <hr />

                    <p>
                      Food subtotal:{" "}
                      {formatINR(checkoutQuote.subtotal)}
                    </p>

                    <p>
                      Total delivery fee:{" "}
                      {formatINR(checkoutQuote.deliveryFee)}
                    </p>

                    <h3>
                      Grand total:{" "}
                      {formatINR(checkoutQuote.total)}
                    </h3>

                    <div className="checkout-payment-method">
                      <p>Choose payment method</p>
                      <label><input type="radio" name="payment-method" checked={paymentMethod === "COD"} onChange={() => setPaymentMethod("COD")} /> Cash on Delivery</label>
                      <label><input type="radio" name="payment-method" checked={paymentMethod === "RAZORPAY"} onChange={() => setPaymentMethod("RAZORPAY")} /> Pay Online (Cards / Net Banking / Wallets)</label>
                    </div>

                    <button
                      className="checkout-button"
                      onClick={() => void (paymentMethod === "COD" ? submitCodOrder() : submitOnlinePayment())}
                      disabled={checkoutLoading || quoteLoading}
                    >
                      {checkoutLoading
                        ? (paymentMethod === "COD" ? "Placing order..." : "Processing payment...")
                        : paymentMethod === "COD"
                          ? `Confirm COD Order · ${formatINR(checkoutQuote.total)}`
                          : `Pay securely · ${formatINR(checkoutQuote.total)}`}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
{/* My Orders screen */}
{ordersOpen && (
  <div
    className="cart-backdrop"
    onClick={() => setOrdersOpen(false)}
  >
    <section
      className="cart-drawer checkout-drawer"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="cart-heading">
        <div>
          <span className="section-kicker">ORDER HISTORY</span>
          <h2>My Orders</h2>
        </div>

        <button
          onClick={() => setOrdersOpen(false)}
          aria-label="Close orders"
        >
          ×
        </button>
      </div>

      {ordersLoading && (
        <p className="empty-state">Loading your orders...</p>
      )}

      {ordersError && (
        <p className="api-error">{ordersError}</p>
      )}

      {!ordersLoading && !ordersError && orders.length === 0 && (
        <div className="cart-empty">
          <span>📦</span>
          <h3>No orders yet</h3>
          <p>Your placed orders will appear here.</p>
        </div>
      )}

      {!ordersLoading && orders.map((order) => (
        <article className="cart-item" key={order.id}>
          <div>
            <strong>Order #{order.id.slice(-8)}</strong>
            <small>
              {new Date(order.createdAt).toLocaleString()}
            </small>
            <p>Status: <strong>{order.status.replaceAll("_", " ")}</strong></p>
            <p>Payment: {order.payment?.method ?? "N/A"} · {order.payment?.status ?? "N/A"}</p>
            <p>Total: <strong>{formatINR(order.total)}</strong></p>
            <button
              type="button"
              className="tracking-open-button"
              onClick={() => openOrderTracking(order)}
            >
              Track order →
            </button>

            <div>
              {order.fulfillments.map((fulfillment) => (
                <p key={fulfillment.id}>
                  {fulfillment.restaurantName}:{" "}
                  {fulfillment.status.replaceAll("_", " ")}
                </p>
              ))}
            </div>
          </div>
        </article>
      ))}

      {!ordersLoading && ordersTotalPages > 1 && (
        <div className="cart-total">
          <button
            disabled={ordersPage <= 1}
            onClick={() => void loadOrders(ordersPage - 1)}
          >
            Previous
          </button>

          <span>
            Page {ordersPage} of {ordersTotalPages}
          </span>

          <button
            disabled={ordersPage >= ordersTotalPages}
            onClick={() => void loadOrders(ordersPage + 1)}
          >
            Next
          </button>
        </div>
      )}

      <button
        className="checkout-button"
        onClick={() => void loadOrders(ordersPage)}
        disabled={ordersLoading}
      >
        Refresh Orders
      </button>
    </section>
  </div>
)}
      {/* Live order tracking */}
      {trackingOrder && (
        <div className="cart-backdrop" onClick={() => setTrackingOrder(null)}>
          <section
            className="cart-drawer checkout-drawer tracking-drawer"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="cart-heading">
              <div>
                <span className="section-kicker">LIVE ORDER TRACKING</span>
                <h2>Order #{trackingOrder.id.slice(-8)}</h2>
                <p>{trackingOrder.status.replaceAll("_", " ")}</p>
              </div>
              <button onClick={() => setTrackingOrder(null)} aria-label="Close tracking">×</button>
            </div>

            {trackingError && <p className="api-error">{trackingError}</p>}
            <p className="tracking-refresh-note">
              {trackingLoading ? "Updating status..." : "Status refreshes automatically every 10 seconds while active."}
            </p>

            <div className="tracking-timeline">
              {["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"].map((status, index) => {
                const steps = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
                const currentIndex = steps.indexOf(trackingOrder.status);
                const cancelled = trackingOrder.status === "CANCELLED";
                const complete = !cancelled && currentIndex >= index;
                return (
                  <div className={`tracking-step ${complete ? "complete" : ""} ${trackingOrder.status === status ? "current" : ""}`} key={status}>
                    <span className="tracking-dot">{complete ? "✓" : index + 1}</span>
                    <div>
                      <strong>{status.replaceAll("_", " ")}</strong>
                      {trackingOrder.status === status && <small>Current order status</small>}
                    </div>
                  </div>
                );
              })}
            </div>

            {trackingOrder.status === "CANCELLED" && (
              <p className="tracking-cancelled">This order has been cancelled.</p>
            )}

            <h3 className="tracking-section-title">Restaurant fulfilments</h3>
            {trackingOrder.fulfillments.map((fulfillment) => {
              const steps = ["PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "DELIVERED"];
              const currentIndex = steps.indexOf(fulfillment.status);
              const cancelled = fulfillment.status === "CANCELLED";
              return (
                <article className="tracking-fulfillment" key={fulfillment.id}>
                  <div className="tracking-fulfillment-heading">
                    <strong>{fulfillment.restaurantName}</strong>
                    <span>{fulfillment.status.replaceAll("_", " ")}</span>
                  </div>
                  {cancelled ? (
                    <p className="tracking-cancelled">This restaurant fulfilment was cancelled.</p>
                  ) : (
                    <div className="tracking-mini-steps">
                      {steps.map((step, index) => (
                        <span className={index <= currentIndex ? "complete" : ""} key={step}>
                          {step.replaceAll("_", " ")}
                        </span>
                      ))}
                    </div>
                  )}
                  {fulfillment.items.map((item) => (
                    <p className="tracking-item" key={item.id}>
                      {item.dishName} × {item.quantity}
                    </p>
                  ))}
                </article>
              );
            })}

            {trackingOrder.payment?.method === "COD" &&
              trackingOrder.status !== "DELIVERED" &&
              trackingOrder.status !== "CANCELLED" && (
                <div className="tracking-demo-controls">
                  <p><strong>Demo mode:</strong> Advance the test order status manually. This does not represent a real restaurant update.</p>
                  <button
                    type="button"
                    className="checkout-button"
                    onClick={() => void advanceDemoTracking()}
                    disabled={trackingLoading}
                  >
                    {trackingLoading ? "Updating..." : "Advance demo status →"}
                  </button>
                </div>
              )}
            <button
              className="checkout-button"
              onClick={() => {
                setTrackingLoading(true);
                void getUserOrder(trackingOrder.id)
                  .then((response) => {
                    setTrackingOrder(response.data);
                    setTrackingError("");
                  })
                  .catch((error) => setTrackingError(error instanceof Error ? error.message : "Unable to refresh tracking."))
                  .finally(() => setTrackingLoading(false));
              }}
              disabled={trackingLoading}
            >
              Refresh now
            </button>
          </section>
        </div>
      )}
      {/* Neon authentication dialog */}
      {authOpen && (
        <AuthPanel
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => {
            setAuthOpen(false);
            setActionError("");
          }}
        />
      )}
    </div>
  );
}

export default App;