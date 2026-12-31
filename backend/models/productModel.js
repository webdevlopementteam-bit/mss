import mongoose from "mongoose";

const productSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },

  brand: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Brand"
  },

  // Short description — shown near the price on the product detail page.
  description: {
    type: String,
    required: true
  },

  // Full rich-text (HTML from the Tiptap editor) description — shown in the
  // Description section below the specifications table. Only used when
  // hasVariants is false (variants don't carry their own long description).
  longDescription: {
    type: String,
    default: ""
  },

  // Free-form spec sheet: an array of rows, each row an array of cell
  // strings (e.g. [["Brand", "Sound Boss"], ["Type", "Audio & Video"]]).
  // Only used when hasVariants is false — variable products keep this on
  // each Variant document instead, since specs differ per variant.
  specifications: {
    type: [[String]],
    default: []
  },

  // Product-page FAQs, edited in the admin product form. The storefront
  // renders them and generates FAQPage JSON-LD from the same list.
  faqs: {
    type: [{
      _id: false,
      question: { type: String, trim: true },
      answer: { type: String, trim: true }
    }],
    default: []
  },

  metaTitle: String,
  metaDescription: String,
  metaKeywords: { type: String, default: "" },

  // images: {
  //   type: [String],
  //   required: true,
  //   validate: {
  //     validator: function (value) {
  //       return value.length > 0;
  //     },
  //     message: "At least one product image is required"
  //   }
  // },

  images: {
  type: [String],
  default: []
},

  fsn: {
    type: String,
    trim: true
  },

  hsn: Number,

  category: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Category",
    required: true
  }],

  subcategory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Subcategory"
  },

  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Company"
  },

  price: {
    type: Number,
    required: true,
    min: 0
  },

  salePrice: {
    type: Number,
    min: 0,
    validate: {
      validator: function (value) {
        if (!this.price) return true;
        return value <= this.price;
      }
    }
  },

  deliveryCharge: {
    type: Number,
    default: 0
  },

  // Cap on this product's delivery charge (deliveryCharge × quantity).
  // 0 = no cap. e.g. ₹90/unit, max ₹250 → 3 units = ₹250 (not ₹270).
  maxDeliveryCharge: {
    type: Number,
    default: 0,
    min: 0
  },

  // Most units of this product one order may contain. 0 = no limit.
  maxOrderQuantity: {
    type: Number,
    default: 0,
    min: 0
  },

  // Shipping weight of one unit, in weightUnit (0 = not set).
  weight: {
    type: Number,
    default: 0,
    min: 0
  },

  weightUnit: {
    type: String,
    enum: ["g", "kg"],
    default: "g"
  },

  gst: {
    type: Number,
    required: true,
    min: 0
  },

  quantity: {
    type: Number,
    default: 0
  },

  slug: {
    type: String,
    unique: true,
    lowercase: true
  },

  referenceNo: String,

  moq: {
    type: Number,
    default: 1
  },

  packing: String,

  codAvailable: {
    type: Boolean,
    default: true
  },

  // Customer must upload a prescription at checkout when this is on.
  prescriptionRequired: {
    type: Boolean,
    default: false
  },

  // Return policy: off by default; when on, the customer can request a
  // return within returnDays of delivery.
  returnable: {
    type: Boolean,
    default: false
  },

  returnDays: {
    type: Number,
    enum: [3, 7],
    default: 7
  },

  tags: {
    type: [String],
    default: []
  },

  hasVariants: {
    type: Boolean,
    default: false
  },
  isPublished: {
    type: Boolean,
    default: true
  },
  homeSections: {
    type: [String],
    enum: [
      "trending",
      "featured",
      "popular",
      "bestseller",
      "toprated",
      "onsale"
    ],
    default: []
  }

}, { timestamps: true });

export default mongoose.model("Product", productSchema);
