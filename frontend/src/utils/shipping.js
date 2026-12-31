// Delivery charge rule (must match backend/controllers/orderController.js):
// a product's deliveryCharge (set in admin) is per unit × quantity, capped at
// that product's maxDeliveryCharge when the admin has set one (0 = no cap).
// e.g. ₹30/unit, no max: 3 units → ₹90. ₹90/unit, max ₹250: 3 units → ₹250.
export const getLineDeliveryCharge = (item) => {
  const perUnit = Number(item.deliveryCharge) || 0;
  const qty = Number(item.quantity) || 0;
  const max = Number(item.maxDeliveryCharge) || 0;
  const line = perUnit * qty;
  return max > 0 ? Math.min(line, max) : line;
};

export const getCartDeliveryCharge = (cart) =>
  cart.reduce((total, item) => total + getLineDeliveryCharge(item), 0);
