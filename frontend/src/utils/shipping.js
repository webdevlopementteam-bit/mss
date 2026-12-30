// Delivery charge rule (must match backend/controllers/orderController.js):
// the product's deliveryCharge (set in admin) is per unit, multiplied by the
// quantity, but capped at MAX_DELIVERY_CHARGE per product line.
// e.g. ₹30 × 1 = ₹30, ₹30 × 5 = ₹150, ₹30 × 8 = ₹240 → ₹200.
export const MAX_DELIVERY_CHARGE = 200;

export const getLineDeliveryCharge = (deliveryCharge, quantity) => {
  const perUnit = Number(deliveryCharge) || 0;
  const qty = Number(quantity) || 0;
  if (perUnit <= 0 || qty <= 0) return 0;
  return Math.min(perUnit * qty, MAX_DELIVERY_CHARGE);
};

export const getCartDeliveryCharge = (cart) =>
  cart.reduce(
    (total, item) => total + getLineDeliveryCharge(item.deliveryCharge, item.quantity),
    0
  );
