import type { Lang } from "./base.ts";

/** CONTRACTS 8.2. Labels only: values are joined around them, never substituted into them. */
export interface OrderTextLabels {
  readonly newOrder: string; readonly time: string; readonly timeZone: string;
  readonly summaryTotal: string; readonly summaryLines: string; readonly summaryPieces: string;
  readonly items: string; readonly reward: string; readonly rewardCheck: string; readonly fee: string; readonly feeConfirm: string;
  readonly total: string;
  readonly method: string; readonly pickup: string; readonly delivery: string;
  readonly name: string; readonly phone: string; readonly address: string; readonly pin: string; readonly note: string;
  readonly payment: string; readonly cash: string; readonly promptpay: string; readonly none: string;
  readonly revision: string; readonly priceCheck: string; readonly end: string;
}
export const ORDER_TEXT_LABELS: Readonly<Record<Lang, OrderTextLabels>> = {
  th: {
    newOrder: "ออเดอร์ใหม่", time: "เวลา", timeZone: "(เวลาไทย)",
    summaryTotal: "รวม", summaryLines: "รายการ", summaryPieces: "ชิ้น",
    items: "ค่าสินค้า:", reward: "ใช้สแตมป์:", rewardCheck: "(ร้านกรุณาตรวจสอบ)", fee: "ค่าส่งโดยประมาณ:", feeConfirm: "(รอร้านยืนยัน)",
    total: "ยอดรวม:",
    method: "วิธีรับ:", pickup: "รับที่ร้าน", delivery: "จัดส่ง",
    name: "ชื่อ:", phone: "โทร:", address: "ที่อยู่:", pin: "พิกัด:", note: "หมายเหตุ:",
    payment: "ชำระเงิน:", cash: "เงินสด", promptpay: "พร้อมเพย์ (เว็บไซต์ไม่ทราบว่าโอนแล้วหรือไม่)", none: "ไม่มียอดชำระ",
    revision: "รุ่นเมนู:", priceCheck: "ราคาคำนวณบนเครื่องลูกค้า กรุณาตรวจสอบ", end: "จบออเดอร์",
  },
  en: {
    newOrder: "New order", time: "Time", timeZone: "(Thailand time)",
    summaryTotal: "Total", summaryLines: "lines", summaryPieces: "pieces",
    items: "Items:", reward: "Stamp reward:", rewardCheck: "(shop please check)", fee: "Estimated delivery fee:", feeConfirm: "(shop to confirm)",
    total: "Total:",
    method: "Method:", pickup: "Pickup", delivery: "Delivery",
    name: "Name:", phone: "Phone:", address: "Address:", pin: "Pin:", note: "Note:",
    payment: "Payment:", cash: "Cash", promptpay: "PromptPay (the website cannot know if it was paid)", none: "Nothing to pay",
    revision: "Menu revision:", priceCheck: "Prices computed on the customer's device, please check", end: "End of order",
  },
};
export const ORDER_TEXT_SEPARATOR = "---";
/** First and last line of the text when the build is not final. */
export const NOT_A_REAL_ORDER_LINE = "ทดสอบ / TEST - NOT A REAL ORDER";
