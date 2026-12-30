// Delivery charge rule (must match backend/controllers/orderController.js):
// each product's deliveryCharge (set in admin) is per unit × quantity, summed
// across the cart, and the WHOLE CART's delivery is capped at
// MAX_DELIVERY_CHARGE. e.g. ₹30 × 3 = ₹90; ₹90 × 3 = ₹270 → ₹200.
export const MAX_DELIVERY_CHARGE = 200;

export const getLineDeliveryCharge = (deliveryCharge, quantity) => {
  const perUnit = Number(deliveryCharge) || 0;
  const qty = Number(quantity) || 0;
  if (perUnit <= 0 || qty <= 0) return 0;
  return perUnit * qty;
};

export const getCartDeliveryCharge = (cart) =>
  Math.min(
    cart.reduce(
      (total, item) => total + getLineDeliveryCharge(item.deliveryCharge, item.quantity),
      0
    ),
    MAX_DELIVERY_CHARGE
  );
