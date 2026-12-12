import { defineMessages } from "@/i18n";

export const loansMessages = defineMessages({
  th: {
    title: "การผ่อน",
    subtitle: "บ้าน รถ บัตรเครดิต สินเชื่อ และผ่อนสินค้า — คำนวณค่างวด งวดคงเหลือ และวันปลดหนี้",
    kind: {
      home: "สินเชื่อบ้าน", car: "สินเชื่อรถยนต์", card_installment: "ผ่อนผ่านบัตร", personal: "สินเชื่อส่วนบุคคล",
      student: "กยศ./การศึกษา", product: "ผ่อนสินค้า", other: "อื่นๆ",
    } as Record<string, string>,
    stats: {
      monthly: "ค่างวดรวม/เดือน", dsr: "ภาระผ่อนต่อรายได้ (DSR)", dsrNoIncome: "ยังไม่มีรายรับ 3 เดือนล่าสุด",
      dsrOver: "⚠ เกิน 40% ของรายได้", dsrOk: "✓ ไม่เกิน 40%",
      balance: "เงินต้นคงเหลือ", interestLeft: "ดอกเบี้ยที่ยังต้องจ่าย", debtFree: "ปลดหนี้ทั้งหมด",
      debtFreeAge: (n: number) => `อายุประมาณ ${n} ปี`,
    },
    editing: (name: string) => `แก้ไข: ${name}`,
    add: "เพิ่มรายการผ่อน",
    form: {
      name: "ชื่อรายการ", namePlaceholder: "เช่น บ้าน KTB, iPhone 0%", kind: "ประเภท", lender: "ผู้ให้กู้",
      card: "ผ่อนผ่านบัตร (ถ้ามี)", noCard: "— ไม่ใช่ —", principal: "ยอดกู้ / ราคาที่ผ่อน",
      rate: "ดอกเบี้ย/ปี (%)", ratePlaceholder: "เช่น 0 หรือ 6.5", method: "วิธีคิดดอกเบี้ย",
      reducing: "ลดต้นลดดอก (บ้าน สินเชื่อ บัตร)", flat: "คงที่ Flat (เช่าซื้อรถ ผ่อนสินค้า)",
      term: "จำนวนงวด (เดือน)", firstPayment: "วันที่จ่ายงวดแรก", paymentOverride: "ค่างวดจริง (ถ้ารู้)",
      paymentOverridePlaceholder: "เว้นว่าง = คำนวณให้", note: "หมายเหตุ", notePlaceholder: "เช่น ผ่อนผ่านบัตร KTC", saveEdit: "บันทึกการแก้ไข", add: "เพิ่มรายการ",
    },
    list: {
      title: "รายการผ่อน", empty: "ยังไม่มีรายการผ่อน",
      item: "รายการ", payment: "ค่างวด", term: "งวด", balance: "เงินต้นคงเหลือ", interestLeft: "ดอกเบี้ยคงเหลือ",
      lastPayment: "งวดสุดท้าย", status: "สถานะ", age: (n: number) => `อายุ ${n}`,
      needFirstDate: "⚠ ใส่วันที่งวดแรก", done: "✓ ผ่อนหมดแล้ว", pastRetirement: "⚠ ผ่อนเลยอายุเกษียณ", active: "กำลังผ่อน",
    },
    byYear: {
      title: "ภาระผ่อนรายปีจนถึงเกษียณ", year: "ปีที่", age: "อายุ", monthly: "ค่างวด/เดือน ต้นปี", freed: "เงินที่ว่างขึ้น/เดือน",
      note: "แสดงเฉพาะปีที่ค่างวดเปลี่ยน",
    },
    action: { updated: "แก้ไขแล้ว", added: "เพิ่มรายการผ่อนแล้ว" },
  },
  en: {
    title: "Installments",
    subtitle: "Home, car, credit card, loans and product installments — payments, remaining term and debt-free date",
    kind: {
      home: "Home loan", car: "Car loan", card_installment: "Card installment", personal: "Personal loan",
      student: "Student loan", product: "Product installment", other: "Other",
    },
    stats: {
      monthly: "Total payments / month", dsr: "Debt service ratio (DSR)", dsrNoIncome: "No income in the last 3 months",
      dsrOver: "⚠ Over 40% of income", dsrOk: "✓ Within 40%",
      balance: "Remaining principal", interestLeft: "Interest still to pay", debtFree: "Debt-free",
      debtFreeAge: (n: number) => `at about age ${n}`,
    },
    editing: (name: string) => `Edit: ${name}`,
    add: "Add installment",
    form: {
      name: "Name", namePlaceholder: "e.g. KTB home loan, iPhone 0%", kind: "Type", lender: "Lender",
      card: "Paid via card (if any)", noCard: "— None —", principal: "Loan amount / price",
      rate: "Interest per year (%)", ratePlaceholder: "e.g. 0 or 6.5", method: "Interest method",
      reducing: "Reducing balance (home, loans, cards)", flat: "Flat rate (car hire-purchase, products)",
      term: "Term (months)", firstPayment: "First payment date", paymentOverride: "Actual payment (if known)",
      paymentOverridePlaceholder: "Leave blank to calculate", note: "Note", notePlaceholder: "e.g. Paid via KTC card", saveEdit: "Save changes", add: "Add",
    },
    list: {
      title: "Installments", empty: "No installments yet",
      item: "Item", payment: "Payment", term: "Paid", balance: "Remaining principal", interestLeft: "Remaining interest",
      lastPayment: "Final payment", status: "Status", age: (n: number) => `age ${n}`,
      needFirstDate: "⚠ Set the first payment date", done: "✓ Paid off", pastRetirement: "⚠ Runs past retirement age", active: "Active",
    },
    byYear: {
      title: "Yearly installment load until retirement", year: "Year", age: "Age", monthly: "Payments / month (start of year)", freed: "Freed up / month",
      note: "Only years where payments change are shown",
    },
    action: { updated: "Updated", added: "Installment added" },
  },
});
