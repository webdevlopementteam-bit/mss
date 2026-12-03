import mongoose from "mongoose";
import Order from "../models/orderModel.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// When the order was delivered: deliveredAt, or (older orders) the time the
// "delivered" entry was added to its status history.
export const getDeliveredAt = (order) => {
  if (order.deliveredAt) return new Date(order.deliveredAt);
  const entry = [...(order.statusHistory || [])].reverse().find((h) => h.status === "delivered");
  return entry?.updatedAt ? new Date(entry.updatedAt) : null;
};

// Last moment a given order line can still be returned (null = not returnable).
export const getReturnDeadline = (order, item) => {
  const deliveredAt = getDeliveredAt(order);
  if (!deliveredAt || !item.returnable || !(Number(item.returnDays) > 0)) return null;
  return new Date(deliveredAt.getTime() + Number(item.returnDays) * DAY_MS);
};

// POST /api/orders/:id/return   body: { itemIndexes: [0, 2], reason }
// The order's own customer asks to return delivered, returnable items that
// are still inside their return window.
export const requestReturn = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid order id" });
    }

    const order = await Order.findById(id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });

    if (!order.user || order.user.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
    if (order.orderStatus !== "delivered") {
      return res.status(400).json({ success: false, message: "Only delivered orders can be returned." });
    }
    if (order.returnRequest?.status) {
      return res.status(400).json({ success: false, message: "A return has already been requested for this order." });
    }

    const reason = String(req.body?.reason || "").trim().slice(0, 1000);
    if (!reason) {
      return res.status(400).json({ success: false, message: "Please tell us why you want to return the item(s)." });
    }

    const requested = [...new Set((req.body?.itemIndexes || []).map(Number))].filter(
      (i) => Number.isInteger(i) && i >= 0 && i < order.orderItems.length
    );
    if (requested.length === 0) {
      return res.status(400).json({ success: false, message: "Select at least one item to return." });
    }

    const now = Date.now();
    for (const i of requested) {
      const item = order.orderItems[i];
      const deadline = getReturnDeadline(order, item);
      if (!deadline) {
        return res.status(400).json({ success: false, message: `"${item.name}" is not returnable.` });
      }
      if (now > deadline.getTime()) {
        return res.status(400).json({ success: false, message: `The return window for "${item.name}" has ended.` });
      }
    }

    order.returnRequest = {
      status: "requested",
      reason,
      items: requested.map((i) => ({
        itemIndex: i,
        product: order.orderItems[i].product,
        name: order.orderItems[i].name,
        quantity: order.orderItems[i].quantity,
      })),
      requestedAt: new Date(),
    };
    await order.save();

    res.status(201).json({ success: true, message: "Return request submitted", order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// PUT /api/orders/admin/:id/return   body: { status: approved|rejected|completed, note }
const ADMIN_TRANSITIONS = {
  requested: ["approved", "rejected"],
  approved: ["completed", "rejected"],
};

export const updateReturnStatus = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });

    const current = order.returnRequest?.status;
    const next = req.body?.status;
    if (!current) {
      return res.status(400).json({ success: false, message: "No return has been requested for this order." });
    }
    if (!(ADMIN_TRANSITIONS[current] || []).includes(next)) {
      return res.status(400).json({ success: false, message: `Cannot change return from "${current}" to "${next}".` });
    }

    order.returnRequest.status = next;
    if (typeof req.body?.note === "string") order.returnRequest.adminNote = req.body.note.trim().slice(0, 1000);
    if (next === "rejected" || next === "completed") order.returnRequest.resolvedAt = new Date();
    order.markModified("returnRequest");
    await order.save();

    res.json({ success: true, message: `Return ${next}`, order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
