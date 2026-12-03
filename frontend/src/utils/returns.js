// Return-window helpers — mirror backend/controllers/returnController.js
// (the backend re-checks everything; these only decide what to show).
const DAY_MS = 24 * 60 * 60 * 1000;

export const getDeliveredAt = (order) => {
  if (order.deliveredAt) return new Date(order.deliveredAt);
  const entry = [...(order.statusHistory || [])].reverse().find((h) => h.status === "delivered");
  return entry?.updatedAt ? new Date(entry.updatedAt) : null;
};

// Last moment this order line can be returned, or null if it isn't returnable.
export const getItemReturnDeadline = (order, item) => {
  const deliveredAt = getDeliveredAt(order);
  if (order.orderStatus !== "delivered" || !deliveredAt) return null;
  if (!item.returnable || !(Number(item.returnDays) > 0)) return null;
  return new Date(deliveredAt.getTime() + Number(item.returnDays) * DAY_MS);
};

/* Summary for the order card:
 *   eligible   – indexes of items that can still be returned right now
 *   openUntil  – latest deadline among those (for "available until …")
 *   closedOn   – when the window ended, if returnable items exist but all expired
 *   anyReturnable – whether any item in the order was sold as returnable */
export const getReturnInfo = (order, now = Date.now()) => {
  const eligible = [];
  let openUntil = null;
  let closedOn = null;
  let anyReturnable = false;

  (order.orderItems || []).forEach((item, i) => {
    if (item.returnable) anyReturnable = true;
    const deadline = getItemReturnDeadline(order, item);
    if (!deadline) return;
    if (deadline.getTime() >= now) {
      eligible.push(i);
      if (!openUntil || deadline > openUntil) openUntil = deadline;
    } else if (!closedOn || deadline > closedOn) {
      closedOn = deadline;
    }
  });

  return { eligible, openUntil, closedOn: eligible.length ? null : closedOn, anyReturnable };
};
