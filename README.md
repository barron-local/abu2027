# ABU 2027 — BR / 04 FAST Simulation

แบบจำลองหุ่นยนต์ **BR / 04 FAST** (คานเดียวสไลด์หน้า–หลัง A–B + แขนคีบกล่อง Earth Block `350³ มม.`) ตามกฎ **ABU Robocon 2027 V1.1** พร้อมแมพสนามจริง `11 × 11 ม.`

> **หมายเหตุ:** โมเดลสนาม (`field.glb` / `BoxWithHole.FCStd`) **ยังไม่สมบูรณ์ 100%** อาจมีการปรับรายละเอียดเพิ่มเติมในภายหลัง

## วิธีเปิดใช้งานแบบจำลอง

1. แตกไฟล์ ZIP หรือ `git clone https://github.com/barron-local/abu2027.git`
2. ดับเบิลคลิก **`START_SIM.bat`** — ระบบจะเปิด `http://localhost:8080/field3d.html` ให้อัตโนมัติ

*(ต้องมี Python หรือ Node.js ในเครื่อง หากไม่มีสามารถดับเบิลคลิกเปิด `index.html` และ `3d.html` ได้โดยตรง)*

## ไฟล์ในโปรเจกต์

| ไฟล์ | คำอธิบาย |
| :--- | :--- |
| `field3d.html` | แบบจำลอง 3 มิติบนแมพสนามจริง 1:1 (`field.glb`) + ปุ่มคัดลอกค่าท่าทาง |
| `index.html` | แบบจำลอง 2 มิติ + กราฟ CG + ตารางเทียบ + Export MP4 |
| `3d.html` | แบบจำลอง 3 มิติ CAD + กรอบเช็กกฎ 2027 + Export MP4 |
| `field.glb` | โมเดลสนามจริง `11,000 × 11,000 มม.` (export จาก FreeCAD) |
| `BoxWithHole.FCStd` | ไฟล์ต้นฉบับสนาม 3D (สำหรับเปิดแก้ไข) |
| `START_SIM.bat` | สคริปต์เปิดเซิร์ฟเวอร์และหน้าจำลองในคลิกเดียว |

## วิธีเปิดแก้ไขไฟล์สนาม (`BoxWithHole.FCStd`)

- **FreeCAD (แนะนำ):** เปิดไฟล์ `BoxWithHole.FCStd` ได้โดยตรง (หน่วย `mm`)
- **Onshape:** นำเข้าไฟล์ `field.glb` หรือ export จาก FreeCAD เป็น `.STEP` / `.IGES` ก่อนอัปโหลดเข้า Onshape
