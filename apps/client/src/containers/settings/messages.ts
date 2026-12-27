import { defineMessages } from "@/i18n";

type Key = "sec" | "sec_secondary" | "bot" | "google_client_id" | "google_client_secret";

export const settingsMessages = defineMessages({
  th: {
    title: "ตั้งค่า", backupDownload: "ดาวน์โหลดข้อมูลสำรอง (JSON)",
    backup: {
      title: "สำรองและนำเข้าข้อมูล",
      note: "ดาวน์โหลดข้อมูลทั้งหมดเป็นไฟล์ JSON แล้วนำเข้ากลับมาได้ในบัญชีนี้หรือบัญชีอื่น",
      download: "ดาวน์โหลดข้อมูลสำรอง", file: "ไฟล์สำรอง (.json)", submit: "นำเข้า",
      replace: "ฉันเข้าใจว่าข้อมูลปัจจุบันในบัญชีนี้จะถูกแทนที่ทั้งหมด",
      replaceHint: "บัญชี บัตร รายการ การลงทุน สินเชื่อ ประกัน และแผนเกษียณ จะถูกแทนด้วยข้อมูลในไฟล์ · ดาวน์โหลดข้อมูลสำรองของตอนนี้เก็บไว้ก่อน",
      noFile: "เลือกไฟล์สำรองก่อน", tooBig: "ไฟล์ใหญ่เกิน 4 MB", notJson: "อ่านไฟล์ไม่ได้ · ต้องเป็นไฟล์ JSON ที่ดาวน์โหลดจากหน้านี้",
      confirmNeeded: "ติ๊กยืนยันว่าจะแทนที่ข้อมูลปัจจุบันก่อน",
      done: (accounts: number, txns: number, skipped: number) =>
        `นำเข้าแล้ว · ${accounts} บัญชี ${txns.toLocaleString()} รายการ${skipped ? ` · ข้าม ${skipped} รายการที่ข้อมูลไม่ครบ` : ""}`,
    },
    user: {
      title: "บัญชีผู้ใช้",
      demoNote: "นี่คือบัญชีทดลองใช้ที่ทุกคนใช้ร่วมกัน · ลองเพิ่ม แก้ไข หรือลบข้อมูลได้ตามสบาย แต่เปลี่ยนรหัสผ่านหรือลบบัญชีไม่ได้",
      guestNote: "คุณกำลังใช้งานแบบไม่สมัคร · ข้อมูลผูกกับเบราว์เซอร์นี้เท่านั้น ถ้าล้างคุกกี้หรือไม่ได้เข้าใช้ 90 วัน ข้อมูลจะหายไป",
      register: "สมัครสมาชิกเพื่อเก็บข้อมูลถาวร", username: "ชื่อผู้ใช้", admin: "แอดมิน",
      current: "รหัสผ่านปัจจุบัน", newPassword: "รหัสผ่านใหม่", confirmNew: "ยืนยันรหัสผ่านใหม่", change: "เปลี่ยนรหัสผ่าน",
      deleteTitle: "ลบบัญชีและข้อมูลทั้งหมด",
      deleteNote: "ลบบัญชี บัตร การผ่อน รายการ กองทุน และแผนเกษียณทั้งหมดอย่างถาวร กู้คืนไม่ได้ · ดาวน์โหลดข้อมูลสำรองก่อนถ้าต้องการเก็บไว้",
      password: "รหัสผ่าน", typeWord: (w: string) => `พิมพ์ "${w}" เพื่อยืนยัน`, deleteForever: "ลบบัญชีถาวร",
      email: "อีเมล", googleLinked: "เชื่อมกับ Google แล้ว", linkGoogle: "เชื่อมบัญชี Google",
      linkGoogleHint: "เข้าสู่ระบบด้วย Google ได้อีกทาง ข้อมูลยังอยู่ในบัญชีนี้",
      setPassword: "ตั้งรหัสผ่าน (ไม่บังคับ)", setPasswordHint: "ใช้เข้าสู่ระบบด้วยชื่อผู้ใช้ไม่ได้ ตอนนี้เข้าได้ด้วย Google เท่านั้น",
    },
    sources: { title: "แหล่งข้อมูล", ready: "✓ พร้อม", notSet: "ยังไม่ตั้งค่า", auto: "ราคาและอัตราดอกเบี้ยอัปเดตอัตโนมัติตามรอบเวลาที่ตั้งไว้" },
    integrations: {
      title: "เชื่อมต่อแหล่งข้อมูล (ทั้งเซิร์ฟเวอร์)",
      fromEnv: "กำหนดจากเซิร์ฟเวอร์แล้ว", saved: (hint: string) => `บันทึกแล้ว ••••${hint} · ใส่ใหม่เพื่อเปลี่ยน`, paste: "วางคีย์ที่นี่",
      save: "บันทึกคีย์",
      redirectUri: "Authorized redirect URI ที่ต้องใส่ใน Google:",
      keys: {
        sec: { label: "ก.ล.ต. — Primary key", help: "สมัครฟรีที่ api-portal.sec.or.th → สมัคร Fund Factsheet และ Fund Daily Info", remove: "ลบก.ล.ต." },
        sec_secondary: { label: "ก.ล.ต. — Secondary key (สำรอง)", help: "ไม่บังคับ · ใช้เมื่อคีย์หลักใช้ไม่ได้", remove: "ลบก.ล.ต. (สำรอง)" },
        bot: { label: "ธปท. — Token", help: "สมัครฟรีที่ portal.api.bot.or.th → Exchange Rates (ใช้ดึงอัตราแลกเปลี่ยน)", remove: "ลบธปท." },
        google_client_id: { label: "Google — Client ID (เข้าสู่ระบบด้วย Google)", help: "Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web application)", remove: "ลบ Google Client ID" },
        google_client_secret: { label: "Google — Client secret", help: "ได้มาพร้อม Client ID", remove: "ลบ Google Client secret" },
      } as Record<Key, { label: string; help: string; remove: string }>,
    },
    edgar: {
      title: "ข้อมูลหุ้นอเมริกา (SEC)", label: "ช่องทางติดต่อที่แจ้ง SEC",
      note: "SEC ให้ผู้ดึงข้อมูลอัตโนมัติแจ้งชื่อและอีเมลที่ติดต่อได้ · ค่านี้จะถูกส่งให้ SEC (sec.gov) ทุกครั้งที่เซิร์ฟเวอร์ดึงงบ · เว้นว่างแล้วบันทึกเพื่อลบ",
      save: "บันทึก", saved: "บันทึกช่องทางติดต่อแล้ว", test: "ทดสอบการเชื่อมต่อ", testOk: "เชื่อมต่อ SEC, ไฟล์ 10-K และ Yahoo ได้ครบ",
      testNote: "ลองดึงงบ ไฟล์ 10-K และราคาหุ้นอย่างละครั้ง · ผลอยู่ในประวัติการอัปเดตด้านล่างด้วย",
    },
    jobs: { title: "ประวัติการอัปเดตอัตโนมัติ" },
    institutions: {
      title: (n: number) => `ธนาคาร / สถาบันการเงิน (${n})`,
      kinds: { commercial: "ธนาคารพาณิชย์", specialized: "ธนาคารเฉพาะกิจ", digital: "ดิจิทัล", foreign: "ธนาคารต่างชาติ", other: "อื่นๆ" } as Record<string, string>,
      confirmDelete: (name: string) => `ลบ "${name}"? อัตราดอกเบี้ยของสถาบันนี้จะถูกลบด้วย`,
    },
    categories: {
      title: "หมวดหมู่รายรับ–รายจ่าย", name: "ชื่อหมวด", kind: "ประเภท", expense: "รายจ่าย", income: "รายรับ",
      show: "เปิดใช้", hide: "ซ่อน", hint: "กดที่หมวดเพื่อซ่อน/เปิดใช้ · ขอบสีเขียว = รายรับ",
    },
    action: { categoryAdded: "เพิ่มหมวดแล้ว", keysSaved: "บันทึกคีย์แล้ว" },
  },
  en: {
    title: "Settings", backupDownload: "Download backup (JSON)",
    backup: {
      title: "Backup & restore",
      note: "Download all your data as a JSON file and import it back into this account or another one.",
      download: "Download backup", file: "Backup file (.json)", submit: "Import",
      replace: "I understand this replaces all the data in this account",
      replaceHint: "Accounts, cards, transactions, investments, loans, insurance and the retirement plan are replaced by the file's · download a backup of the current data first.",
      noFile: "Choose a backup file first", tooBig: "The file is larger than 4 MB", notJson: "Couldn't read the file · it must be a JSON backup downloaded from this page",
      confirmNeeded: "Tick the box to confirm replacing the current data first",
      done: (accounts: number, txns: number, skipped: number) =>
        `Imported · ${accounts} accounts, ${txns.toLocaleString()} transactions${skipped ? ` · skipped ${skipped} incomplete rows` : ""}`,
    },
    user: {
      title: "Account",
      demoNote: "This is a shared demo account · feel free to add, edit or delete data, but its password and the account itself can't be changed.",
      guestNote: "You're using thasset without an account · your data is tied to this browser only and will be lost if you clear cookies or don't visit for 90 days.",
      register: "Sign up to keep your data", username: "Username", admin: "Admin",
      current: "Current password", newPassword: "New password", confirmNew: "Confirm new password", change: "Change password",
      deleteTitle: "Delete account and all data",
      deleteNote: "Permanently deletes all accounts, cards, installments, transactions, funds and retirement plans. This can't be undone · download a backup first if you want to keep it.",
      password: "Password", typeWord: (w: string) => `Type "${w}" to confirm`, deleteForever: "Delete account permanently",
      email: "Email", googleLinked: "Linked with Google", linkGoogle: "Link Google account",
      linkGoogleHint: "Another way to sign in · your data stays in this account",
      setPassword: "Set a password (optional)", setPasswordHint: "You can only sign in with Google right now",
    },
    sources: { title: "Data sources", ready: "✓ Ready", notSet: "Not set up", auto: "Prices and interest rates update automatically on schedule." },
    integrations: {
      title: "Data source connections (server-wide)",
      fromEnv: "Set on the server", saved: (hint: string) => `Saved ••••${hint} · enter a new one to replace`, paste: "Paste key here",
      save: "Save keys",
      redirectUri: "Authorized redirect URI to add in Google:",
      keys: {
        sec: { label: "SEC — Primary key", help: "Sign up free at api-portal.sec.or.th → subscribe to Fund Factsheet and Fund Daily Info", remove: "Remove SEC key" },
        sec_secondary: { label: "SEC — Secondary key (backup)", help: "Optional · used when the primary key doesn't work", remove: "Remove SEC backup key" },
        bot: { label: "BOT — Token", help: "Sign up free at portal.api.bot.or.th → Exchange Rates (for exchange rates)", remove: "Remove BOT token" },
        google_client_id: { label: "Google — Client ID (Sign in with Google)", help: "Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web application)", remove: "Remove Google client ID" },
        google_client_secret: { label: "Google — Client secret", help: "Comes with the client ID", remove: "Remove Google client secret" },
      },
    },
    edgar: {
      title: "US stock data (SEC)", label: "Contact given to the SEC",
      note: "The SEC asks automated clients for a name and a reachable email · this is sent to the SEC (sec.gov) with every filing the server downloads · save it empty to remove it",
      save: "Save", saved: "Contact saved", test: "Test connection", testOk: "SEC, 10-K documents and Yahoo all work",
      testNote: "Downloads one set of filings, one 10-K and one price history · the result is also in the update history below",
    },
    jobs: { title: "Automatic update history" },
    institutions: {
      title: (n: number) => `Banks / financial institutions (${n})`,
      kinds: { commercial: "Commercial bank", specialized: "Specialized bank", digital: "Digital", foreign: "Foreign bank", other: "Other" },
      confirmDelete: (name: string) => `Delete "${name}"? Its interest rates will be deleted too.`,
    },
    categories: {
      title: "Income & expense categories", name: "Category name", kind: "Type", expense: "Expense", income: "Income",
      show: "Show", hide: "Hide", hint: "Click a category to hide/show it · green border = income",
    },
    action: { categoryAdded: "Category added", keysSaved: "Keys saved" },
  },
});
