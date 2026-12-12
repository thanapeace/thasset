import { defineMessages } from "@/i18n";

export const insuranceMessages = defineMessages({
  th: {
    title: "ประกัน",
    subtitle: "กรมธรรม์ทั้งหมด เบี้ยที่ต้องจ่าย ทุนประกัน และเบี้ยที่ใช้ลดหย่อนภาษี",
    kind: {
      life: "ประกันชีวิต", health: "ประกันสุขภาพ", accident: "ประกันอุบัติเหตุ", critical_illness: "ประกันโรคร้ายแรง",
      pension: "ประกันบำนาญ", savings: "ประกันสะสมทรัพย์", car: "ประกันรถยนต์", home: "ประกันบ้าน/อัคคีภัย", travel: "ประกันเดินทาง", other: "อื่นๆ",
    } as Record<string, string>,
    frequency: { monthly: "รายเดือน", quarterly: "ราย 3 เดือน", semiannual: "ราย 6 เดือน", annual: "รายปี", single: "จ่ายครั้งเดียว" } as Record<string, string>,
    taxType: {
      none: "ไม่ใช้ลดหย่อน", life: "ประกันชีวิต (≤ 100,000)", health: "ประกันสุขภาพ (≤ 25,000)",
      parents_health: "ประกันสุขภาพบิดามารดา (≤ 15,000)", pension: "ประกันบำนาญ (≤ 15% ของรายได้, ≤ 200,000)",
    } as Record<string, string>,
    stats: {
      yearly: "เบี้ยรวม/ปี", perMonth: (v: string) => `เฉลี่ย ${v}/เดือน`,
      next: "เบี้ยงวดถัดไป", none: "–",
      cover: "ทุนประกันชีวิตรวม", coverHint: "ประกันชีวิต สะสมทรัพย์ และบำนาญ",
      tax: (year: number) => `เบี้ยใช้ลดหย่อนปี ${year + 543}`, taxHint: "ก่อนเพดานของแต่ละประเภท · ดูในหน้าภาษี",
    },
    editing: (name: string) => `แก้ไข: ${name}`,
    add: "เพิ่มกรมธรรม์",
    form: {
      name: "ชื่อกรมธรรม์", namePlaceholder: "เช่น AIA Health Happy", insurer: "บริษัทประกัน", insurerPlaceholder: "เช่น AIA, เมืองไทยประกันชีวิต",
      kind: "ประเภท", premium: "เบี้ยต่องวด (บาท)", frequency: "จ่ายเบี้ย", sumInsured: "ทุนประกัน (บาท)",
      startDate: "วันจ่ายเบี้ยงวดแรก", payYears: "จ่ายเบี้ยกี่ปี", payYearsHint: "เว้นว่าง = จ่ายจนสิ้นสุดความคุ้มครอง",
      endDate: "คุ้มครองถึง", endDateHint: "เว้นว่าง = ไม่มีวันสิ้นสุด / ต่ออายุทุกปี",
      taxType: "ใช้ลดหย่อนภาษีเป็น", taxTypeHint: "ประกันชีวิตต้องคุ้มครอง 10 ปีขึ้นไป · เบี้ยที่ครบจ่ายในปีจะไปเติมในหน้าภาษีให้",
      note: "หมายเหตุ", notePlaceholder: "เช่น เลขกรมธรรม์, ตัวแทน", saveEdit: "บันทึกการแก้ไข", add: "เพิ่มกรมธรรม์",
    },
    list: {
      title: "กรมธรรม์ทั้งหมด", empty: "ยังไม่มีกรมธรรม์",
      policy: "กรมธรรม์", premium: "เบี้ย", yearly: "ต่อปี", sumInsured: "ทุนประกัน", next: "งวดถัดไป", cover: "คุ้มครองถึง", tax: "ลดหย่อน",
      noEnd: "ต่อเนื่อง", paidUp: "จ่ายครบแล้ว", ended: "สิ้นสุดแล้ว", per: (f: string) => `/${f}`,
    },
    action: { updated: "แก้ไขแล้ว", added: "เพิ่มกรมธรรม์แล้ว" },
  },
  en: {
    title: "Insurance",
    subtitle: "Your policies, premiums due, cover, and premiums that reduce your tax",
    kind: {
      life: "Life", health: "Health", accident: "Accident", critical_illness: "Critical illness",
      pension: "Pension", savings: "Endowment", car: "Car", home: "Home / fire", travel: "Travel", other: "Other",
    },
    frequency: { monthly: "Monthly", quarterly: "Every 3 months", semiannual: "Every 6 months", annual: "Yearly", single: "Single premium" },
    taxType: {
      none: "Not deductible", life: "Life insurance (≤ 100,000)", health: "Health insurance (≤ 25,000)",
      parents_health: "Parents' health insurance (≤ 15,000)", pension: "Pension insurance (≤ 15% of income, ≤ 200,000)",
    },
    stats: {
      yearly: "Premiums / year", perMonth: (v: string) => `About ${v}/month`,
      next: "Next premium", none: "–",
      cover: "Total life cover", coverHint: "Life, endowment and pension policies",
      tax: (year: number) => `Deductible premiums ${year}`, taxHint: "Before each type's cap · see the Tax page",
    },
    editing: (name: string) => `Edit: ${name}`,
    add: "Add a policy",
    form: {
      name: "Policy name", namePlaceholder: "e.g. AIA Health Happy", insurer: "Insurer", insurerPlaceholder: "e.g. AIA, Muang Thai Life",
      kind: "Type", premium: "Premium per payment (THB)", frequency: "Paid", sumInsured: "Sum insured (THB)",
      startDate: "First premium date", payYears: "Years of premiums", payYearsHint: "Blank = until the cover ends",
      endDate: "Cover until", endDateHint: "Blank = no end date / renews yearly",
      taxType: "Counts toward the tax deduction", taxTypeHint: "Life insurance needs 10+ years of cover · premiums due in a year fill in the Tax page",
      note: "Note", notePlaceholder: "e.g. policy number, agent", saveEdit: "Save changes", add: "Add policy",
    },
    list: {
      title: "All policies", empty: "No policies yet",
      policy: "Policy", premium: "Premium", yearly: "Per year", sumInsured: "Sum insured", next: "Next premium", cover: "Cover until", tax: "Deduction",
      noEnd: "Ongoing", paidUp: "Paid up", ended: "Ended", per: (f: string) => `/${f}`,
    },
    action: { updated: "Saved", added: "Policy added" },
  },
});
