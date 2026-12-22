/* ============================================================================
 * BR / 04 — Single-Beam Front/Back Sliding A–B Stair-Climbing Robot Simulation
 * Scale: 1 world unit = 1 mm, +X right (robot climbs right -> left), +Y up.
 * Physics: Real-time CG, ground contact, edge collision & tipping margin check.
 * ============================================================================ */

const SVG_NS = 'http://www.w3.org/2000/svg';

// Mechanical constants (verified in mm & kg)
const MECH = {
  WHEEL_R: 40,          // Ø80 mm wheel
  WHEEL_D: 80,
  PAIR_PITCH: 160,      // A–B center-to-center (and C–D center-to-center); outer span = 240 mm <= 300 mm step!
  CHASSIS_HALF: 110,    // Main structural core width = 220 mm (clears risers on 300 mm steps)
  CHASSIS_H: 55,        // Structural deck thickness around sliding beam guide
  MAST_LEN: 360,        // Constant vertical actuator rail length (max drop = 320 mm)
  BOX_SIZE: 350,        // KFS cardboard box 350 × 350 × 350 mm
  COMPACT_SPAN: 300,    // Normal flat-ground distance between A–B mid and C–D mid
  // Mass model (kg) — ABU Robocon 2027 V1.1 real Earth Block = 0.6 kg (600 g ±20%)
  M_CHASSIS: 15.0,
  M_GRIP: 1.2,          // Side-clamping gripper arms + slide rail + pads
  M_BOX: 0.6,           // Official Earth Block 350×350×350 mm, 600 g (±20%)
  M_BEAM: 1.4,
  M_AB: 2.0,
  M_CD: 2.0,
  ABU_HEIGHT_LIMIT: 1200,   // Rule 11.7: max 1400 × 1000 × 1200 mm extended
  ABU_START_LIMIT: 700,     // Rule 11.5: max 700 × 700 × 700 mm start
  ABU_LEN_LIMIT: 1400,      // Rule 11.7
  ABU_WID_LIMIT: 1000,      // Rule 11.7
};

