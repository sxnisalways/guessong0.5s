# ทายเพลง 0.5 วิ (GuessSong 0.5s)

เกมทายเพลงสไตล์ **Retro Neo-Brutalist** สำหรับมือถือ iPad และเดสก์ท็อป รองรับ PWA โดยไม่ต้องล็อกอินและไม่ต้องใช้ API Key

## ฟีเจอร์หลัก

- **ค้นหาศิลปินไม่จำกัด (ออนไลน์):** ใช้ Apple iTunes Search API (ดึงตัวอย่างเพลง 30 วินาทีและปกอัลบั้มความละเอียด `300x300bb`) พร้อม Preset 10 ศิลปินดัง (`Tattoo Colour`, `Three Man Down`, `Polycat`, `Tilly Birds`, `Bodyslam`, `Nont Tanont`, `Bowkylion`, `Jeff Satur`, `YOASOBI`, `Taylor Swift`)
- **Vercel Serverless Proxy + Fallback:** มี `api/itunes.ts` (cache `s-maxage=3600`) และระบบ fallback ในฝั่ง client แบบ `direct fetch -> /api/itunes -> JSONP`
- **โหมดไฟล์เพลงในเครื่อง (Offline):** อัปโหลดไฟล์ `.mp3 / .m4a / .wav / .ogg` หลายไฟล์พร้อมกัน เล่นในเบราว์เซอร์ทันทีด้วย `URL.createObjectURL` และคืนหน่วยความจำอัตโนมัติ
- **ระบบตัดคลิปเสียง 0.5 วินาที:** เริ่มต้น `0.5s` ขอฟังเพิ่มได้ทีละ `+0.5s` สูงสุด `10.0s` รองรับปุ่ม Spacebar
- **3 ระดับความยาก:** ง่าย (15 เพลงแรก เริ่ม `0:00`), กลาง (ทุกเพลง เริ่ม `0:00`), ยาก (ทุกเพลง สุ่มจุดเริ่ม `4–18` วินาที)
- **ระบบคะแนน & High Score:** ตอบถูกที่ `0.5s` ได้ `100` คะแนน ลดลงขั้นละ `10` คะแนน (ต่ำสุด `10` คะแนน, ข้ามได้ `0` คะแนน) บันทึกสถิติสูงสุดแยกตามศิลปิน + ความยากใน `localStorage`
- **เสียงเอฟเฟกต์ (SFX):** สังเคราะห์ด้วย Web Audio API พร้อมปุ่มปิด/เปิดเสียงที่จดจำค่าได้
- **แชร์ผลให้เพื่อน:** สรุปผลรายเพลงพร้อมปุ่มคัดลอกลงคลิปบอร์ด (มี fallback `<textarea>`)

## คำสั่งใช้งาน

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
npm run preview
```

## การ Deploy บน Vercel

- Build Command: `npm run build`
- Output Directory: `dist`
- Optional Serverless Route: `api/itunes.ts` (ทำงานอัตโนมัติเมื่อ deploy บน Vercel)
