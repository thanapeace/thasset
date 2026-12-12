import { defineMessages } from "@/i18n";

export const projectionChartMessages = defineMessages({
  th: {
    aria: "ประมาณการเงินเกษียณเทียบเป้าหมาย",
    retire: "เกษียณ",
    projected: "ยอดคาดการณ์",
    target: "เป้าหมาย",
    age: (age: number) => `อายุ ${age} ปี`,
    saving: "ช่วงสะสม",
    retired: "ช่วงใช้เงิน",
    note: "มูลค่าเป็นเงินของแต่ละปี (รวมเงินเฟ้อ) · เป้าหมายแสดงถึงวันเกษียณ",
  },
  en: {
    aria: "Projected retirement savings vs target",
    retire: "Retire",
    projected: "Projected",
    target: "Target",
    age: (age: number) => `Age ${age}`,
    saving: "Saving",
    retired: "Drawdown",
    note: "Values in each year's money (including inflation) · target shown up to retirement",
  },
});
