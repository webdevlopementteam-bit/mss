import fs from "fs";
import path from "path";
import { generateLabel } from "./dtdc.js";

// Fetches the DTDC 4x6 shipping label for an order's AWB, saves it as a PDF
// under uploads/labels (same pattern as invoices under uploads/invoices) and
// returns its public path, e.g. "/uploads/labels/LABEL-<orderId>.pdf".
export const saveShippingLabel = async (order) => {
  if (!order?.trackingId) {
    throw new Error("Order has no AWB / tracking number yet.");
  }

  const pdf = await generateLabel(order.trackingId);

  const labelsDir = path.join("uploads", "labels");
  fs.mkdirSync(labelsDir, { recursive: true });

  const fileName = `LABEL-${order._id}.pdf`;
  fs.writeFileSync(path.join(labelsDir, fileName), pdf);

  return `/uploads/labels/${fileName}`;
};
