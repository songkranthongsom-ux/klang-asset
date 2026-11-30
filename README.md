# KLANG ASSET — ระบบจัดการครุภัณฑ์หน่วยงาน

ระบบจัดการสินทรัพย์และครุภัณฑ์ภายในหน่วยงาน เชื่อมต่อฐานข้อมูลจริงบน **Google Sheets** เก็บภาพถ่ายสภาพอุปกรณ์บน **Google Drive** พร้อมระบบสแกน QR Code เช็คอิน-รับคืน ตรวจเช็คประจำปี และระบบป้องกันการเขียนทับข้อมูล (Overwrite Protection + Smart Merge)

## ความสามารถหลัก
- **ฐานข้อมูลกลางบน Google Sheets**: สร้างหรือเชื่อมต่อสเปรดชีตเดิม รองรับ Dynamic Tab Mapping และเขียนข้อมูลแบบ `RAW` เพื่อป้องกัน Formula Injection
- **เก็บรูปภาพบน Google Drive**: อัปโหลดภาพถ่ายครุภัณฑ์เข้าโฟลเดอร์ `KlangAsset_Photos` บน Google Drive อัตโนมัติ และบันทึกเฉพาะลิงก์ลง Google Sheets
- **ระบบป้องกันการเขียนทับ (Overwrite Protection)**: ตรวจสอบเวอร์ชัน (`_SyncMeta` revision + fingerprint) ก่อนซิงค์ทุกครั้ง หากพบการแก้ไขจากเครื่องอื่นจะเปิดหน้าต่างเลือก **Smart Merge**, **ดึงข้อมูลล่าสุด**, หรือ **บังคับเขียนทับ**
- **สแกน QR Code & พิมพ์ป้ายสติกเกอร์**: สแกนผ่านกล้องสดหรืออัปโหลดรูปภาพ QR และพิมพ์ป้ายสติกเกอร์แบบสะอาดเฉพาะตัวป้าย
- **ตรวจเช็คประจำปี**: ติ๊กตรวจรายชิ้น แนบภาพถ่ายหลักฐาน และส่งออกรายงาน CSV (UTF-8 BOM เปิดภาษาไทยใน Excel ได้ทันที)

## การติดตั้งและรันในเครื่อง (Local Development)

```bash
npm install
npm run dev
```

## การทดสอบและตรวจสอบโค้ด

```bash
npm run lint   # TypeScript typecheck
npm test       # Unit tests (assetLogic)
npm run build  # Production build
```

## การตั้งค่าก่อนใช้งานจริงบน Production (Vercel)
1. **เปิดใช้งาน API ใน Google Cloud Console** (โปรเจกต์เดียวกับ `firebase-applet-config.json`):
   - เปิด **Google Sheets API**
   - เปิด **Google Drive API**
2. **เพิ่มโดเมน Vercel ใน Firebase Authentication**:
   - ไปที่ Firebase Console → **Authentication** → **Settings** → **Authorized domains**
   - กด **Add domain** แล้วเพิ่มโดเมนของเว็บที่ Deploy บน Vercel (เช่น `klang-asset.vercel.app`) เพื่อให้ปุ่ม **Sign in with Google** ทำงานได้
3. **OAuth Consent Screen**:
   - เพิ่ม Scope `https://www.googleapis.com/auth/spreadsheets` และ `https://www.googleapis.com/auth/drive.file` และเพิ่มอีเมลเจ้าหน้าที่ใน Test users (หรือ Publish app ในองค์กร)