const SCENARIOS = {
  s1: {
    id: 's1',
    title: 'ABU 2027 / พื้นสนามขึ้น L1 (FAST)',
    subtitle: 'คีบกล่อง 350³ (600 g) หน้าบันได → ไต่ 4 ขั้น (ข้ามขั้น 1, 3) • หน่วย มม.',
    floorLabel: 'พื้นสนาม',
    steps: [
      { xMin: -950, xMax: 0,    y: 600, label: 'L1 +600', fill: '#d7f0ec', stroke: '#0f766e', isPlatform: true },
      { xMin: 0,    xMax: 300,  y: 450, label: '3',       fill: '#fde6d4', stroke: '#d97706' },
      { xMin: 300,  xMax: 600,  y: 300, label: '2',       fill: '#fbd2b4', stroke: '#d97706' },
      { xMin: 600,  xMax: 900,  y: 150, label: '1',       fill: '#f7be94', stroke: '#c2410c' },
      { xMin: 900,  xMax: 2100, y: 0,   label: '',        fill: '#f1f5f9', stroke: '#475569', isFloor: true },
    ],
    view: { xMin: -640, xMax: 1840, yMin: -130, yMax: 1240 },
    keyframes: [
      // Compact integrated Gripper Pickup right in front of Step 1!
      { xAB: 1360, yAB: 0, xCD: 1660, yCD: 0, xCh: 1510, yCh: 120, gAB: true, gCD: true, xArm: 1510, yArm: 175, xBox: 1100, yBox: 0,   clampGap: 400, dur: 0,    title: 'เตรียมคีบ Earth Block หน้าบันได • เปิด 400 มม.', note: 'ล้อทั้ง 8 ล็อกเบรกแน่น • Earth Block 350³ มม. (0.6 กก.)', beam: 'normal' },
      { xAB: 1360, yAB: 0, xCD: 1660, yCD: 0, xCh: 1510, yCh: 120, gAB: true, gCD: true, xArm: 1100, yArm: 175, xBox: 1100, yBox: 0,   clampGap: 400, dur: 0.50, title: 'ยื่นแขนคีบรางคู่คร่อมกล่องด้านหน้า', note: 'ยื่นระยะกระชับ 410 มม. (ไม่เกะกะ • CG เผื่อ > +175 มม.)', beam: 'normal' },
      { xAB: 1360, yAB: 0, xCD: 1660, yCD: 0, xCh: 1510, yCh: 120, gAB: true, gCD: true, xArm: 1100, yArm: 175, xBox: 1100, yBox: 0,   clampGap: 350, dur: 0.30, title: 'ปิดแผ่นคีบจับกล่อง (400 → 350 มม.)', note: 'จับแน่นด้านข้างโดยไม่ดัน/ลากบล็อก (ตรงกฎข้อ 3.5.3)', beam: 'normal' },
      { xAB: 1360, yAB: 0, xCD: 1660, yCD: 0, xCh: 1510, yCh: 120, gAB: true, gCD: true, xArm: 1100, yArm: 225, xBox: 1100, yBox: 225, clampGap: 350, dur: 0.40, title: 'ยกกล่องพ้นพื้น 225 มม.', note: 'สูงพ้นท้องโครงหลัก 50 มม.', beam: 'normal' },
      { xAB: 1360, yAB: 0, xCD: 1660, yCD: 0, xCh: 1510, yCh: 120, gAB: true, gCD: true, xArm: 1510, yArm: 225, xBox: 1510, yBox: 225, clampGap: 350, dur: 0.50, title: 'ดึงกล่องกลับกลางฐานเหนือโครงหลัก', note: 'ถ่ายมวลเข้ากึ่งกลางหุ่น เตรียมขึ้นบันได', beam: 'normal' },
      { xAB: 1360, yAB: 0, xCD: 1660, yCD: 0, xCh: 1510, yCh: 120, gAB: true, gCD: true, xArm: 1510, yArm: 175, xBox: 1510, yBox: 175, clampGap: 350, dur: 0.25, title: 'ล็อกกล่องกลางฐานเรียบร้อย!', note: 'แขนคีบหนีบประคองตลอดการไต่', beam: 'normal' },
      { xAB: 1050, yAB: 0, xCD: 1350, yCD: 0, xCh: 1200, yCh: 120, gAB: true, gCD: true, dur: 0.45, title: 'ขับเคลื่อนเข้าชิดขอบขั้น 1', note: 'เริ่มไต่แบบ FAST (ซ้อนแกน + ข้ามขั้น 1 และ 3)', beam: 'normal' },
      { xAB: 1050, yAB: 0,   xCD: 1350, yCD: 0,   xCh: 1400, yCh: 320, gAB: true,  gCD: true,  dur: 0.55, title: 'เลื่อนโครงถ่วงหลัง + ดันสูงพ้นขั้น 2 พร้อมกัน', note: '8 ล้อแตะพื้นทั้งหมด • ประหยัดเวลา 1 จังหวะเต็ม (+320 มม.)', beam: 'rear' },
      { xAB: 1050, yAB: 320, xCD: 1350, yCD: 0,   xCh: 1400, yCh: 320, gAB: false, gCD: true,  dur: 0.50, title: 'ยกคู่ A–B ตรงขึ้น +320 มม. (ข้ามขั้น 1)', note: 'คู่หลัง C–D ล็อกเบรกรับน้ำหนักทั้งหมด', beam: 'rear' },
      { xAB: 450,  yAB: 320, xCD: 1050, yCD: 0,   xCh: 1100, yCh: 320, gAB: false, gCD: true,  dur: 0.65, title: 'ขับคู่ C–D 300 + ยืดคานหน้า 300 พร้อมกัน', note: 'ส่งคู่ A–B กระโดดข้ามขั้น 1 ไปถึงขั้น 2 (+300 มม.) ใน 0.65 วิ', beam: 'front' },
      { xAB: 450,  yAB: 300, xCD: 1050, yCD: 0,   xCh: 1100, yCh: 320, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ A–B ลงบนขั้น 2 (+300 มม.)', note: 'ครบ 8 ล้อสัมผัสพื้น • ฐานรับน้ำหนักกว้าง 760 มม.', beam: 'front' },
      { xAB: 450,  yAB: 300, xCD: 1050, yCD: 0,   xCh: 420,  yCh: 320, gAB: true,  gCD: true,  dur: 0.75, title: 'เลื่อนโครงหลักขึ้นไปเหนือ A–B บนขั้น 2', note: 'ถ่ายมวล 15–16.5 กก. ขึ้นขั้น 2 อย่างรวดเร็ว', beam: 'rear' },
      { xAB: 450,  yAB: 300, xCD: 1050, yCD: 170, xCh: 420,  yCh: 320, gAB: true,  gCD: false, dur: 0.35, title: 'ยกคู่ C–D พ้นขั้น 1 (+170 มม.)', note: 'A–B ล็อกเบรกบนขั้น 2 (CG เผื่อไม่ล้ม ≥ +22.6 มม.)', beam: 'rear' },
      { xAB: 450,  yAB: 300, xCD: 750,  yCD: 170, xCh: 420,  yCh: 320, gAB: true,  gCD: false, dur: 0.42, title: 'ดึงคานเดียวเก็บคู่ C–D ขึ้นเหนือขั้น 1', note: 'ระยะฐานหดกลับ 600 → 300 มม.', beam: 'rear' },
      { xAB: 450,  yAB: 300, xCD: 750,  yCD: 150, xCh: 420,  yCh: 320, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ C–D ลงบนขั้น 1 (+150 มม.)', note: 'พร้อมก้าวต่อไปขั้น 3', beam: 'normal' },

      { xAB: 450,  yAB: 300, xCD: 750,  yCD: 150, xCh: 800,  yCh: 470, gAB: true,  gCD: true,  dur: 0.55, title: 'เลื่อนโครงถ่วงหลัง + ดันสูง +470 พร้อมกัน', note: 'ระยะชักเสาคู่ C–D = 320 มม. (8 ล้อแตะพื้น)', beam: 'front' },
      { xAB: 450,  yAB: 470, xCD: 750,  yCD: 150, xCh: 800,  yCh: 470, gAB: false, gCD: true,  dur: 0.35, title: 'ยกคู่ A–B พ้นขั้น 3 (+470 มม.)', note: 'เตรียมยืดคานหน้าข้ามไปขั้น 3', beam: 'front' },
      { xAB: 150,  yAB: 470, xCD: 750,  yCD: 150, xCh: 800,  yCh: 470, gAB: false, gCD: true,  dur: 0.45, title: 'ยืดคานหน้าส่ง A–B ข้ามไปขั้น 3', note: 'ฐานขยายเป็น 600 มม. ใน 0.45 วิ', beam: 'front' },
      { xAB: 150,  yAB: 450, xCD: 750,  yCD: 150, xCh: 800,  yCh: 470, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ A–B ลงบนขั้น 3 (+450 มม.)', note: 'คร่อมขั้น 1 และ 3 อย่างมั่นคง', beam: 'front' },
      { xAB: 150,  yAB: 450, xCD: 750,  yCD: 150, xCh: 120,  yCh: 470, gAB: true,  gCD: true,  dur: 0.75, title: 'เลื่อนโครงหลักขึ้นไปเหนือ A–B บนขั้น 3', note: 'พ้นผนัง L1 ด้านหน้า 10 มม.', beam: 'rear' },
      { xAB: 150,  yAB: 450, xCD: 750,  yCD: 320, xCh: 120,  yCh: 470, gAB: true,  gCD: false, dur: 0.35, title: 'ยกคู่ C–D พ้นขั้น 2 (+320 มม.)', note: 'A–B ล็อกเบรกบนขั้น 3', beam: 'rear' },
      { xAB: 150,  yAB: 450, xCD: 450,  yCD: 320, xCh: 120,  yCh: 470, gAB: true,  gCD: false, dur: 0.42, title: 'ดึงคานเก็บคู่ C–D ขึ้นเหนือขั้น 2', note: 'หดฐานกลับ 300 มม.', beam: 'rear' },
      { xAB: 150,  yAB: 450, xCD: 450,  yCD: 300, xCh: 120,  yCh: 470, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ C–D ลงบนขั้น 2 (+300 มม.)', note: 'เข้าสู่จังหวะสุดท้ายขึ้นพื้น L1', beam: 'normal' },

      { xAB: 150,  yAB: 450, xCD: 450,  yCD: 300, xCh: 500,  yCh: 620, gAB: true,  gCD: true,  dur: 0.55, title: 'เลื่อนโครงถ่วงหลัง + ดันสูง +620 พร้อมกัน', note: 'ความสูงรวมสูงสุด 1,125 มม. < เกณฑ์กฎ ABU 2027 (1,200 มม.)', beam: 'front' },
      { xAB: 150,  yAB: 620, xCD: 450,  yCD: 300, xCh: 500,  yCh: 620, gAB: false, gCD: true,  dur: 0.35, title: 'ยกคู่ A–B พ้นขอบ L1 (+620 มม.)', note: 'เตรียมส่งหน้าขึ้นพื้น L1', beam: 'front' },
      { xAB: -150, yAB: 620, xCD: 450,  yCD: 300, xCh: 500,  yCh: 620, gAB: false, gCD: true,  dur: 0.45, title: 'ยืดคานหน้าส่ง A–B ขึ้นเหนือ L1', note: 'ฐานขยายเป็น 600 มม.', beam: 'front' },
      { xAB: -150, yAB: 600, xCD: 450,  yCD: 300, xCh: 500,  yCh: 620, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ A–B ลงบนพื้น L1 (+600 มม.)', note: 'ล้อหน้าแตะพื้น L1 สำเร็จ', beam: 'front' },
      { xAB: -150, yAB: 600, xCD: 450,  yCD: 300, xCh: -180, yCh: 620, gAB: true,  gCD: true,  dur: 0.75, title: 'เลื่อนโครงหลักขึ้นไปเหนือ A–B บน L1', note: 'ถ่ายมวลทั้งหมดขึ้น L1 เรียบร้อย', beam: 'rear' },
      { xAB: -150, yAB: 600, xCD: 450,  yCD: 620, xCh: -180, yCh: 620, gAB: true,  gCD: false, dur: 0.50, title: 'ยกคู่ C–D ตรงจาก +300 → +620 (ข้ามขั้น 3!)', note: 'ไม่ต้องพักบนขั้น 3 • ประหยัดเวลาเต็ม 1 รอบ', beam: 'rear' },
      { xAB: -450, yAB: 600, xCD: -150, yCD: 620, xCh: -480, yCh: 620, gAB: true,  gCD: false, dur: 0.65, title: 'ขับคู่ A–B 300 + ดึงคาน 300 พร้อมกันขึ้น L1', note: 'คู่หลังข้ามขอบ L1 ครบทั้งชุดใน 0.65 วิ', beam: 'normal' },
      { xAB: -450, yAB: 600, xCD: -150, yCD: 600, xCh: -480, yCh: 620, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ C–D ลงบนพื้น L1 (+600 มม.)', note: 'ครบทั้ง 8 ล้อบน L1', beam: 'normal' },
      { xAB: -450, yAB: 600, xCD: -150, yCD: 600, xCh: -300, yCh: 720, gAB: true,  gCD: true,  dur: 0.40, title: 'ขึ้นถึง L1 เสร็จใน 10.8 วินาที (เร็วกว่าเพื่อน 1.3×)', note: 'พร้อมวิ่งต่อในสนาม L1 ทันที', beam: 'normal' },
    ],
  },

  s2: {
    id: 's2',
    title: 'อาชีวศึกษา / L1 ขึ้น L2 (FAST)',
    subtitle: 'คีบกล่อง 350³ → ข้ามขั้นกลาง 1 ตรงขึ้น L2 • หน่วย มม.',
    floorLabel: 'L1',
    steps: [
      { xMin: -900, xMax: 0,    y: 300, label: 'L2 +300', fill: '#d7f0ec', stroke: '#0f766e', isPlatform: true },
      { xMin: 0,    xMax: 300,  y: 150, label: '1',       fill: '#f7be94', stroke: '#c2410c' },
      { xMin: 300,  xMax: 1550, y: 0,   label: '',        fill: '#f1f5f9', stroke: '#475569', isFloor: true },
    ],
    view: { xMin: -660, xMax: 1260, yMin: -120, yMax: 900 },
    keyframes: [
      { xAB: 760, yAB: 0, xCD: 1060, yCD: 0, xCh: 910, yCh: 120, gAB: true, gCD: true, xArm: 910, yArm: 175, xBox: 500, yBox: 0,   clampGap: 400, dur: 0,    title: 'เตรียมคีบ Earth Block หน้าขั้นกลาง • เปิด 400 มม.', note: 'ล้อทั้ง 8 ล็อกเบรกบนพื้น L1', beam: 'normal' },
      { xAB: 760, yAB: 0, xCD: 1060, yCD: 0, xCh: 910, yCh: 120, gAB: true, gCD: true, xArm: 500, yArm: 175, xBox: 500, yBox: 0,   clampGap: 400, dur: 0.50, title: 'ยื่นแขนคีบรางคู่คร่อมกล่องด้านหน้า', note: 'ยื่นระยะกระชับ 410 มม.', beam: 'normal' },
      { xAB: 760, yAB: 0, xCD: 1060, yCD: 0, xCh: 910, yCh: 120, gAB: true, gCD: true, xArm: 500, yArm: 175, xBox: 500, yBox: 0,   clampGap: 350, dur: 0.30, title: 'ปิดแผ่นคีบจับกล่อง (400 → 350 มม.)', note: 'หนีบด้านข้างกล่องแน่นก่อนยก', beam: 'normal' },
      { xAB: 760, yAB: 0, xCD: 1060, yCD: 0, xCh: 910, yCh: 120, gAB: true, gCD: true, xArm: 500, yArm: 225, xBox: 500, yBox: 225, clampGap: 350, dur: 0.40, title: 'ยกกล่องพ้นพื้น 225 มม.', note: 'พ้นท้องโครงหลัก 50 มม.', beam: 'normal' },
      { xAB: 760, yAB: 0, xCD: 1060, yCD: 0, xCh: 910, yCh: 120, gAB: true, gCD: true, xArm: 910, yArm: 225, xBox: 910, yBox: 225, clampGap: 350, dur: 0.50, title: 'ดึงกล่องกลับกลางฐานเหนือโครงหลัก', note: 'พร้อมข้ามขั้น 1 ตรงขึ้น L2', beam: 'normal' },
      { xAB: 760, yAB: 0, xCD: 1060, yCD: 0, xCh: 910, yCh: 120, gAB: true, gCD: true, xArm: 910, yArm: 175, xBox: 910, yBox: 175, clampGap: 350, dur: 0.25, title: 'ล็อกกล่องกลางฐานเรียบร้อย!', note: 'เตรียมเดินหน้าขึ้น L2', beam: 'normal' },
      { xAB: 450, yAB: 0, xCD: 750,  yCD: 0, xCh: 600, yCh: 120, gAB: true, gCD: true, dur: 0.45, title: 'ขับเคลื่อนเข้าชิดขั้นกลาง L1 → L2', note: 'ใช้ระยะยืดคาน 600 มม. กระโดดข้ามขั้น 1 ตรงขึ้น L2!', beam: 'normal' },
      { xAB: 450,  yAB: 0,   xCD: 750,  yCD: 0,   xCh: 800,  yCh: 320, gAB: true,  gCD: true,  dur: 0.55, title: 'เลื่อนโครงถ่วงหลัง + ดันสูง +320 พร้อมกัน', note: '8 ล้อแตะพื้น • ระยะชักเสาคู่ C–D = 320 มม.', beam: 'rear' },
      { xAB: 450,  yAB: 320, xCD: 750,  yCD: 0,   xCh: 800,  yCh: 320, gAB: false, gCD: true,  dur: 0.50, title: 'ยกคู่ A–B ตรงขึ้น +320 มม. (ข้ามขั้น 1)', note: 'C–D ล็อกเบรกบนพื้น L1', beam: 'rear' },
      { xAB: -150, yAB: 320, xCD: 450,  yCD: 0,   xCh: 500,  yCh: 320, gAB: false, gCD: true,  dur: 0.65, title: 'ขับคู่ C–D 300 + ยืดคานหน้า 300 ตรงขึ้น L2', note: 'ข้ามขั้นกลาง 1 ไปวางเหนือ L2 ในจังหวะเดียว!', beam: 'front' },
      { xAB: -150, yAB: 300, xCD: 450,  yCD: 0,   xCh: 500,  yCh: 320, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ A–B ลงบนพื้น L2 (+300 มม.)', note: 'ครบ 8 ล้อ • ฐานกว้าง 760 มม. มั่นคงสูง', beam: 'front' },
      { xAB: -150, yAB: 300, xCD: 450,  yCD: 0,   xCh: -180, yCh: 320, gAB: true,  gCD: true,  dur: 0.75, title: 'เลื่อนโครงหลักขึ้นไปเหนือ A–B บน L2', note: 'ถ่ายมวลทั้งหมดขึ้น L2 ก่อนดึงคู่หลัง', beam: 'rear' },
      { xAB: -150, yAB: 300, xCD: 450,  yCD: 320, xCh: -180, yCh: 320, gAB: true,  gCD: false, dur: 0.50, title: 'ยกคู่ C–D ตรงขึ้น +320 มม. (ข้ามขั้น 1)', note: 'A–B ล็อกเบรกบน L2 (CG เผื่อไม่ล้ม ≥ +22.6 มม.)', beam: 'rear' },
      { xAB: -450, yAB: 300, xCD: -150, yCD: 320, xCh: -480, yCh: 320, gAB: true,  gCD: false, dur: 0.65, title: 'ขับคู่ A–B 300 + ดึงคาน 300 ตรงขึ้น L2', note: 'หดฐานกลับเป็น 300 มม. บน L2 ทันที', beam: 'normal' },
      { xAB: -450, yAB: 300, xCD: -150, yCD: 300, xCh: -480, yCh: 320, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ C–D ลงบนพื้น L2 (+300 มม.)', note: 'ครบทั้ง 8 ล้อบนระดับ L2', beam: 'normal' },
      { xAB: -450, yAB: 300, xCD: -150, yCD: 300, xCh: -300, yCh: 420, gAB: true,  gCD: true,  dur: 0.40, title: 'ขึ้นถึง L2 เสร็จใน 4.4 วินาที (เร็วกว่าเพื่อน 2.3×)', note: 'พร้อมปฏิบัติภารกิจต่อบนพื้น L2', beam: 'normal' },
    ],
  },

  s3: {
    id: 's3',
    title: 'ABU 2027 / L1 ขึ้น L2 (FAST)',
    subtitle: 'คีบกล่อง 350³ → ปีนขอบต่างระดับ 300 มม. ก้าวเดียว • หน่วย มม.',
    floorLabel: 'L1',
    steps: [
      { xMin: -900, xMax: 0,    y: 300, label: 'L2 +300', fill: '#d7f0ec', stroke: '#0f766e', isPlatform: true },
      { xMin: 0,    xMax: 1350, y: 0,   label: '',        fill: '#f1f5f9', stroke: '#475569', isFloor: true },
    ],
    view: { xMin: -660, xMax: 1020, yMin: -120, yMax: 900 },
    keyframes: [
      { xAB: 460, yAB: 0, xCD: 760, yCD: 0, xCh: 610, yCh: 120, gAB: true, gCD: true, xArm: 610, yArm: 175, xBox: 200, yBox: 0,   clampGap: 400, dur: 0,    title: 'เตรียมคีบ Earth Block หน้าขอบ L2 • เปิด 400 มม.', note: 'ล้อทั้ง 8 ล็อกเบรกบนพื้น L1', beam: 'normal' },
      { xAB: 460, yAB: 0, xCD: 760, yCD: 0, xCh: 610, yCh: 120, gAB: true, gCD: true, xArm: 200, yArm: 175, xBox: 200, yBox: 0,   clampGap: 400, dur: 0.50, title: 'ยื่นแขนคีบรางคู่คร่อมกล่องด้านหน้า', note: 'ยื่นระยะกระชับ 410 มม.', beam: 'normal' },
      { xAB: 460, yAB: 0, xCD: 760, yCD: 0, xCh: 610, yCh: 120, gAB: true, gCD: true, xArm: 200, yArm: 175, xBox: 200, yBox: 0,   clampGap: 350, dur: 0.30, title: 'ปิดแผ่นคีบจับกล่อง (400 → 350 มม.)', note: 'ล็อกแน่นทั้งซ้ายและขวา', beam: 'normal' },
      { xAB: 460, yAB: 0, xCD: 760, yCD: 0, xCh: 610, yCh: 120, gAB: true, gCD: true, xArm: 200, yArm: 225, xBox: 200, yBox: 225, clampGap: 350, dur: 0.40, title: 'ยกกล่องพ้นพื้น 225 มม.', note: 'พ้นท้องโครงหลัก 50 มม.', beam: 'normal' },
      { xAB: 460, yAB: 0, xCD: 760, yCD: 0, xCh: 610, yCh: 120, gAB: true, gCD: true, xArm: 610, yArm: 225, xBox: 610, yBox: 225, clampGap: 350, dur: 0.50, title: 'ดึงกล่องกลับกลางฐานเหนือโครงหลัก', note: 'พร้อมปีนขอบต่างระดับ L2 ก้าวเดียว', beam: 'normal' },
      { xAB: 460, yAB: 0, xCD: 760, yCD: 0, xCh: 610, yCh: 120, gAB: true, gCD: true, xArm: 610, yArm: 175, xBox: 610, yBox: 175, clampGap: 350, dur: 0.25, title: 'ล็อกกล่องกลางฐานเรียบร้อย!', note: 'เตรียมเข้าชิดขอบ L2', beam: 'normal' },
      { xAB: 150, yAB: 0, xCD: 450, yCD: 0, xCh: 300, yCh: 120, gAB: true, gCD: true, dur: 0.45, title: 'จอดชิดขอบต่างระดับ L2 (เผื่อหน้า 30 มม.)', note: 'ปีนขอบตรง 300 มม. ได้ในก้าวเดียว!', beam: 'normal' },
      { xAB: 150,  yAB: 0,   xCD: 450,  yCD: 0,   xCh: 500,  yCh: 320, gAB: true,  gCD: true,  dur: 0.55, title: 'เลื่อนโครงถ่วงหลัง + ดันสูง +320 พร้อมกัน', note: '8 ล้อแตะพื้น • CG เผื่อไม่ล้มสูงถึง +62.4 มม.', beam: 'rear' },
      { xAB: 150,  yAB: 320, xCD: 450,  yCD: 0,   xCh: 500,  yCh: 320, gAB: false, gCD: true,  dur: 0.50, title: 'ยกคู่ A–B พ้นขอบ L2 (+320 มม.)', note: 'A และ B ยกพร้อมกันบนคานเดียว', beam: 'rear' },
      { xAB: -150, yAB: 320, xCD: 150,  yCD: 0,   xCh: 200,  yCh: 320, gAB: false, gCD: true,  dur: 0.42, title: 'ขับคู่ C–D ส่ง A–B ข้ามขอบ L2 (0.42 วิ)', note: 'ฐานคงที่ 300 มม. — เร็วและมั่นคงมาก', beam: 'front' },
      { xAB: -150, yAB: 300, xCD: 150,  yCD: 0,   xCh: 200,  yCh: 320, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ A–B ลงบนพื้น L2 (+300 มม.)', note: 'ครบ 8 ล้อสัมผัสพื้นต่างระดับ 300 มม.', beam: 'front' },
      { xAB: -150, yAB: 300, xCD: 150,  yCD: 0,   xCh: -180, yCh: 320, gAB: true,  gCD: true,  dur: 0.50, title: 'เลื่อนโครงหลักขึ้นไปเหนือ A–B บน L2', note: 'คานยืดหลังรองรับคู่ C–D', beam: 'rear' },
      { xAB: -150, yAB: 300, xCD: 150,  yCD: 320, xCh: -180, yCh: 320, gAB: true,  gCD: false, dur: 0.50, title: 'ยกคู่ C–D พ้นขอบ L2 (+320 มม.)', note: 'A–B ล็อกเบรกบนพื้น L2', beam: 'rear' },
      { xAB: -450, yAB: 300, xCD: -150, yCD: 320, xCh: -480, yCh: 320, gAB: true,  gCD: false, dur: 0.42, title: 'ขับคู่ A–B ดึง C–D ขึ้นเหนือ L2 (0.42 วิ)', note: 'ฐานคงที่ 300 มม. ข้ามขอบตรงได้เร็วที่สุด', beam: 'normal' },
      { xAB: -450, yAB: 300, xCD: -150, yCD: 300, xCh: -480, yCh: 320, gAB: true,  gCD: true,  dur: 0.18, title: 'วางคู่ C–D ลงบนพื้น L2 (+300 มม.)', note: 'ครบทั้ง 8 ล้อบน L2', beam: 'normal' },
      { xAB: -450, yAB: 300, xCD: -150, yCD: 300, xCh: -300, yCh: 420, gAB: true,  gCD: true,  dur: 0.40, title: 'ขึ้นถึง L2 เสร็จใน 3.7 วินาที (เร็วกว่าเพื่อน 2.6×)', note: 'พร้อมวิ่งต่อทันที', beam: 'normal' },
    ],
  },
};

// DOM References
const el = {
  title: document.getElementById('sceneTitle'),
  subtitle: document.getElementById('sceneSubtitle'),
  tabs: Array.from(document.querySelectorAll('[role="tab"]')),
  simPanel: document.getElementById('simPanel'),
  comparePanel: document.getElementById('comparePanel'),
  simSvg: document.getElementById('simSvg'),
  topSvg: document.getElementById('topSvg'),
  beamModeChip: document.getElementById('beamModeChip'),
  stabilityChip: document.getElementById('stabilityChip'),
  bottomLeftNote: document.getElementById('bottomLeftNote'),
  valGroundedPairs: document.getElementById('valGroundedPairs'),
  valWheelCount: document.getElementById('valWheelCount'),
  valBeamExt: document.getElementById('valBeamExt'),
  valSpan: document.getElementById('valSpan'),
  valTotalH: document.getElementById('valTotalH'),
  valMargin: document.getElementById('valMargin'),
  valClearance: document.getElementById('valClearance'),
  valSpeeds: document.getElementById('valSpeeds'),
  valMassStroke: document.getElementById('valMassStroke'),
  timelineSlider: document.getElementById('timelineSlider'),
  timelineTicks: document.getElementById('timelineTicks'),
  phaseTitle: document.getElementById('phaseTitle'),
  phaseNote: document.getElementById('phaseNote'),
  timeReadout: document.getElementById('timeReadout'),
  btnPrev: document.getElementById('btnPrev'),
  btnPlay: document.getElementById('btnPlay'),
  btnNext: document.getElementById('btnNext'),
  btnReset: document.getElementById('btnReset'),
  speedBtns: Array.from(document.querySelectorAll('.speed-btn')),
  chkBox: document.getElementById('chkBox'),
  chkVectors: document.getElementById('chkVectors'),
  btnExportScene: document.getElementById('btnExportScene'),
  btnExportAll: document.getElementById('btnExportAll'),
  exportBanner: document.getElementById('exportBanner'),
  exportStatusText: document.getElementById('exportStatusText'),
  exportPct: document.getElementById('exportPct'),
  exportProgressFill: document.getElementById('exportProgressFill'),
  btnExportCancel: document.getElementById('btnExportCancel'),
  auditSummary: document.getElementById('auditSummary'),
};

// App state
const state = {
  sceneId: 's1',
  time: 0,
  playing: true,
  speed: 1,
  showBox: true,
  showVectors: true,
  lastTs: null,
};

function makeSvg(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, v);
  }
  if (parent) parent.appendChild(node);
  return node;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function stairSurfaceY(steps, x) {
  for (const s of steps) {
    if (x <= s.xMax) return s.y;
  }
  return 0;
}

function computeTotalDuration(scene) {
  return scene.keyframes.slice(1).reduce((acc, k) => acc + k.dur, 0);
}

function getSegmentStarts(scene) {
  const starts = [0];
  let sum = 0;
  for (let i = 1; i < scene.keyframes.length; i++) {
    sum += scene.keyframes[i].dur;
    starts.push(sum);
  }
  return starts;
}

function samplePose(scene, time) {
  const kfs = scene.keyframes;
  const starts = getSegmentStarts(scene);
  const total = starts[starts.length - 1];
  const clamped = Math.max(0, Math.min(total, time));

  if (clamped >= total) {
    const last = kfs[kfs.length - 1];
    return {
      ...last,
      xArm: last.xArm !== undefined ? last.xArm : last.xCh,
      yArm: last.yArm !== undefined ? last.yArm : last.yCh + MECH.CHASSIS_H,
      xBox: last.xBox !== undefined ? last.xBox : last.xCh,
      yBox: last.yBox !== undefined ? last.yBox : last.yCh + MECH.CHASSIS_H,
      clampGap: last.clampGap !== undefined ? last.clampGap : 350,
      segIdx: kfs.length - 1,
      t: 1,
      total,
    };
  }

  let i = 0;
  while (i < kfs.length - 2 && clamped >= starts[i + 1]) i++;
  const segDur = kfs[i + 1].dur;
  const rawT = segDur > 0 ? (clamped - starts[i]) / segDur : 1;
  const e = easeInOutCubic(rawT);
  const a = kfs[i];
  const b = kfs[i + 1];
  const lerp = (p, q) => p + (q - p) * e;
  const xCh = lerp(a.xCh, b.xCh);
  const yCh = lerp(a.yCh, b.yCh);
  const gArmA = a.xArm !== undefined ? a.xArm : a.xCh;
  const gArmB = b.xArm !== undefined ? b.xArm : b.xCh;
  const gyArmA = a.yArm !== undefined ? a.yArm : a.yCh + MECH.CHASSIS_H;
  const gyArmB = b.yArm !== undefined ? b.yArm : b.yCh + MECH.CHASSIS_H;
  const gBoxA = a.xBox !== undefined ? a.xBox : a.xCh;
  const gBoxB = b.xBox !== undefined ? b.xBox : b.xCh;
  const gyBoxA = a.yBox !== undefined ? a.yBox : a.yCh + MECH.CHASSIS_H;
  const gyBoxB = b.yBox !== undefined ? b.yBox : b.yCh + MECH.CHASSIS_H;
  const gapA = a.clampGap !== undefined ? a.clampGap : 350;
  const gapB = b.clampGap !== undefined ? b.clampGap : 350;

  return {
    xAB: lerp(a.xAB, b.xAB),
    yAB: lerp(a.yAB, b.yAB),
    xCD: lerp(a.xCD, b.xCD),
    yCD: lerp(a.yCD, b.yCD),
    xCh,
    yCh,
    xArm: lerp(gArmA, gArmB),
    yArm: lerp(gyArmA, gyArmB),
    xBox: lerp(gBoxA, gBoxB),
    yBox: lerp(gyBoxA, gyBoxB),
    clampGap: lerp(gapA, gapB),
    gAB: a.gAB && b.gAB,
    gCD: a.gCD && b.gCD,
    title: b.title,
    note: b.note,
    beam: b.beam,
    segIdx: i + 1,
    t: rawT,
    total,
  };
}

function computePhysics(scene, pose, showBox) {
  const isGripScene = scene.id === 'grip';
  const hasBox = showBox || isGripScene;
  const hasGrip = showBox || isGripScene;
  const mCh = MECH.M_CHASSIS;
  const mGrip = hasGrip ? MECH.M_GRIP : 0;
  const mBox = hasBox ? MECH.M_BOX : 0;
  const mTot = mCh + mGrip + mBox + MECH.M_BEAM + MECH.M_AB + MECH.M_CD;
  const xBeamMid = (pose.xAB + pose.xCD) / 2;
  const xCG = (
    mCh * pose.xCh +
    mGrip * ((pose.xCh + pose.xArm) / 2) +
    mBox * pose.xBox +
    MECH.M_BEAM * xBeamMid +
    MECH.M_AB * pose.xAB +
    MECH.M_CD * pose.xCD
  ) / mTot;

  // Vertical CG estimate for realistic visualization
  const yCG = (
    mCh * (pose.yCh + 30) +
    mGrip * (pose.yArm + 110) +
    mBox * (pose.yBox + MECH.BOX_SIZE / 2) +
    MECH.M_BEAM * (pose.yCh + 20) +
    MECH.M_AB * (pose.yAB + 40) +
    MECH.M_CD * (pose.yCD + 40)
  ) / mTot;

  const wheels = [
    { id: 'A', x: pose.xAB - MECH.PAIR_PITCH / 2, y: pose.yAB, g: pose.gAB },
    { id: 'B', x: pose.xAB + MECH.PAIR_PITCH / 2, y: pose.yAB, g: pose.gAB },
    { id: 'C', x: pose.xCD - MECH.PAIR_PITCH / 2, y: pose.yCD, g: pose.gCD },
    { id: 'D', x: pose.xCD + MECH.PAIR_PITCH / 2, y: pose.yCD, g: pose.gCD },
  ];

  const grounded = wheels.filter((w) => w.g);
  const minX = Math.min(...grounded.map((w) => w.x));
  const maxX = Math.max(...grounded.map((w) => w.x));
  const margin = Math.min(xCG - minX, maxX - xCG);

  // Clearance of lifted wheel pair over tallest floor beneath it
  const lifted = wheels.filter((w) => !w.g);
  let liftClearance = null;
  if (lifted.length > 0) {
    let minClr = Infinity;
    for (const w of lifted) {
      let floorUnder = 0;
      for (let dx = -MECH.WHEEL_R; dx <= MECH.WHEEL_R; dx += 5) {
        floorUnder = Math.max(floorUnder, stairSurfaceY(scene.steps, w.x + dx));
      }
      minClr = Math.min(minClr, w.y - floorUnder);
    }
    liftClearance = minClr;
  }

  // Signed beam extension relative to main chassis center
  // Positive = front beam extends ahead of chassis (left, -X direction in world)
  // Negative = rear beam trails behind chassis (right, +X direction in world)
  const frontReach = pose.xCh - pose.xAB; // > 150 means extended forward
  const rearReach = pose.xCD - pose.xCh;  // > 150 means trailing backward
  const beamShift = Math.round((frontReach - rearReach) / 2);
  const span = Math.round(pose.xCD - pose.xAB);

  // Max top height relative to world y = 0
  const abMastTop = pose.yAB + MECH.WHEEL_R + MECH.MAST_LEN;
  const cdMastTop = pose.yCD + MECH.WHEEL_R + MECH.MAST_LEN;
  const boxTop = showBox ? pose.yCh + MECH.CHASSIS_H + MECH.BOX_SIZE : pose.yCh + MECH.CHASSIS_H;
  const totalTopY = Math.max(abMastTop, cdMastTop, boxTop);
  const maxDrop = Math.max(pose.yCh - pose.yAB, pose.yCh - pose.yCD);

  return {
    mTot,
    xCG,
    yCG,
    wheels,
    grounded,
    minX,
    maxX,
    margin,
    liftClearance,
    beamShift,
    span,
    totalTopY,
    maxDrop,
  };
}

// Convert world (mm, +Y up) -> SVG viewBox coordinates
function makeProj(scene) {
  const vb = scene.view;
  const W = 1100;
  const H = 540;
  const sx = W / (vb.xMax - vb.xMin);
  const sy = H / (vb.yMax - vb.yMin);
  const s = Math.min(sx, sy);
  const worldW = vb.xMax - vb.xMin;
  const worldH = vb.yMax - vb.yMin;
  const offX = (W - worldW * s) / 2;
  const offY = (H - worldH * s) / 2;
  return {
    s,
    x: (wx) => offX + (wx - vb.xMin) * s,
    y: (wy) => offY + (vb.yMax - wy) * s,
  };
}

function renderSideView(scene, pose, phys) {
  const svg = el.simSvg;
  svg.innerHTML = '';
  const p = makeProj(scene);

  // Defs for crisp hatches & arrows
  const defs = makeSvg('defs', {}, svg);
  const pat = makeSvg('pattern', {
    id: 'railHatch',
    width: '6',
    height: '6',
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  }, defs);
  makeSvg('line', { x1: '0', y1: '0', x2: '0', y2: '6', stroke: '#cbd5e1', 'stroke-width': '2' }, pat);

  // Ground / Stairs
  const groundGroup = makeSvg('g', {}, svg);
  const floorBottom = -120;
  for (const st of scene.steps) {
    const x1 = p.x(st.xMin);
    const x2 = p.x(st.xMax);
    const yTop = p.y(st.y);
    const yBot = p.y(floorBottom);

    if (st.isFloor) {
      makeSvg('rect', {
        x: x1, y: yTop, width: x2 - x1, height: yBot - yTop,
        fill: st.fill, stroke: 'none',
      }, groundGroup);
      makeSvg('line', {
        x1: x1, y1: yTop, x2: x2, y2: yTop,
        stroke: st.stroke, 'stroke-width': '2.5',
      }, groundGroup);
      makeSvg('text', {
        x: p.x(st.xMin + (st.xMax - st.xMin) * 0.48),
        y: yTop + 26,
        fill: '#475569',
        'font-size': '13',
        'font-weight': '600',
        'text-anchor': 'middle',
      }, groundGroup).textContent = scene.floorLabel;
    } else {
      makeSvg('rect', {
        x: x1, y: yTop, width: x2 - x1, height: yBot - yTop,
        fill: st.fill, stroke: st.stroke, 'stroke-width': '1.8',
      }, groundGroup);

      if (st.isPlatform) {
        makeSvg('text', {
          x: p.x(st.xMax - 190),
          y: yTop + 34,
          fill: '#0f766e',
          'font-size': '18',
          'font-weight': '700',
          'text-anchor': 'middle',
        }, groundGroup).textContent = st.label;
      } else {
        makeSvg('text', {
          x: (x1 + x2) / 2,
          y: yTop + Math.min(48, (yBot - yTop) * 0.42),
          fill: '#9a3412',
          'font-size': '16',
          'font-weight': '700',
          'text-anchor': 'middle',
        }, groundGroup).textContent = st.label;
      }
    }
  }

  // Subtle dimension annotations on stairs (for reference clarity)
  if (state.showVectors) {
    const dimG = makeSvg('g', { opacity: '0.8' }, svg);
    const firstRise = scene.steps[scene.steps.length - 2];
    const rx = p.x(firstRise.xMax);
    makeSvg('text', {
      x: rx + 10,
      y: p.y(firstRise.y / 2) + 4,
      fill: '#64748b',
      'font-size': '11',
      'font-family': 'IBM Plex Mono, monospace',
    }, dimG).textContent = `${firstRise.y} มม.`;

    if (!scene.steps.some((s) => s.xMax === 300) && scene.id === 's3') {
      // already shown
    } else {
      const midStep = scene.steps[scene.steps.length - 2];
      makeSvg('text', {
        x: p.x((midStep.xMin + midStep.xMax) / 2),
        y: p.y(0) + 22,
        fill: '#64748b',
        'font-size': '11',
        'font-family': 'IBM Plex Mono, monospace',
        'text-anchor': 'middle',
      }, dimG).textContent = '← 300 →';
    }
  }

  // Ground support span bar (teal line under grounded wheels)
  if (state.showVectors) {
    const supY = p.y(stairSurfaceY(scene.steps, (phys.minX + phys.maxX) / 2));
    // Draw support bar at the level of each grounded pair
    if (pose.gAB) {
      makeSvg('line', {
        x1: p.x(pose.xAB - MECH.PAIR_PITCH / 2 - 22),
        y1: p.y(pose.yAB) + 3,
        x2: p.x(pose.xAB + MECH.PAIR_PITCH / 2 + 22),
        y2: p.y(pose.yAB) + 3,
        stroke: '#0d9488',
        'stroke-width': '5',
        'stroke-linecap': 'round',
        opacity: '0.7',
      }, svg);
    }
    if (pose.gCD) {
      makeSvg('line', {
        x1: p.x(pose.xCD - MECH.PAIR_PITCH / 2 - 22),
        y1: p.y(pose.yCD) + 3,
        x2: p.x(pose.xCD + MECH.PAIR_PITCH / 2 + 22),
        y2: p.y(pose.yCD) + 3,
        stroke: '#0d9488',
        'stroke-width': '5',
        'stroke-linecap': 'round',
        opacity: '0.7',
      }, svg);
    }
    void supY;
  }

  // === ROBOT ASSEMBLY ===
  const robotG = makeSvg('g', {}, svg);

  // 1. Single Telescoping Horizontal Beam (stout 2-stage aluminum profile, ZERO noodle stretch!)
  const beamL = Math.min(pose.xAB - 90, pose.xCh - MECH.CHASSIS_HALF);
  const beamR = Math.max(pose.xCD + 90, pose.xCh + MECH.CHASSIS_HALF);
  const beamYTop = pose.yCh + 44;
  const beamH = 38;

  // Inner sliding beam rail (stout profile spanning A–B to C–D)
  makeSvg('rect', {
    x: p.x(beamL),
    y: p.y(beamYTop),
    width: (beamR - beamL) * p.s,
    height: beamH * p.s,
    rx: 5,
    fill: '#cbd5e1',
    stroke: '#1e293b',
    'stroke-width': '2',
  }, robotG);

  // Active linear rail groove inside the single beam
  const railColor = (pose.beam === 'front' || pose.beam === 'rear') ? '#f97316' : '#0d9488';
  makeSvg('rect', {
    x: p.x(beamL + 8),
    y: p.y(beamYTop - 13),
    width: Math.max(0, (beamR - beamL - 16) * p.s),
    height: 12 * p.s,
    rx: 2,
    fill: railColor,
    opacity: '0.9',
  }, robotG);

  // Direction label arrow cleanly below beam so it never overlaps the 350×350 box
  if (state.showVectors && pose.beam !== 'normal') {
    const arrowY = p.y(pose.yCh - 18);
    const axCenter = p.x((pose.xAB + pose.xCD) / 2);
    const arrowTxt = pose.beam === 'front' ? '◀ ยืดคานหน้า (A–B)' : 'ดึงคาน / ถ่ายมวล ▶';
    const pillW = 128;
    makeSvg('rect', {
      x: axCenter - pillW / 2,
      y: arrowY - 12,
      width: pillW,
      height: 17,
      rx: 8.5,
      fill: '#fff7ed',
      stroke: '#fdba74',
      'stroke-width': '1',
    }, robotG);
    makeSvg('text', {
      x: axCenter,
      y: arrowY,
      fill: '#c2410c',
      'font-size': '10.5',
      'font-weight': '700',
      'text-anchor': 'middle',
    }, robotG).textContent = arrowTxt;
  }

  // 2. Vertical Telescoping Actuators & Wheel Bogie Yokes
  function drawBogie(labelLeft, labelRight, xMid, yWheelBot, grounded, isFrontAB) {
    const xL = xMid - MECH.PAIR_PITCH / 2;
    const xR = xMid + MECH.PAIR_PITCH / 2;
    const axleY = yWheelBot + MECH.WHEEL_R;
    const mastBot = axleY;
    const mastTop = axleY + MECH.MAST_LEN;
    const accent = grounded ? '#0f766e' : '#ea580c';
    const wheelFill = grounded ? '#1e293b' : '#c2410c';

    // Two vertical columns (constant 360 mm physical rail length!)
    for (const wx of [xL, xR]) {
      const colW = 18;
      makeSvg('rect', {
        x: p.x(wx - colW / 2),
        y: p.y(mastTop),
        width: colW * p.s,
        height: (mastTop - mastBot) * p.s,
        rx: 2,
        fill: 'url(#railHatch)',
        stroke: accent,
        'stroke-width': grounded ? '1.8' : '2.2',
      }, robotG);

      // Guide block collar riding on the single beam
      makeSvg('rect', {
        x: p.x(wx - 17),
        y: p.y(pose.yCh + 54),
        width: 34 * p.s,
        height: 48 * p.s,
        rx: 3,
        fill: '#334155',
        stroke: '#0f172a',
        'stroke-width': '1.2',
      }, robotG);
    }

    // Shared horizontal yoke bar tying A–B (or C–D) together as ONE carriage!
    makeSvg('rect', {
      x: p.x(xL - 12),
      y: p.y(axleY + 11),
      width: (MECH.PAIR_PITCH + 24) * p.s,
      height: 22 * p.s,
      rx: 4,
      fill: isFrontAB ? '#0f766e' : '#475569',
      stroke: '#0f172a',
      'stroke-width': '1.4',
      opacity: '0.94',
    }, robotG);

    // Label tag placed right on the bogie crossbar so the sliding chassis never covers it
    makeSvg('rect', {
      x: p.x(xMid - 42),
      y: p.y(axleY + 38),
      width: 84 * p.s,
      height: 24 * p.s,
      rx: 4,
      fill: accent,
    }, robotG);
    makeSvg('text', {
      x: p.x(xMid),
      y: p.y(axleY + 21),
      fill: '#ffffff',
      'font-size': '9.5',
      'font-weight': '700',
      'font-family': 'IBM Plex Mono, monospace',
      'text-anchor': 'middle',
    }, robotG).textContent = isFrontAB ? 'A–B เดียว' : 'C–D หลัง';

    // Wheels
    for (const [lbl, wx] of [[labelLeft, xL], [labelRight, xR]]) {
      const cx = p.x(wx);
      const cy = p.y(axleY);
      const rr = MECH.WHEEL_R * p.s;

      makeSvg('circle', {
        cx, cy, r: rr,
        fill: wheelFill,
        stroke: '#0f172a',
        'stroke-width': '1.6',
      }, robotG);
      makeSvg('circle', {
        cx, cy, r: rr * 0.56,
        fill: '#cbd5e1',
        stroke: '#334155',
        'stroke-width': '1',
      }, robotG);
      makeSvg('circle', { cx, cy, r: rr * 0.2, fill: accent }, robotG);

      // Column letter label above mast top
      makeSvg('text', {
        x: cx,
        y: p.y(mastTop) - 7,
        fill: grounded ? '#0f172a' : '#ea580c',
        'font-size': '13.5',
        'font-weight': '700',
        'font-family': 'IBM Plex Mono, monospace',
        'text-anchor': 'middle',
      }, robotG).textContent = lbl;
    }
  }

  // Draw rear C–D and front A–B bogies
  drawBogie('C', 'D', pose.xCD, pose.yCD, pose.gCD, false);
  drawBogie('A', 'B', pose.xAB, pose.yAB, pose.gAB, true);

  // 3. Main Chassis Housing (heavy steel core sliding along the single beam!)
  const chL = pose.xCh - MECH.CHASSIS_HALF;
  const chW = MECH.CHASSIS_HALF * 2;
  makeSvg('rect', {
    x: p.x(chL),
    y: p.y(pose.yCh + MECH.CHASSIS_H),
    width: chW * p.s,
    height: MECH.CHASSIS_H * p.s,
    rx: 6,
    fill: '#1e293b',
    stroke: '#0f172a',
    'stroke-width': '1.8',
  }, robotG);

  // Chassis label + battery strip
  makeSvg('rect', {
    x: p.x(pose.xCh - 58),
    y: p.y(pose.yCh + 38),
    width: 116 * p.s,
    height: 20 * p.s,
    rx: 3,
    fill: '#0f766e',
  }, robotG);
  makeSvg('text', {
    x: p.x(pose.xCh),
    y: p.y(pose.yCh + 23),
    fill: '#f8fafc',
    'font-size': '9.5',
    'font-weight': '600',
    'text-anchor': 'middle',
  }, robotG).textContent = 'โครงหลัก + แบต (15 กก.)';

  // 4. Side-Clamping Box Gripper Arm + KFS Box (350 × 350 × 350 mm)
  if (state.showBox || scene.id === 'grip') {
    const deckY = pose.yCh + MECH.CHASSIS_H;
    const armY = pose.yArm;
    const armX = pose.xArm;
    const bx = pose.xBox - MECH.BOX_SIZE / 2;
    const byTop = pose.yBox + MECH.BOX_SIZE;
    const railLeft = Math.min(pose.xCh - 62, armX - 110);
    const railRight = Math.max(pose.xCh + 62, armX + 110);
    const clamped = pose.clampGap <= 355;

    // Twin vertical lift brackets anchored solidly to the main chassis deck
    for (const dx of [-62, 62]) {
      makeSvg('rect', {
        x: p.x(pose.xCh + dx - 8),
        y: p.y(Math.max(armY + 135, deckY + 115)),
        width: 16 * p.s,
        height: (Math.max(armY + 135, deckY + 115) - deckY) * p.s,
        rx: 2,
        fill: '#475569',
        stroke: '#0f172a',
        'stroke-width': '1.2',
      }, robotG);
    }

    // KFS Cardboard Box (350 × 350 × 350 mm)
    makeSvg('rect', {
      x: p.x(bx),
      y: p.y(byTop),
      width: MECH.BOX_SIZE * p.s,
      height: MECH.BOX_SIZE * p.s,
      rx: 4,
      fill: '#f3c288',
      stroke: '#b45309',
      'stroke-width': '2',
      opacity: '0.94',
    }, robotG);
    makeSvg('rect', {
      x: p.x(pose.xBox - 22),
      y: p.y(byTop),
      width: 44 * p.s,
      height: 55 * p.s,
      fill: '#fde68a',
      opacity: '0.9',
    }, robotG);
    makeSvg('text', {
      x: p.x(pose.xBox),
      y: p.y(pose.yBox + MECH.BOX_SIZE * 0.45),
      fill: '#78350f',
      'font-size': '13',
      'font-weight': '700',
      'font-family': 'IBM Plex Mono, monospace',
      'text-anchor': 'middle',
    }, robotG).textContent = '350 × 350';
    makeSvg('text', {
      x: p.x(pose.xBox),
      y: p.y(pose.yBox + MECH.BOX_SIZE * 0.30),
      fill: '#92400e',
      'font-size': '10.5',
      'font-weight': '600',
      'text-anchor': 'middle',
    }, robotG).textContent = 'Earth Block 0.6 กก.';

    // Horizontal telescopic gripper slide rail (runs from main chassis to armX!)
    makeSvg('rect', {
      x: p.x(railLeft),
      y: p.y(armY + 126),
      width: Math.max(0, (railRight - railLeft) * p.s),
      height: 20 * p.s,
      rx: 3,
      fill: '#64748b',
      stroke: '#0f172a',
      'stroke-width': '1.4',
    }, robotG);
    makeSvg('rect', {
      x: p.x(railLeft + 6),
      y: p.y(armY + 120),
      width: Math.max(0, (railRight - railLeft - 12) * p.s),
      height: 7 * p.s,
      rx: 2,
      fill: '#99f6e4',
      opacity: '0.9',
    }, robotG);

    // Side-clamping gripper jaws (visible on near side gripping the box!)
    const padColor = clamped ? '#0f766e' : '#ea580c';
    const armHalfSpan = Math.min(182, pose.clampGap / 2 + 8);
    // Side clamp bar plate (squeezing across the front/side face of box)
    makeSvg('rect', {
      x: p.x(armX - 150),
      y: p.y(armY + 165),
      width: 300 * p.s,
      height: 92 * p.s,
      rx: 6,
      fill: 'rgba(15, 118, 110, 0.16)',
      stroke: padColor,
      'stroke-width': '2.4',
    }, robotG);
    // Vertical grip cheek pads on left & right edges of box (showing real clamping!)
    for (const sgn of [-1, 1]) {
      const px = armX + sgn * armHalfSpan;
      makeSvg('rect', {
        x: p.x(px - 10),
        y: p.y(armY + 178),
        width: 20 * p.s,
        height: 120 * p.s,
        rx: 3,
        fill: padColor,
        stroke: '#0f172a',
        'stroke-width': '1.2',
      }, robotG);
    }
    // Small pill showing clamp status
    const gripBadgeW = 92;
    const gripBadgeX = p.x(armX) - gripBadgeW / 2;
    const gripBadgeY = p.y(armY + 118) - 10;
    makeSvg('rect', {
      x: gripBadgeX,
      y: gripBadgeY,
      width: gripBadgeW,
      height: 19,
      rx: 9.5,
      fill: clamped ? '#0f766e' : '#ea580c',
    }, robotG);
    makeSvg('text', {
      x: p.x(armX),
      y: gripBadgeY + 13,
      fill: '#ffffff',
      'font-size': '10',
      'font-weight': '700',
      'font-family': 'IBM Plex Mono, monospace',
      'text-anchor': 'middle',
    }, robotG).textContent = clamped ? 'แขนคีบ • ล็อก' : `เปิด ${Math.round(pose.clampGap)}`;
  }

  // 5. Real-time Center of Mass (CG) plumb line & safety zone
  if (state.showVectors) {
    const cgX = p.x(phys.xCG);
    const cgY = p.y(phys.yCG);
    const refFloor = stairSurfaceY(scene.steps, phys.xCG);
    const floorPy = p.y(refFloor);
    const safe = phys.margin >= 15;
    const cgColor = safe ? '#0d9488' : '#dc2626';

    makeSvg('line', {
      x1: cgX, y1: cgY, x2: cgX, y2: floorPy,
      stroke: cgColor,
      'stroke-width': '2',
      'stroke-dasharray': '5 4',
    }, svg);

    // CG Crosshair badge
    makeSvg('circle', {
      cx: cgX, cy: cgY, r: 9,
      fill: '#ffffff', stroke: cgColor, 'stroke-width': '2.5',
    }, svg);
    makeSvg('line', { x1: cgX - 5, y1: cgY, x2: cgX + 5, y2: cgY, stroke: cgColor, 'stroke-width': '2' }, svg);
    makeSvg('line', { x1: cgX, y1: cgY - 5, x2: cgX, y2: cgY + 5, stroke: cgColor, 'stroke-width': '2' }, svg);

    makeSvg('text', {
      x: cgX + 13,
      y: cgY + 4,
      fill: cgColor,
      'font-size': '11.5',
      'font-weight': '700',
      'font-family': 'IBM Plex Mono, monospace',
    }, svg).textContent = 'CG';

    // Margin triangle at base
    makeSvg('polygon', {
      points: `${cgX},${floorPy} ${cgX - 5},${floorPy + 9} ${cgX + 5},${floorPy + 9}`,
      fill: cgColor,
    }, svg);
  }
}

// Top-down footprint diagram (mirrors BR/02 & BR/03 right panel!)
function renderTopView(pose, phys, sceneId = state.sceneId) {
  const svg = el.topSvg;
  svg.innerHTML = '';

  const armExt = Math.abs(pose.xArm - pose.xCh) > 90;
  const cx = armExt ? 190 : 160;
  const cy = 96;
  const scale = armExt ? 0.20 : 0.27;
  const midWorld = armExt ? (pose.xCD + pose.xBox) / 2 : (pose.xAB + pose.xCD) / 2;
  const tx = (wx) => cx + (wx - midWorld) * scale;
  const isGrip = sceneId === 'grip';

  const halfW = 74; // chassis rail visual half-width (represents 600mm wide base)

  // Outer ghost frame
  makeSvg('rect', {
    x: tx(pose.xAB - 100),
    y: cy - halfW + 12,
    width: (pose.xCD - pose.xAB + 200) * scale,
    height: (halfW - 12) * 2,
    rx: 8,
    fill: '#f8fafc',
    stroke: '#cbd5e1',
    'stroke-dasharray': '4 3',
  }, svg);

  // Support polygon connecting grounded wheels
  const gLeft = phys.minX;
  const gRight = phys.maxX;
  makeSvg('rect', {
    x: tx(gLeft),
    y: cy - halfW + 22,
    width: Math.max(8, (gRight - gLeft) * scale),
    height: (halfW - 22) * 2,
    rx: 4,
    fill: '#ccfbf1',
    stroke: '#0d9488',
    'stroke-width': '1.4',
    opacity: '0.75',
  }, svg);

  // Two side rails of the single sliding beam
  const beamL = Math.min(pose.xAB - 95, pose.xCh - MECH.CHASSIS_HALF);
  const beamR = Math.max(pose.xCD + 95, pose.xCh + MECH.CHASSIS_HALF);
  for (const sy of [cy - 34, cy + 34]) {
    makeSvg('rect', {
      x: tx(beamL),
      y: sy - 4,
      width: (beamR - beamL) * scale,
      height: 8,
      rx: 3,
      fill: '#334155',
    }, svg);
  }

  // Optional 350×350 box + Side-Clamping Gripper Arms in Top View (matches BR/03!)
  if (state.showBox || isGrip) {
    const bw = MECH.BOX_SIZE * scale;
    const armX = tx(pose.xArm);
    const chX = tx(pose.xCh);
    const boxX = tx(pose.xBox);
    const clamped = pose.clampGap <= 355;
    const padHalf = (pose.clampGap / 2) * scale;
    const railL = Math.min(chX - 24, armX - bw / 2 - 4);
    const railR = Math.max(chX + 24, armX + bw / 2 + 4);

    // Parallel gripper slide rails (top & bottom sides)
    for (const sgn of [-1, 1]) {
      makeSvg('rect', {
        x: railL,
        y: cy + sgn * (padHalf + 6) - 3,
        width: Math.max(0, railR - railL),
        height: 6,
        rx: 2,
        fill: '#94a3b8',
        opacity: '0.85',
      }, svg);
    }

    // Cardboard box 350×350
    makeSvg('rect', {
      x: boxX - bw / 2,
      y: cy - bw / 2,
      width: bw,
      height: bw,
      rx: 3,
      fill: '#fde68a',
      stroke: '#b45309',
      'stroke-width': '1.5',
      opacity: '0.78',
    }, svg);

    // Side clamping arms (left/right jaws gripping top & bottom edges of box!)
    for (const sgn of [-1, 1]) {
      makeSvg('rect', {
        x: armX - bw * 0.44,
        y: cy + sgn * (padHalf + 3) - 4,
        width: bw * 0.88,
        height: 8,
        rx: 2,
        fill: clamped ? '#0f766e' : '#ea580c',
        stroke: '#0f172a',
        'stroke-width': '1',
      }, svg);
    }
  }

  // Wheels A, B, C, D (left & right = 8 wheels)
  for (const w of phys.wheels) {
    const x = tx(w.x);
    const fill = w.g ? '#0d9488' : '#f97316';
    const stroke = w.g ? '#115e59' : '#9a3412';
    for (const wy of [cy - 48, cy + 48]) {
      makeSvg('rect', {
        x: x - 11, y: wy - 6, width: 22, height: 12,
        rx: 3, fill, stroke, 'stroke-width': '1.4',
      }, svg);
    }
    makeSvg('text', {
      x, y: cy - 60,
      fill: w.g ? '#0f172a' : '#ea580c',
      'font-size': '11',
      'font-weight': '700',
      'font-family': 'IBM Plex Mono, monospace',
      'text-anchor': 'middle',
    }, svg).textContent = w.id;
  }

  // Live CG crosshair
  const cgX = tx(phys.xCG);
  const safe = phys.margin >= 15;
  const cgCol = safe ? '#0f172a' : '#dc2626';
  makeSvg('circle', { cx: cgX, cy, r: 7, fill: '#fff', stroke: cgCol, 'stroke-width': '2' }, svg);
  makeSvg('line', { x1: cgX - 4, y1: cy, x2: cgX + 4, y2: cy, stroke: cgCol, 'stroke-width': '1.8' }, svg);
  makeSvg('line', { x1: cgX, y1: cy - 4, x2: cgX, y2: cy + 4, stroke: cgCol, 'stroke-width': '1.8' }, svg);
  makeSvg('text', {
    x: cgX, y: cy + 19,
    fill: cgCol,
    'font-size': '9.5',
    'font-weight': '700',
    'font-family': 'IBM Plex Mono, monospace',
    'text-anchor': 'middle',
  }, svg).textContent = 'CG';

  // Direction indicator
  makeSvg('text', {
    x: 10, y: 175,
    fill: '#64748b',
    'font-size': '10',
  }, svg).textContent = '← ด้านหน้า (A–B)';
  makeSvg('text', {
    x: 310, y: 175,
    fill: '#64748b',
    'font-size': '10',
    'text-anchor': 'end',
  }, svg).textContent = 'ด้านหลัง (C–D) →';
}

function updateUI() {
  if (state.sceneId === 'compare') return;
  const scene = SCENARIOS[state.sceneId];
  const pose = samplePose(scene, state.time);
  const phys = computePhysics(scene, pose, state.showBox);

  renderSideView(scene, pose, phys);
  renderTopView(pose, phys, scene.id);

  // Header & phase copy
  el.title.textContent = scene.title;
  el.subtitle.textContent = scene.subtitle;
  el.phaseTitle.textContent = pose.title;
  el.phaseNote.textContent = pose.note;

  // Timeline
  const pct = pose.total > 0 ? Math.round((state.time / pose.total) * 1000) : 0;
  el.timelineSlider.value = pct;
  el.timeReadout.textContent = `เวลาจำลอง ${state.time.toFixed(1)} / ${pose.total.toFixed(1)} วินาที`;

  // Grounded wheel readouts
  const gPairs = [];
  if (pose.gAB) gPairs.push('A + B');
  if (pose.gCD) gPairs.push('C + D');
  el.valGroundedPairs.textContent = gPairs.join(' + ');
  el.valWheelCount.textContent = `${phys.grounded.length * 2} / 8`;
  el.bottomLeftNote.textContent = phys.grounded.length === 4
    ? 'ล้อทั้ง 8 แตะพื้น'
    : `รับน้ำหนักด้วยคู่ ${gPairs.join(' + ')} (4 ล้อ)`;

  // Beam shift & span
  const shiftStr = phys.beamShift > 8
    ? `หน้า +${phys.beamShift} มม.`
    : phys.beamShift < -8
      ? `หลัง ${Math.abs(phys.beamShift)} มม.`
      : 'กลาง 0 มม.';
  el.valBeamExt.textContent = shiftStr;
  el.valBeamExt.className = `mono-val ${Math.abs(phys.beamShift) > 8 ? 'accent-orange' : ''}`;
  el.valSpan.textContent = `${phys.span} มม.`;

  el.beamModeChip.textContent = pose.beam === 'front'
    ? 'กำลังยืดคานหน้า A–B'
    : pose.beam === 'rear'
      ? 'กำลังเลื่อนโครง / เก็บคานหลัง'
      : 'ฐานปกติ 300 มม.';
  el.beamModeChip.className = `pill-chip ${pose.beam !== 'normal' ? 'pill-chip--extending' : ''}`;

  // Height & CG Margin
  el.valTotalH.textContent = `${Math.round(phys.totalTopY)} มม.`;
  el.valMargin.textContent = `${phys.margin >= 0 ? '+' : ''}${phys.margin.toFixed(1)} มม.`;
  const safe = phys.margin >= 15;
  el.valMargin.className = `mono-val ${safe ? 'accent-teal' : 'accent-danger'}`;
  el.stabilityChip.textContent = safe
    ? `CG สมดุล • เผื่อไม่ล้ม +${phys.margin.toFixed(0)} มม.`
    : `คำเตือน CG ใกล้ขอบ (${phys.margin.toFixed(1)} มม.)`;
  el.stabilityChip.className = `pill-chip ${safe ? 'pill-chip--safe' : 'pill-chip--warn'}`;

  const starts = getSegmentStarts(scene);
  const segIdx = Math.max(1, pose.segIdx);
  const a = scene.keyframes[segIdx - 1];
  const b = scene.keyframes[segIdx];
  const dur = b && b.dur > 0 ? b.dur : 1;
  // Instantaneous derivative of cubic ease-in-out: 6*t*(1-t)
  const easeDeriv = 6 * pose.t * (1 - pose.t);
  const vBeam = Math.max(
    Math.abs((b.xCh - b.xAB) - (a.xCh - a.xAB)),
    Math.abs((b.xCD - b.xAB) - (a.xCD - a.xAB))
  ) / dur * easeDeriv;
  const vLift = Math.max(
    Math.abs(b.yAB - a.yAB),
    Math.abs(b.yCD - a.yCD),
    Math.abs(b.yCh - a.yCh)
  ) / dur * easeDeriv;
  const vDrive = (pose.gAB && Math.abs(b.xAB - a.xAB) > 0)
    ? Math.abs(b.xAB - a.xAB) / dur * easeDeriv
    : (pose.gCD ? Math.abs(b.xCD - a.xCD) / dur * easeDeriv : 0);
  void starts;

  el.valClearance.textContent = phys.liftClearance !== null
    ? `${Math.max(0, phys.liftClearance).toFixed(0)} มม.`
    : 'แตะพื้นทั้งหมด';
  el.valSpeeds.textContent = `${Math.round(vBeam)} / ${Math.round(vLift)} / ${Math.round(vDrive)}`;
  el.valMassStroke.textContent = `${phys.mTot.toFixed(1)} กก. • ชัก ${Math.round(phys.maxDrop)} มม.`;
}

function renderTicks(scene) {
  const starts = getSegmentStarts(scene);
  const total = starts[starts.length - 1];
  el.timelineTicks.innerHTML = '';
  for (let i = 1; i < starts.length - 1; i++) {
    const tick = document.createElement('div');
    tick.className = 'timeline-tick';
    tick.style.left = `${(starts[i] / total) * 100}%`;
    el.timelineTicks.appendChild(tick);
  }
}

function selectTab(sceneId, focusTab = false) {
  state.sceneId = sceneId;
  for (const tab of el.tabs) {
    const active = tab.dataset.scene === sceneId;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focusTab) tab.focus();
  }

  if (sceneId === 'compare') {
    el.simPanel.hidden = 'until-found';
    el.comparePanel.hidden = false;
    el.comparePanel.tabIndex = 0;
    el.title.textContent = 'เปรียบเทียบกลไก BR / 02–03 vs BR / 04 FAST';
    el.subtitle.textContent = 'กฎ ABU 2027 V1.1 • เริ่ม ≤700³ • ยืด ≤1400×1000×1200 มม. • Earth Block 0.6 กก.';
    runSelfAudit();
  } else {
    el.comparePanel.hidden = 'until-found';
    el.simPanel.hidden = false;
    el.simPanel.setAttribute('aria-labelledby', `tab-${sceneId}`);
    state.time = 0;
    state.lastTs = null;
    renderTicks(SCENARIOS[sceneId]);
    updateUI();
  }
}

function runSelfAudit() {
  el.auditSummary.innerHTML = '';
  for (const scene of Object.values(SCENARIOS)) {
    let minMarginNoBox = Infinity;
    let minMarginBox = Infinity;
    let maxSpan = 0;
    let maxDrop = 0;
    let ok = true;
    const total = computeTotalDuration(scene);

    for (let t = 0; t <= total; t += 0.05) {
      const pose = samplePose(scene, t);
      const p0 = computePhysics(scene, pose, false);
      const p1 = computePhysics(scene, pose, true);
      minMarginNoBox = Math.min(minMarginNoBox, p0.margin);
      minMarginBox = Math.min(minMarginBox, p1.margin);
      maxSpan = Math.max(maxSpan, p0.span);
      maxDrop = Math.max(maxDrop, p0.maxDrop);

      if (p0.margin < 15 || p1.margin < 15) ok = false;
      for (const w of p0.wheels) {
        if (!w.g) {
          let floor = 0;
          for (let dx = -MECH.WHEEL_R; dx <= MECH.WHEEL_R; dx += 5) {
            floor = Math.max(floor, stairSurfaceY(scene.steps, w.x + dx));
          }
          if (w.y < floor - 1) ok = false;
        }
      }
    }

    const card = document.createElement('div');
    card.className = 'audit-card';
    card.innerHTML = `
      <strong>${scene.title}</strong>
      <div>เวลารวม: <code>${total.toFixed(1)} วินาที</code> • ชักเสา: <code>${Math.round(maxDrop)} มม.</code></div>
      <div>เผื่อไม่ล้ม (ไม่มีกล่อง): <code>+${minMarginNoBox.toFixed(1)} มม.</code></div>
      <div>เผื่อไม่ล้ม (มีกล่อง 0.6 กก. + แขนคีบ): <code>+${minMarginBox.toFixed(1)} มม.</code></div>
      <span class="audit-badge ${ok ? '' : 'audit-badge--fail'}">${ok ? 'PASS • เร็วสุด & ฟิสิกส์ผ่าน' : 'CHECK'}</span>
    `;
    el.auditSummary.appendChild(card);
  }
}

function setPlaying(playing) {
  state.playing = playing;
  el.btnPlay.textContent = playing ? 'หยุด' : 'เล่น';
  el.btnPlay.setAttribute('aria-label', playing ? 'หยุดชั่วคราว' : 'เล่นต่อ');
  if (playing) state.lastTs = null;
}

function jumpStep(delta) {
  const scene = SCENARIOS[state.sceneId];
  if (!scene) return;
  const starts = getSegmentStarts(scene);
  let idx = 0;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] <= state.time + 0.05) idx = i;
  }
  const nextIdx = Math.max(0, Math.min(starts.length - 1, idx + delta));
  state.time = starts[nextIdx];
  updateUI();
}

// Event Listeners
el.tabs.forEach((tab, idx) => {
  tab.addEventListener('click', () => selectTab(tab.dataset.scene));
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectTab(el.tabs[(idx + 1) % el.tabs.length].dataset.scene, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectTab(el.tabs[(idx - 1 + el.tabs.length) % el.tabs.length].dataset.scene, true);
    }
  });
});

el.btnPlay.addEventListener('click', () => {
  const scene = SCENARIOS[state.sceneId];
  if (scene && state.time >= computeTotalDuration(scene) - 0.02) {
    state.time = 0;
  }
  setPlaying(!state.playing);
});

el.btnPrev.addEventListener('click', () => { setPlaying(false); jumpStep(-1); });
el.btnNext.addEventListener('click', () => { setPlaying(false); jumpStep(1); });
el.btnReset.addEventListener('click', () => { state.time = 0; state.lastTs = null; updateUI(); });

el.timelineSlider.addEventListener('input', () => {
  const scene = SCENARIOS[state.sceneId];
  if (!scene) return;
  setPlaying(false);
  state.time = (Number(el.timelineSlider.value) / 1000) * computeTotalDuration(scene);
  updateUI();
});

el.speedBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.speed = Number(btn.dataset.speed);
    el.speedBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

el.chkBox.addEventListener('change', () => {
  state.showBox = el.chkBox.checked;
  updateUI();
});

el.chkVectors.addEventListener('change', () => {
  state.showVectors = el.chkVectors.checked;
  updateUI();
});

// Animation Loop
function tick(ts) {
  if (state.playing && state.sceneId !== 'compare') {
    if (state.lastTs !== null) {
      const dt = Math.min(0.08, (ts - state.lastTs) / 1000);
      const scene = SCENARIOS[state.sceneId];
      const total = computeTotalDuration(scene);
      state.time += dt * state.speed;
      if (state.time >= total) {
        state.time = total;
        setPlaying(false);
      }
      updateUI();
    }
    state.lastTs = ts;
  }
  requestAnimationFrame(tick);
}

// Initialize respecting prefers-reduced-motion
const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (prefersReduced) {
  setPlaying(false);
}

// ============================================================================
// Client-Side 1280×720 HD MP4 Video Export (zero dependencies, works on file://)
// ============================================================================
let exportAbort = false;
let isExporting = false;

function pickVideoMime() {
  const candidates = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  if (typeof MediaRecorder === 'undefined') return null;
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  return null;
}

function svgToDataUrl(svgEl, width, height) {
  const clone = svgEl.cloneNode(true);
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const style = document.createElementNS(SVG_NS, 'style');
  style.textContent = "text { font-family: 'IBM Plex Sans Thai', 'Segoe UI', Tahoma, sans-serif; }";
  clone.insertBefore(style, clone.firstChild);
  const xml = new XMLSerializer().serializeToString(clone);
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function renderExportFrame(ctx, scene, t, totalCombined, elapsedCombined) {
  const W = 1280;
  const H = 720;
  const pose = samplePose(scene, t);
  const phys = computePhysics(scene, pose, state.showBox);

  // Update live DOM SVGs first so serializer captures exact pose
  renderSideView(scene, pose, phys);
  renderTopView(pose, phys, scene.id);

  // Rasterize both SVGs concurrently
  const [sideImg, topImg] = await Promise.all([
    loadImage(svgToDataUrl(el.simSvg, 868, 426)),
    loadImage(svgToDataUrl(el.topSvg, 278, 160)),
  ]);

  // White clean slide canvas
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Top Header
  ctx.fillStyle = '#0f172a';
  ctx.font = "700 30px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
  ctx.textAlign = 'left';
  ctx.fillText(scene.title, 38, 48);

  ctx.fillStyle = '#64748b';
  ctx.font = "400 15px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
  ctx.fillText(scene.subtitle, 38, 72);

  ctx.fillStyle = '#0f766e';
  ctx.font = "700 20px 'IBM Plex Mono', monospace";
  ctx.textAlign = 'right';
  ctx.fillText('BR / 04 FAST', W - 38, 46);

  ctx.fillStyle = '#64748b';
  ctx.font = "400 13px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
  ctx.fillText('คานเดียว A–B • เร็วสุด & ปลอดภัยจริง', W - 38, 68);

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(38, 86);
  ctx.lineTo(W - 38, 86);
  ctx.stroke();

  // Left Canvas Card
  drawRoundedRect(ctx, 38, 102, 874, 486, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Status pills inside canvas top
  const beamLabel = pose.beam === 'front'
    ? 'กำลังยืดคานหน้า A–B'
    : pose.beam === 'rear'
      ? 'กำลังเลื่อนโครง / เก็บคานหลัง'
      : 'ฐานปกติ 300 มม.';
  drawRoundedRect(ctx, 54, 114, 198, 26, 13);
  ctx.fillStyle = pose.beam !== 'normal' ? '#ffedd5' : '#f1f5f9';
  ctx.fill();
  ctx.fillStyle = pose.beam !== 'normal' ? '#9a3412' : '#334155';
  ctx.font = "600 12.5px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
  ctx.textAlign = 'center';
  ctx.fillText(beamLabel, 153, 131);

  const safe = phys.margin >= 15;
  drawRoundedRect(ctx, 684, 114, 212, 26, 13);
  ctx.fillStyle = safe ? '#d7f0ec' : '#fee2e2';
  ctx.fill();
  ctx.fillStyle = safe ? '#115e59' : '#dc2626';
  ctx.fillText(
    safe ? `CG สมดุล • เผื่อ +${phys.margin.toFixed(0)} มม.` : `คำเตือน CG (${phys.margin.toFixed(1)} มม.)`,
    790,
    131
  );

  // Side-view SVG
  ctx.drawImage(sideImg, 41, 146, 868, 426);

  // Right Telemetry Panel
  drawRoundedRect(ctx, 932, 102, 310, 486, 14);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = "700 15px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
  ctx.fillText('ล้อที่ยังรับน้ำหนัก', 948, 130);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748b';
  ctx.font = "500 11.5px 'IBM Plex Mono', monospace";
  ctx.fillText('TOP VIEW', 1226, 130);

  // Top-down card
  drawRoundedRect(ctx, 948, 142, 278, 174, 10);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();
  ctx.drawImage(topImg, 948, 149, 278, 160);

  // Telemetry rows
  const gPairs = [];
  if (pose.gAB) gPairs.push('A + B');
  if (pose.gCD) gPairs.push('C + D');
  const frontReach = pose.xCh - pose.xAB;
  const rearReach = pose.xCD - pose.xCh;
  const beamShift = Math.round((frontReach - rearReach) / 2);
  const shiftStr = beamShift > 8 ? `หน้า +${beamShift} มม.` : beamShift < -8 ? `หลัง ${Math.abs(beamShift)} มม.` : 'กลาง 0 มม.';

  const rows = [
    ['คู่ล้อที่แตะพื้น', gPairs.join(' + '), '#0f766e'],
    ['จำนวนล้อแตะพื้น', `${phys.grounded.length * 2} / 8`, '#0f172a'],
    ['ระยะยืดคานหน้า–หลัง', shiftStr, Math.abs(beamShift) > 8 ? '#ea580c' : '#0f172a'],
    ['ระยะฐานล้อ (A–B ↔ C–D)', `${phys.span} มม.`, '#0f172a'],
    ['ความสูงรวม', `${Math.round(phys.totalTopY)} มม.`, '#0f172a'],
    ['ระยะเผื่อไม่ล้ม (CG)', `${phys.margin >= 0 ? '+' : ''}${phys.margin.toFixed(1)} มม.`, safe ? '#0f766e' : '#dc2626'],
    ['ระยะยกพ้นขอบ', phys.liftClearance !== null ? `${Math.max(0, phys.liftClearance).toFixed(0)} มม.` : 'แตะพื้นทั้งหมด', '#0f172a'],
    ['มวลรวม / ชักเสา', `${phys.mTot.toFixed(1)} กก. • ${Math.round(phys.maxDrop)} มม.`, '#475569'],
  ];

  let ry = 352;
  rows.forEach(([k, v, color], idx) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = "400 13px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
    ctx.fillText(k, 948, ry);

    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.font = "700 13px 'IBM Plex Mono', 'IBM Plex Sans Thai', monospace";
    ctx.fillText(v, 1226, ry);

    if (idx < rows.length - 1) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(948, ry + 10);
      ctx.lineTo(1226, ry + 10);
      ctx.stroke();
    }
    ry += 29;
  });

  // Bottom Navy Progress Bar (echoes friend's BR/02 & BR/03 slides!)
  const barY = 612;
  const barW = W - 76;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(38, barY, barW, 5);
  const progress = Math.max(0, Math.min(1, pose.total > 0 ? t / pose.total : 0));
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(38, barY, barW * progress, 5);

  // Caption & Timestamp
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = "700 22px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
  ctx.fillText(pose.title, 38, 650);

  ctx.fillStyle = '#64748b';
  ctx.font = "400 13.5px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
  ctx.fillText(pose.note, 38, 676);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = "600 15px 'IBM Plex Mono', 'IBM Plex Sans Thai', monospace";
  ctx.fillText(`เวลาจำลอง ${t.toFixed(1)} / ${pose.total.toFixed(1)} วินาที`, W - 38, 650);

  ctx.fillStyle = '#94a3b8';
  ctx.font = "400 12px 'IBM Plex Sans Thai', 'Segoe UI', sans-serif";
  const footerNote = totalCombined > pose.total + 0.1
    ? `คลิปรวมทุกฉาก (${elapsedCombined.toFixed(1)} / ${totalCombined.toFixed(1)} วิ) • ล้อ Ø80 มม.`
    : 'ภาพจำลอง 2D มาตราส่วนจริง (มม.) • ล้อ Ø80 มม.';
  ctx.fillText(footerNote, W - 38, 676);
}

async function exportVideo(sceneIds) {
  if (isExporting) return;
  const picked = pickVideoMime();
  if (!picked) {
    alert('เบราว์เซอร์นี้ไม่รองรับการบันทึกวิดีโอผ่าน MediaRecorder กรุณาใช้ Chrome หรือ Edge เวอร์ชันล่าสุด');
    return;
  }

  isExporting = true;
  exportAbort = false;
  const prevPlaying = state.playing;
  const prevScene = state.sceneId;
  const prevTime = state.time;

  setPlaying(false);
  el.btnExportScene.disabled = true;
  el.btnExportAll.disabled = true;
  el.exportBanner.hidden = false;
  el.exportProgressFill.style.width = '0%';
  el.exportPct.textContent = '0%';
  el.exportStatusText.textContent = picked.ext === 'mp4'
    ? 'กำลังบันทึกวิดีโอ MP4 (1280×720)...'
    : 'เบราว์เซอร์ไม่รองรับ MP4 โดยตรง — กำลังบันทึกเป็น WebM (1280×720)...';

  // Ensure fonts are ready before recording text onto canvas
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  const holdSec = 0.6;
  const segments = sceneIds.map((id) => ({
    scene: SCENARIOS[id],
    dur: computeTotalDuration(SCENARIOS[id]),
  }));
  const totalCombined = segments.reduce((acc, s) => acc + s.dur + holdSec, 0);

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType: picked.mime,
    videoBitsPerSecond: 4_500_000,
  });
  const chunks = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  try {
    // Paint first frame before starting recorder so frame 0 is never blank
    await renderExportFrame(ctx, segments[0].scene, 0, totalCombined, 0);
    recorder.start(100);

    let elapsedBase = 0;
    for (const seg of segments) {
      if (exportAbort) break;
      const segTotal = seg.dur + holdSec;
      const startWall = performance.now();

      while (!exportAbort) {
        const wallElapsed = (performance.now() - startWall) / 1000;
        const localT = Math.min(seg.dur, wallElapsed);
        const globalT = Math.min(totalCombined, elapsedBase + wallElapsed);
        await renderExportFrame(ctx, seg.scene, localT, totalCombined, globalT);

        const pct = Math.min(100, Math.round((globalT / totalCombined) * 100));
        el.exportPct.textContent = `${pct}%`;
        el.exportProgressFill.style.width = `${pct}%`;

        if (wallElapsed >= segTotal) break;
        await new Promise((r) => setTimeout(r, 24));
      }
      elapsedBase += segTotal;
    }

    recorder.stop();
    await stopPromise;

    if (!exportAbort && chunks.length > 0) {
      const blob = new Blob(chunks, { type: picked.mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const fileLabel = sceneIds.length === 1 ? `BR04-FAST-${sceneIds[0]}` : 'BR04-FAST-all-scenes';
      a.href = url;
      a.download = `${fileLabel}.${picked.ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      el.exportStatusText.textContent = `ดาวน์โหลดเสร็จสิ้น: ${fileLabel}.${picked.ext}`;
    } else {
      el.exportStatusText.textContent = 'ยกเลิกการส่งออกแล้ว';
    }
  } catch (err) {
    console.error('Export failed:', err);
    el.exportStatusText.textContent = 'เกิดข้อผิดพลาดระหว่างสร้างวิดีโอ';
    if (recorder.state !== 'inactive') recorder.stop();
  } finally {
    // Restore original scene & time
    isExporting = false;
    el.btnExportScene.disabled = false;
    el.btnExportAll.disabled = false;
    if (prevScene !== 'compare') {
      state.sceneId = prevScene;
      state.time = prevTime;
      updateUI();
    }
    if (prevPlaying && !exportAbort) setPlaying(true);
    setTimeout(() => {
      if (!isExporting) el.exportBanner.hidden = true;
    }, 3000);
  }
}

el.btnExportScene.addEventListener('click', () => {
  if (state.sceneId === 'compare') {
    exportVideo(['s1']);
  } else {
    exportVideo([state.sceneId]);
  }
});

el.btnExportAll.addEventListener('click', () => exportVideo(['s1', 's2', 's3']));
el.btnExportCancel.addEventListener('click', () => {
  exportAbort = true;
});

selectTab('s1');
requestAnimationFrame(tick);
