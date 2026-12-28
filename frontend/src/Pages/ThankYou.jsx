import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import * as orderService from "../api/orderService";

// Landing page after an order is placed (OrderSuccess redirects here after
// 3 seconds). It exists so Meta Pixel can track conversions on a stable URL:
// /thank-you. This is a SPA, so the PageView in index.html only fires on the
// first full page load — we fire PageView here ourselves, plus a Purchase
// event once per order (refreshing the page won't count it twice).
const PURCHASE_TRACKED_KEY = "fbq_purchase_tracked";

const trackPurchaseOnce = (order) => {
  if (typeof window.fbq !== "function") return;

  let tracked = [];
  try {
    tracked = JSON.parse(localStorage.getItem(PURCHASE_TRACKED_KEY)) || [];
  } catch {
    tracked = [];
  }
  if (tracked.includes(order._id)) return;

  window.fbq(
    "track",
    "Purchase",
    {
      value: Number(order.totalAmount) || 0,
      currency: "INR",
      content_type: "product",
      content_ids: (order.orderItems || [])
        .map((item) => item.product?._id || item.product)
        .filter(Boolean),
      num_items: (order.orderItems || []).reduce(
        (sum, item) => sum + (Number(item.quantity) || 0),
        0
      ),
    },
    { eventID: `purchase_${order._id}` }
  );

  localStorage.setItem(
    PURCHASE_TRACKED_KEY,
    JSON.stringify([...tracked, order._id].slice(-50))
  );
};

const ThankYou = () => {
  // Order id comes via router state (OrderSuccess passes it), so the URL
  // stays exactly /thank-you with no query string.
  const location = useLocation();
  const orderId = location.state?.orderId;
  const [order, setOrder] = useState(null);

  useEffect(() => {
    if (typeof window.fbq === "function") window.fbq("track", "PageView");
  }, []);

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;

    orderService
      .getOrderById(orderId)
      .then(({ data }) => {
        if (cancelled || !data?.order) return;
        setOrder(data.order);
        trackPurchaseOnce(data.order);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [orderId]);

  return (
    <section className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-lg p-8 text-center">
        <div className="w-20 h-20 mx-auto mb-5 rounded-full bg-green-100 flex items-center justify-center">
          <svg className="w-10 h-10 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>

        <h1 className="text-2xl font-bold text-gray-900 mb-2">Thank You!</h1>
        <p className="text-gray-500 text-sm mb-6">
          Thank you for shopping with Medical Surgical Solutions. Your order has been
          received and we'll keep you updated on its status.
        </p>

        {order && (
          <p className="text-sm text-gray-700 mb-6">
            Order ID:{" "}
            <span className="font-semibold">#{order._id.slice(-8).toUpperCase()}</span>
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <Link to="/user-dashboard"
            className="flex-1 bg-black text-white py-3 rounded-xl font-semibold text-sm">
            View My Orders
          </Link>
          <Link to="/shop"
            className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-xl font-semibold text-sm">
            Continue Shopping
          </Link>
        </div>
      </div>
    </section>
  );
};

export default ThankYou;
