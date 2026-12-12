import { defineMessages } from "@/i18n";

export const googleLoginMessages = defineMessages({
  th: {
    title: "เข้าสู่ระบบด้วย Google",
    on: "เปิดใช้แล้ว", off: "ยังไม่เปิดใช้",
    intro: "ให้ผู้ใช้เข้าสู่ระบบหรือสมัครด้วยบัญชี Google · ตั้งค่าครั้งเดียวสำหรับทั้งเซิร์ฟเวอร์",
    step1: "เปิด Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → เลือก Web application",
    open: "เปิด Google Cloud Console",
    step2: "ใน Authorized redirect URIs ใส่ลิงก์นี้",
    step2Note: "ถ้าเปิดเว็บจากโดเมนอื่น (เช่น https://…) ให้เพิ่มของโดเมนนั้นด้วย",
    step3: "คัดลอก Client ID และ Client secret มาวางที่นี่",
    clientId: "Client ID", clientSecret: "Client secret",
    saved: (hint: string) => `บันทึกแล้ว ••••${hint} · ใส่ใหม่เพื่อเปลี่ยน`,
    fromEnv: "กำหนดจากเซิร์ฟเวอร์ (.env)",
    save: "บันทึก", turnOff: "ปิดการเข้าสู่ระบบด้วย Google",
    copy: "คัดลอก", copied: "คัดลอกแล้ว",
  },
  en: {
    title: "Sign in with Google",
    on: "On", off: "Off",
    intro: "Let people sign in or sign up with their Google account · set up once for the whole server",
    step1: "Open Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → Web application",
    open: "Open Google Cloud Console",
    step2: "Under Authorized redirect URIs, add this link",
    step2Note: "If people open the site from another domain (e.g. https://…), add that one too",
    step3: "Copy the Client ID and Client secret here",
    clientId: "Client ID", clientSecret: "Client secret",
    saved: (hint: string) => `Saved ••••${hint} · enter a new one to replace`,
    fromEnv: "Set on the server (.env)",
    save: "Save", turnOff: "Turn off Sign in with Google",
    copy: "Copy", copied: "Copied",
  },
});
