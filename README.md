# KLANG ASSET — ระบบจัดการครุภัณฑ์หน่วยงาน

ระบบจัดการสินทรัพย์และครุภัณฑ์ภายในหน่วยงาน เชื่อมต่อฐานข้อมูลจริงบน **Google Sheets** อัตโนมัติผ่าน **Service Account (Vercel Serverless API)** เก็บภาพถ่ายสภาพอุปกรณ์บน **Google Drive** พร้อมระบบสแกน QR Code เช็คอิน-รับคืน ตรวจเช็คประจำปี และระบบป้องกันการเขียนทับข้อมูล (Overwrite Protection + Smart Merge)

## ความสามารถหลัก
- **เชื่อมต่ออัตโนมัติ & สร้างตารางให้เลย**: เพียงตั้งค่า Environment Variables ใน Vercel ระบบจะเชื่อม `GOOGLE_SHEET_ID` อัตโนมัติ และสร้างแท็บ + หัวตาราง (`Assets`, `Transactions`, `AnnualAudit_<ปีงบประมาณ>`, `_SyncMeta`) พร้อมจัดรูปแบบหัวตารางและ Freeze Row 1 ให้ทันทีเมื่อเปิดเว็บครั้งแรก
- **เก็บรูปภาพบน Google Drive**: อัปโหลดภาพถ่ายครุภัณฑ์เข้าโฟลเดอร์ Google Drive อัตโนมัติ และบันทึกเฉพาะลิงก์ลง Google Sheets
- **ระบบป้องกันการเขียนทับ (Overwrite Protection)**: ตรวจสอบเวอร์ชัน (`_SyncMeta` revision + fingerprint) ฝั่ง Server ก่อนเขียนทุกครั้ง หากพบการแก้ไขจากเครื่องอื่นจะตอบกลับ `409 Conflict` ให้ผู้ใช้เลือก **Smart Merge**, **ดึงข้อมูลล่าสุด**, หรือ **บังคับเขียนทับ**
- **สแกน QR Code & พิมพ์ป้ายสติกเกอร์**: สแกนผ่านกล้องสดหรืออัปโหลดรูปภาพ QR และพิมพ์ป้ายสติกเกอร์แบบสะอาดเฉพาะตัวป้าย
- **ตรวจเช็คประจำปี**: ติ๊กตรวจรายชิ้น แนบภาพถ่ายหลักฐาน และส่งออกรายงาน CSV (UTF-8 BOM เปิดภาษาไทยใน Excel ได้ทันที)

## การตั้งค่า Environment Variables บน Vercel (Production Auto-Connect)

ใส่ค่าต่อไปนี้ใน **Vercel Project → Settings → Environment Variables**:

| ตัวแปร | คำอธิบาย |
| --- | --- |
| `GOOGLE_SHEET_ID` | รหัส Spreadsheet ID จากลิงก์ Google Sheets |
| `GOOGLE_CLIENT_EMAIL` | อีเมลของ Google Service Account |
| `GOOGLE_PRIVATE_KEY` | Private Key ของ Service Account (วางทั้งก้อนรวม `-----BEGIN PRIVATE KEY-----`) |
| `GOOGLE_DRIVE_FOLDER_ID` | *(แนะนำ)* Folder ID ของโฟลเดอร์ Google Drive สำหรับเก็บรูปภาพครุภัณฑ์ |

> **สำคัญ:** อย่าลืมกด **Share (แชร์)** ไฟล์ Google Sheets (และโฟลเดอร์ Google Drive หากใช้ `GOOGLE_DRIVE_FOLDER_ID`) ให้กับอีเมลใน `GOOGLE_CLIENT_EMAIL` โดยกำหนดสิทธิ์เป็น **Editor**

## การติดตั้งและรันในเครื่อง (Local Development)

```bash
npm install
npm run dev
```

## การทดสอบและตรวจสอบโค้ด

```bash
npm run lint   # TypeScript typecheck (Frontend + API)
npm test       # Unit tests (assetLogic)
npm run build  # Production build
```
