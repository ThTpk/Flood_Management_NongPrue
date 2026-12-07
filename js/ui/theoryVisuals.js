/**
 * theoryVisuals.js
 * วาดแผนภาพและกราฟ SVG คมชัดประกอบครบทั้ง 6 ทฤษฎีบนหน้า theory.html
 * อ้างอิงสมการจริงของ อบต.หนองปรือ อ.บางพลี จ.สมุทรปราการ
 */

import { adjustCnForAmc, computeScsCnRunoff } from '../models/hydrology.js?v=20261207np6viz';

const FONT = 'Sarabun, sans-serif';

const FALLBACK_AHP = [
  { name_th: 'ระยะห่างจากลำน้ำ/คลอง', weight: 0.2541 },
  { name_th: 'ความลาดชันและแอ่งลุ่มต่ำ', weight: 0.2209 },
  { name_th: 'การใช้ประโยชน์ที่ดิน (LULC)', weight: 0.1681 },
  { name_th: 'ดัชนีความชื้นภูมิประเทศ (TWI)', weight: 0.1383 },
  { name_th: 'ความหนาแน่นทางน้ำ', weight: 0.0856 },
  { name_th: 'ปริมาณฝนรายวัน', weight: 0.0725 },
  { name_th: 'ชนิดดินอุทกวิทยา (HSG D)', weight: 0.0605 }
];

function renderViz1ScsCn() {
  const x0 = 48;
  const y0 = 186;
  const gw = 330;
  const gh = 152;
  const maxVal = 250;
  const px = (p) => x0 + (p / maxVal) * gw;
  const py = (q) => y0 - (q / maxVal) * gh;

  const amcList = [
    { key: 'AMC_I', label: `AMC I (ดินแห้ง CN=${adjustCnForAmc(89, 'AMC_I').toFixed(1)})`, color: '#d97706', dash: '5,3' },
    { key: 'AMC_II', label: 'AMC II (ชื้นปกติ CN=89)', color: '#0284c7', dash: '' },
    { key: 'AMC_III', label: `AMC III (อิ่มน้ำ CN=${adjustCnForAmc(89, 'AMC_III').toFixed(1)})`, color: '#dc2626', dash: '' }
  ];

  const polylines = amcList.map((m) => {
    const pts = [];
    for (let p = 0; p <= maxVal; p += 10) {
      const q = computeScsCnRunoff(p, 89, 0, m.key).runoffMm;
      pts.push(`${px(p).toFixed(1)},${py(q).toFixed(1)}`);
    }
    return `<polyline fill="none" stroke="${m.color}" stroke-width="2.4" ${m.dash ? `stroke-dasharray="${m.dash}"` : ''} points="${pts.join(' ')}" />`;
  }).join('');

  const xSample = px(160.1);
  const yQ2 = py(127.75);
  const yQ3 = py(144.81);
  const xIaEnd = px(6.28);

  return `
    <svg class="theory-viz-svg" viewBox="0 0 600 220" role="img" aria-label="กราฟเทียบปริมาณฝน P กับน้ำท่า Q ตามทฤษฎี SCS-CN (AMC I, II, III)">
      <rect x="0" y="0" width="600" height="220" rx="8" fill="#f8fafc" />
      <text x="16" y="20" font-family="${FONT}" font-size="12" font-weight="700" fill="#0c4a6e">แผนภาพที่ 1: เส้นโค้งฝนสะสม P vs น้ำท่าสุทธิ Q (ม.1 คลองหนองงูเห่า CN_II = 89)</text>

      <!-- Grid & Axes -->
      <g stroke="#cbd5e1" stroke-width="0.8">
        <line x1="${x0}" y1="${py(0)}" x2="${px(250)}" y2="${py(0)}" stroke="#475569" stroke-width="1.3" />
        <line x1="${x0}" y1="${py(250)}" x2="${x0}" y2="${py(0)}" stroke="#475569" stroke-width="1.3" />
        <line x1="${x0}" y1="${py(50)}" x2="${px(250)}" y2="${py(50)}" stroke-dasharray="2,3" />
        <line x1="${x0}" y1="${py(100)}" x2="${px(250)}" y2="${py(100)}" stroke-dasharray="2,3" />
        <line x1="${x0}" y1="${py(150)}" x2="${px(250)}" y2="${py(150)}" stroke-dasharray="2,3" />
        <line x1="${x0}" y1="${py(200)}" x2="${px(250)}" y2="${py(200)}" stroke-dasharray="2,3" />
        <line x1="${px(50)}" y1="${py(250)}" x2="${px(50)}" y2="${y0}" stroke-dasharray="2,3" />
        <line x1="${px(100)}" y1="${py(250)}" x2="${px(100)}" y2="${y0}" stroke-dasharray="2,3" />
        <line x1="${px(150)}" y1="${py(250)}" x2="${px(150)}" y2="${y0}" stroke-dasharray="2,3" />
        <line x1="${px(200)}" y1="${py(250)}" x2="${px(200)}" y2="${y0}" stroke-dasharray="2,3" />
      </g>

      <!-- 1:1 line -->
      <line x1="${x0}" y1="${y0}" x2="${px(250)}" y2="${py(250)}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,4" />
      <text x="${px(222)}" y="${py(236)}" font-family="${FONT}" font-size="9.5" fill="#64748b">Q = P (1:1)</text>

      <!-- Ia shading (0..6.28 mm amplified subtly to 10px min visibility + true marker) -->
      <rect x="${x0}" y="${py(240)}" width="${Math.max(10, xIaEnd - x0)}" height="${y0 - py(240)}" fill="#f59e0b" fill-opacity="0.22" />
      <text x="${x0 + 13}" y="${py(196)}" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#b45309">ช่วงสูญเสีย I_a = 6.28 มม. (Q = 0)</text>

      ${polylines}

      <!-- Sample P = 160.1 mm markers -->
      <line x1="${xSample.toFixed(1)}" y1="${y0}" x2="${xSample.toFixed(1)}" y2="${yQ3.toFixed(1)}" stroke="#0f172a" stroke-width="1.2" stroke-dasharray="3,2" />
      <circle cx="${xSample.toFixed(1)}" cy="${yQ2.toFixed(1)}" r="4.5" fill="#0284c7" stroke="#ffffff" stroke-width="1.4" />
      <circle cx="${xSample.toFixed(1)}" cy="${yQ3.toFixed(1)}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.4" />
      <text x="${xSample.toFixed(1)}" y="${y0 + 23}" text-anchor="middle" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#0f172a">P = 160.1 มม.</text>

      <!-- Axis Ticks -->
      <g font-family="${FONT}" font-size="9.5" fill="#475569">
        <text x="${x0 - 5}" y="${y0 + 3}" text-anchor="end">0</text>
        <text x="${x0 - 5}" y="${py(100) + 3}" text-anchor="end">100</text>
        <text x="${x0 - 5}" y="${py(200) + 3}" text-anchor="end">200</text>
        <text x="16" y="116" transform="rotate(-90 16,116)" text-anchor="middle" font-weight="700">น้ำท่า Q (มม.)</text>
        <text x="${px(0)}" y="${y0 + 12}" text-anchor="middle">0</text>
        <text x="${px(50)}" y="${y0 + 12}" text-anchor="middle">50</text>
        <text x="${px(100)}" y="${y0 + 12}" text-anchor="middle">100</text>
        <text x="${px(150)}" y="${y0 + 12}" text-anchor="middle">150</text>
        <text x="${px(200)}" y="${y0 + 12}" text-anchor="middle">200</text>
        <text x="${px(250)}" y="${y0 + 12}" text-anchor="middle">250 มม.</text>
      </g>

      <!-- Legend & Worked Example Callout Box -->
      <rect x="394" y="34" width="194" height="168" rx="7" fill="#ffffff" stroke="#cbd5e1" />
      <text x="404" y="52" font-family="${FONT}" font-size="10.5" font-weight="700" fill="#0f172a">คำอธิบายเส้นโค้งความชื้น</text>
      <line x1="404" y1="68" x2="424" y2="68" stroke="#dc2626" stroke-width="2.5" />
      <text x="429" y="71" font-family="${FONT}" font-size="9.8" fill="#1e293b">AMC III ดินอิ่มน้ำ (CN 94.9)</text>
      <line x1="404" y1="86" x2="424" y2="86" stroke="#0284c7" stroke-width="2.5" />
      <text x="429" y="89" font-family="${FONT}" font-size="9.8" fill="#1e293b">AMC II ชื้นปกติ (CN 89.0)</text>
      <line x1="404" y1="104" x2="424" y2="104" stroke="#d97706" stroke-width="2.5" stroke-dasharray="4,2" />
      <text x="429" y="107" font-family="${FONT}" font-size="9.8" fill="#1e293b">AMC I ดินแห้ง (CN 77.3)</text>

      <rect x="404" y="120" width="174" height="72" rx="5" fill="#f0f9ff" stroke="#bae6fd" />
      <text x="411" y="135" font-family="${FONT}" font-size="9.8" font-weight="700" fill="#0369a1">จุดตัวอย่าง P = 160.1 มม.:</text>
      <text x="411" y="152" font-family="${FONT}" font-size="9.8" fill="#0f172a">• AMC II → <tspan font-weight="700" fill="#0284c7">127.75 มม.</tspan> (79.8%)</text>
      <text x="411" y="168" font-family="${FONT}" font-size="9.8" fill="#0f172a">• AMC III → <tspan font-weight="700" fill="#dc2626">144.81 มม.</tspan> (90.5%)</text>
      <text x="411" y="184" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#b91c1c">ต่างกัน +17.06 มม. เมื่อดินอิ่มน้ำ</text>
    </svg>
  `;
}

function renderViz2UnitHydrograph() {
  const x0 = 44;
  const y0 = 186;
  const gw = 532;
  const tMax = 16.5;
  const tx = (hr) => x0 + (hr / tMax) * gw;
  const qScale = 62;
  const qy = (val) => y0 - val * qScale;

  const tp = 4.83;
  const tb = 12.90;
  const up = 0.41;
  const tri = (t, t0, amp) => {
    const dt = t - t0;
    if (dt <= 0 || dt >= tb) return 0;
    return dt <= tp ? amp * up * (dt / tp) : amp * up * ((tb - dt) / (tb - tp));
  };

  const bursts = [
    { t0: 0.4, amp: 1.0, color: '#0284c7', label: 'Δq₁' },
    { t0: 1.4, amp: 2.1, color: '#0891b2', label: 'Δq₂ (ฝนหลัก)' },
    { t0: 2.4, amp: 1.3, color: '#d97706', label: 'Δq₃' }
  ];

  const componentPolys = bursts.map((b) => {
    const pts = [];
    for (let t = 0; t <= tMax; t += 0.25) {
      pts.push(`${tx(t).toFixed(1)},${qy(tri(t, b.t0, b.amp)).toFixed(1)}`);
    }
    return `<polyline fill="${b.color}" fill-opacity="0.12" stroke="${b.color}" stroke-width="1.6" points="${pts.join(' ')}" />`;
  }).join('');

  const sumPts = [];
  let maxSumQ = 0;
  let maxSumT = 0;
  for (let t = 0; t <= tMax; t += 0.25) {
    const qTot = bursts.reduce((s, b) => s + tri(t, b.t0, b.amp), 0);
    if (qTot > maxSumQ) {
      maxSumQ = qTot;
      maxSumT = t;
    }
    sumPts.push(`${tx(t).toFixed(1)},${qy(qTot).toFixed(1)}`);
  }

  return `
    <svg class="theory-viz-svg" viewBox="0 0 600 220" role="img" aria-label="แผนภาพ Discrete SCS Triangular UH และ Convolution แสดง Peak Lag">
      <defs>
        <marker id="lagArr" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <polygon points="0 0, 7 3.5, 0 7" fill="#b91c1c" />
        </marker>
      </defs>
      <rect x="0" y="0" width="600" height="220" rx="8" fill="#f8fafc" />
      <text x="16" y="20" font-family="${FONT}" font-size="12" font-weight="700" fill="#1e3a8a">แผนภาพที่ 2: Discrete SCS Triangular UH &amp; Convolution (ม.1 คลองหนองงูเห่า)</text>

      <!-- Axes -->
      <line x1="${x0}" y1="${y0}" x2="${tx(tMax)}" y2="${y0}" stroke="#475569" stroke-width="1.3" />
      <line x1="${x0}" y1="36" x2="${x0}" y2="${y0}" stroke="#475569" stroke-width="1.3" />

      <!-- 3 Excess Rainfall Pulses (Left Bars) -->
      ${bursts.map((b, i) => {
        const bx = tx(b.t0);
        const bh = b.amp * 22;
        return `<rect x="${bx.toFixed(1)}" y="${(y0 - bh).toFixed(1)}" width="14" height="${bh.toFixed(1)}" fill="#0284c7" fill-opacity="0.72" stroke="#0369a1" rx="2" />
                <text x="${(bx + 7).toFixed(1)}" y="${(y0 - bh - 4).toFixed(1)}" text-anchor="middle" font-family="${FONT}" font-size="8.8" font-weight="700" fill="#0369a1">Δq${i + 1}</text>`;
      }).join('')}

      ${componentPolys}

      <!-- Convolved Combined Wave Q_rain(t) -->
      <polyline fill="none" stroke="#dc2626" stroke-width="2.8" stroke-dasharray="6,3" points="${sumPts.join(' ')}" />
      <circle cx="${tx(maxSumT).toFixed(1)}" cy="${qy(maxSumQ).toFixed(1)}" r="4.5" fill="#dc2626" stroke="#ffffff" stroke-width="1.4" />

      <!-- Peak Lag Double Arrow (from peak rain t=1.6h to peak Q_rain t=maxSumT) -->
      <line x1="${tx(1.6).toFixed(1)}" y1="48" x2="${tx(maxSumT).toFixed(1)}" y2="48" stroke="#b91c1c" stroke-width="1.6" marker-end="url(#lagArr)" />
      <line x1="${tx(maxSumT).toFixed(1)}" y1="48" x2="${tx(maxSumT).toFixed(1)}" y2="${qy(maxSumQ).toFixed(1)}" stroke="#dc2626" stroke-width="1" stroke-dasharray="3,2" />
      <rect x="${tx(2.1).toFixed(1)}" y="34" width="154" height="18" rx="4" fill="#fef2f2" stroke="#fecaca" />
      <text x="${(tx(2.1) + 77).toFixed(1)}" y="46" text-anchor="middle" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#b91c1c">Peak Lag (ยอดน้ำช้ากว่าฝนหนัก)</text>

      <!-- Tp, Tb & Legend Box -->
      <rect x="378" y="34" width="206" height="92" rx="6" fill="#ffffff" stroke="#cbd5e1" />
      <text x="388" y="51" font-family="${FONT}" font-size="10" font-weight="700" fill="#0f172a">พารามิเตอร์กราฟหนึ่งหน่วย (ม.1):</text>
      <text x="388" y="68" font-family="${FONT}" font-size="9.8" fill="#1e293b">• เวลายอดคลื่น <tspan font-weight="700" fill="#0369a1">T_p = 4.83 ชม.</tspan></text>
      <text x="388" y="84" font-family="${FONT}" font-size="9.8" fill="#1e293b">• ฐานกราฟ <tspan font-weight="700" fill="#0369a1">T_b = 12.90 ชม.</tspan></text>
      <text x="388" y="100" font-family="${FONT}" font-size="9.8" fill="#1e293b">• ยอด <tspan font-weight="700" fill="#0369a1">u_p = 0.41 m³/s ต่อ 1 มม.</tspan></text>
      <text x="388" y="116" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#dc2626">— เส้นประแดง = ผลรวมคลื่น Q_rain(t)</text>

      <!-- Time ticks -->
      <g font-family="${FONT}" font-size="9.5" fill="#475569">
        <text x="${tx(0)}" y="${y0 + 13}" text-anchor="middle">0 ชม.</text>
        <text x="${tx(4.83)}" y="${y0 + 13}" text-anchor="middle" font-weight="700" fill="#0369a1">T_p 4.83</text>
        <text x="${tx(9)}" y="${y0 + 13}" text-anchor="middle">9</text>
        <text x="${tx(12.9)}" y="${y0 + 13}" text-anchor="middle" font-weight="700" fill="#b45309">T_b 12.9</text>
        <text x="${tx(16)}" y="${y0 + 13}" text-anchor="middle">16 ชม.</text>
      </g>
    </svg>
  `;
}

function renderViz3Hydraulics() {
  return `
    <svg class="theory-viz-svg" viewBox="0 0 600 220" role="img" aria-label="แผนภาพหน้าตัดคลองหนองงูเห่าและกราฟเทียบความจุระบายน้ำ">
      <rect x="0" y="0" width="600" height="220" rx="8" fill="#f8fafc" />
      <text x="16" y="20" font-family="${FONT}" font-size="12" font-weight="700" fill="#14532d">แผนภาพที่ 3: หน้าตัดคางหมูคลองหนองงูเห่า (b=7.0, y=2.6, z=1.5) &amp; ผลกระทบน้ำหนุน</text>

      <!-- Left: Trapezoidal Cross-Section -->
      <polygon points="36,72 86,72 126,158 214,158 254,72 296,72 296,178 36,178" fill="#cbd5e1" stroke="#475569" stroke-width="1.2" />
      <polygon points="89,78 251,78 214,158 126,158" fill="#38bdf8" fill-opacity="0.58" stroke="#0284c7" stroke-width="1.6" />
      <!-- Water Surface & Slope triangle -->
      <line x1="88" y1="78" x2="252" y2="78" stroke="#0369a1" stroke-width="1.6" stroke-dasharray="5,3" />
      <line x1="126" y1="158" x2="126" y2="78" stroke="#0f172a" stroke-width="1.1" stroke-dasharray="3,2" />
      <text x="129" y="122" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#0f172a">y = 2.6 ม.</text>
      <text x="170" y="148" text-anchor="middle" font-family="${FONT}" font-size="10" font-weight="700" fill="#0c4a6e">A_c = 28.34 ตร.ม.</text>
      <text x="170" y="172" text-anchor="middle" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#1e293b">b = 7.0 ม. | P_w = 16.37 ม. | R = 1.73 ม.</text>
      <text x="170" y="54" text-anchor="middle" font-family="${FONT}" font-size="9.5" fill="#0369a1">ผิวบนกว้าง 14.8 ม. (ลาดข้าง z = 1.5)</text>

      <!-- Right: Capacity Comparison Bars & Routing Badge -->
      <rect x="310" y="34" width="280" height="172" rx="7" fill="#ffffff" stroke="#cbd5e1" />
      <text x="320" y="52" font-family="${FONT}" font-size="10.5" font-weight="700" fill="#0f172a">อัตราการระบาย Q ของคลองหนองงูเห่า (m³/s):</text>

      <text x="320" y="74" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#0369a1">1. คลองสะอาดโล่ง (n = 0.025, S₀ = 0.00026)</text>
      <rect x="320" y="80" width="202" height="19" rx="4" fill="#0284c7" />
      <text x="528" y="93" font-family="${FONT}" font-size="9.8" font-weight="700" fill="#0c4a6e">26.35 m³/s</text>

      <text x="320" y="118" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#c2410c">2. ตื้นเขิน + น้ำหนุน +2.2 ม. (n = 0.040, S_eff = 0.00017)</text>
      <rect x="320" y="124" width="103" height="19" rx="4" fill="#ea580c" />
      <text x="429" y="137" font-family="${FONT}" font-size="9.8" font-weight="700" fill="#9a3412">13.42 m³/s (-49%)</text>

      <rect x="320" y="153" width="262" height="44" rx="5" fill="#fef2f2" stroke="#fca5a5" />
      <text x="328" y="170" font-family="${FONT}" font-size="9.4" font-weight="700" fill="#b91c1c">สมดุลมวล 15 นาที (3 โซน ม.1–ม.3):</text>
      <text x="328" y="187" font-family="${FONT}" font-size="9.0" fill="#1e293b">เข้า 101.2 vs ระบาย 68.62 m³/s → <tspan font-weight="700" fill="#dc2626">ล้น +29,322 ลบ.ม./15น.</tspan></text>
    </svg>
  `;
}

function renderViz4D8Bathtub() {
  const cells = [
    ['+2.90', '+2.65', '+2.50'],
    ['+2.20', '+2.40', '+2.10'],
    ['+1.95', '+1.65', '+1.20']
  ];
  let gridHtml = '';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const gx = 24 + c * 58;
      const gy = 48 + r * 44;
      const isCenter = r === 1 && c === 1;
      const isTarget = r === 2 && c === 2;
      const fill = isTarget ? '#fef2f2' : (isCenter ? '#e0f2fe' : '#ffffff');
      const stroke = isTarget ? '#dc2626' : (isCenter ? '#0284c7' : '#94a3b8');
      gridHtml += `<rect x="${gx}" y="${gy}" width="54" height="40" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="${isCenter || isTarget ? '1.8' : '1'}" />
                   <text x="${gx + 27}" y="${gy + 24}" text-anchor="middle" font-family="${FONT}" font-size="10.5" font-weight="700" fill="${isTarget ? '#b91c1c' : '#0f172a'}">${cells[r][c]}</text>`;
    }
  }

  return `
    <svg class="theory-viz-svg" viewBox="0 0 600 225" role="img" aria-label="แผนภาพ D8 ทิศทางไหล 3x3 คู่กับภาพตัดขวาง Bathtub +2.0 ม.รทก. อบต.หนองปรือ">
      <defs>
        <marker id="d8Arr" markerWidth="8" markerHeight="8" refX="7" refY="3.5" orient="auto">
          <polygon points="0 0, 8 3.5, 0 7" fill="#dc2626" />
        </marker>
      </defs>
      <rect x="0" y="0" width="600" height="225" rx="8" fill="#f8fafc" />
      <text x="16" y="20" font-family="${FONT}" font-size="12" font-weight="700" fill="#7c2d12">แผนภาพที่ 4: ทิศทางไหล D8 (ซ้าย) vs ภาพตัดขวาง Bathtub +2.00 ม.รทก. &amp; น้ำขังท่อตัน (ขวา)</text>

      <!-- Left: D8 3x3 Grid -->
      <rect x="14" y="32" width="194" height="180" rx="7" fill="#f1f5f9" stroke="#cbd5e1" />
      <text x="111" y="44" text-anchor="middle" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#0369a1">D8 Steepest Descent (กริด 3×3)</text>
      ${gridHtml}
      <line x1="115" y1="120" x2="154" y2="152" stroke="#dc2626" stroke-width="2.4" marker-end="url(#d8Arr)" />
      <text x="111" y="194" text-anchor="middle" font-family="${FONT}" font-size="9.3" font-weight="700" fill="#b91c1c">ไหลลงต่ำสุด +1.20 ม. (Drop 0.85)</text>
      <text x="111" y="207" text-anchor="middle" font-family="${FONT}" font-size="8.8" fill="#475569">เลือก 1 ใน 8 ทิศที่ความชันมากที่สุด</text>

      <!-- Right: Cross-Section Profile (0..5.5 m MSL) -->
      <rect x="220" y="32" width="368" height="180" rx="7" fill="#ffffff" stroke="#cbd5e1" />
      <!-- Waterline +2.00 m MSL (y = 132) -->
      <rect x="222" y="132" width="364" height="62" fill="#0ea5e9" fill-opacity="0.18" />
      <line x1="224" y1="132" x2="584" y2="132" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="5,3" />
      <rect x="228" y="42" width="142" height="17" rx="4" fill="#e0f2fe" stroke="#bae6fd" />
      <text x="234" y="53" font-family="${FONT}" font-size="9" font-weight="700" fill="#0369a1">ระดับน้ำ Bathtub +2.00 ม.รทก.</text>

      <!-- Terrain Bars / Stepped Profile -->
      <!-- Base datum 0m at y=194, scale ~24px/m -> +1.20=165, +1.89=149, +2.30=139, +5.18=70 -->
      <polygon points="228,194 228,165 304,165 316,149 396,149 408,139 484,139 506,70 578,70 578,194" fill="#d97706" fill-opacity="0.28" stroke="#78350f" stroke-width="1.5" />

      <!-- 4 Landmarks -->
      <circle cx="266" cy="165" r="4" fill="#dc2626" />
      <text x="266" y="156" text-anchor="middle" font-family="${FONT}" font-size="8.6" font-weight="700" fill="#b91c1c">สกายเลน +1.20</text>
      <text x="266" y="182" text-anchor="middle" font-family="${FONT}" font-size="8.5" font-weight="700" fill="#991b1b">(จม 0.80 ม.)</text>

      <circle cx="356" cy="149" r="4" fill="#ea580c" />
      <text x="356" y="143" text-anchor="middle" font-family="${FONT}" font-size="8.6" font-weight="700" fill="#c2410c">อบต. +1.89 (จม 0.11)</text>

      <!-- Blocked drain ponding on elevated ซอยอุดมทรัพย์ ม.3 -->
      <rect x="418" y="130" width="52" height="9" rx="2" fill="#f97316" fill-opacity="0.72" />
      <text x="438" y="96" text-anchor="middle" font-family="${FONT}" font-size="8.6" font-weight="700" fill="#9a3412">ซอยอุดมทรัพย์ ม.3</text>
      <text x="438" y="108" text-anchor="middle" font-family="${FONT}" font-size="8.2" fill="#c2410c">ท่อตัน 40% → ขัง 30–50 ซม.</text>

      <circle cx="542" cy="70" r="4.5" fill="#16a34a" />
      <text x="540" y="52" text-anchor="middle" font-family="${FONT}" font-size="8.8" font-weight="700" fill="#15803d">วัดหนองปรือ +5.18 ม.</text>
      <text x="540" y="63" text-anchor="middle" font-family="${FONT}" font-size="8.4" font-weight="700" fill="#16a34a">(พ้นน้ำ +3.18 ม.)</text>
    </svg>
  `;
}

function renderViz5Ahp(factors) {
  const list = (Array.isArray(factors) && factors.length > 0 ? factors : FALLBACK_AHP).slice(0, 7);
  const colors = ['#0284c7', '#0891b2', '#16a34a', '#2563eb', '#7c3aed', '#d97706', '#dc2626'];
  const maxW = Math.max(...list.map((f) => Number(f.weight) || 0.01), 0.26);

  const barsHtml = list.map((f, idx) => {
    const pct = Number(f.weight) * 100;
    const bw = (Number(f.weight) / maxW) * 240;
    const y = 38 + idx * 19;
    const label = `${idx + 1}. ${f.name_th.split(' (')[0]}`;
    return `
      <text x="194" y="${y + 10}" text-anchor="end" font-family="${FONT}" font-size="9.5" font-weight="600" fill="#1e293b">${label}</text>
      <rect x="200" y="${y + 1}" width="${bw.toFixed(1)}" height="12" rx="3" fill="${colors[idx % colors.length]}" />
      <text x="${(206 + bw).toFixed(1)}" y="${y + 10}" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#0f172a">${pct.toFixed(2)}%</text>
    `;
  }).join('');

  return `
    <svg class="theory-viz-svg" viewBox="0 0 600 242" role="img" aria-label="แผนภาพน้ำหนัก AHP 7 ปัจจัยและผลเทียบ FSI จุด A กับ จุด B">
      <rect x="0" y="0" width="600" height="242" rx="8" fill="#f8fafc" />
      <text x="16" y="20" font-family="${FONT}" font-size="12" font-weight="700" fill="#0c4a6e">แผนภาพที่ 5: สัดส่วนน้ำหนัก 7 ปัจจัย AHP (CR = 0.0101) &amp; คะแนนความเสี่ยง FSI</text>

      ${barsHtml}

      <!-- FSI Comparison Section -->
      <rect x="16" y="176" width="568" height="56" rx="7" fill="#ffffff" stroke="#cbd5e1" />
      <text x="26" y="192" font-family="${FONT}" font-size="10" font-weight="700" fill="#0f172a">ผลคำนวณ FSI เฉลี่ยถ่วงน้ำหนัก (สเกล 1–5):</text>

      <text x="190" y="209" text-anchor="end" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#b91c1c">จุด A ริมคลองควาย ม.2:</text>
      <rect x="196" y="199" width="${((4.54 / 5) * 220).toFixed(1)}" height="12" rx="3" fill="#dc2626" />
      <text x="${(202 + (4.54 / 5) * 220).toFixed(1)}" y="209" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#b91c1c">FSI = 4.54 (เสี่ยงสูงมาก)</text>

      <text x="190" y="225" text-anchor="end" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#15803d">จุด B วัดหนองปรือ ม.1:</text>
      <rect x="196" y="215" width="${((2.27 / 5) * 220).toFixed(1)}" height="12" rx="3" fill="#16a34a" />
      <text x="${(202 + (2.27 / 5) * 220).toFixed(1)}" y="225" font-family="${FONT}" font-size="9.5" font-weight="700" fill="#15803d">FSI = 2.27 (เสี่ยงต่ำ — จุดพักพิง)</text>
    </svg>
  `;
}

function renderViz6IdfIcs() {
  const x0 = 46;
  const y0 = 186;
  const gw = 304;
  const gh = 144;
  const shermanI = (T, tMin) => (2050 * Math.pow(T, 0.18)) / Math.pow(tMin + 18, 0.82);
  const tVals = [15, 25, 40, 60, 90, 120, 180, 240, 300, 360];
  const ix = (t) => x0 + ((t - 15) / (360 - 15)) * gw;
  const iy = (iVal) => y0 - Math.min(280, iVal) / 280 * gh;

  const series = [
    { T: 100, label: 'T=100 ปี', color: '#dc2626' },
    { T: 25, label: 'T=25 ปี', color: '#f59e0b' },
    { T: 10, label: 'T=10 ปี', color: '#0284c7' },
    { T: 2, label: 'T=2 ปี', color: '#16a34a' }
  ];

  const curves = series.map((s) => {
    const pts = tVals.map((t) => `${ix(t).toFixed(1)},${iy(shermanI(s.T, t)).toFixed(1)}`).join(' ');
    return `<polyline fill="none" stroke="${s.color}" stroke-width="2.1" points="${pts}" />`;
  }).join('');

  const legendItems = series.map((s, idx) => {
    const ly = 54 + idx * 14;
    return `<line x1="264" y1="${ly}" x2="282" y2="${ly}" stroke="${s.color}" stroke-width="2.2" />
            <text x="287" y="${ly + 3}" font-family="${FONT}" font-size="9" font-weight="700" fill="${s.color}">${s.label}</text>`;
  }).join('');

  const x15 = ix(15);
  const y25_15 = iy(208.1);

  return `
    <svg class="theory-viz-svg" viewBox="0 0 600 220" role="img" aria-label="แผนภาพ Sherman IDF Curves สมุทรปราการ และตรรกะ Worst-Signal ICS">
      <defs>
        <marker id="icsArr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <polygon points="0 0, 6 3, 0 6" fill="#dc2626" />
        </marker>
      </defs>
      <rect x="0" y="0" width="600" height="220" rx="8" fill="#f8fafc" />
      <text x="16" y="20" font-family="${FONT}" font-size="12" font-weight="700" fill="#7f1d1d">แผนภาพที่ 6: เส้นโค้ง Sherman IDF สมุทรปราการ (ซ้าย) &amp; ตรรกะ Worst-Signal ICS (ขวา)</text>

      <!-- Left: IDF Curves -->
      <line x1="${x0}" y1="${y0}" x2="${ix(360)}" y2="${y0}" stroke="#475569" stroke-width="1.2" />
      <line x1="${x0}" y1="36" x2="${x0}" y2="${y0}" stroke="#475569" stroke-width="1.2" />
      ${curves}

      <!-- Clean Legend Box inside top-right of IDF chart -->
      <rect x="256" y="38" width="96" height="68" rx="5" fill="#ffffff" fill-opacity="0.92" stroke="#cbd5e1" />
      ${legendItems}

      <!-- T=25, t=15 highlight dot -->
      <circle cx="${x15.toFixed(1)}" cy="${y25_15.toFixed(1)}" r="4.5" fill="#f59e0b" stroke="#0f172a" stroke-width="1.3" />
      <rect x="60" y="42" width="164" height="30" rx="5" fill="#fffbeb" stroke="#fcd34d" />
      <text x="68" y="54" font-family="${FONT}" font-size="9" font-weight="700" fill="#92400e">T=25 ปี, t=15น.: I = 208.1 มม./ชม.</text>
      <text x="68" y="66" font-family="${FONT}" font-size="8.6" fill="#78350f">(ฝนลง 52.0 มม. ใน 15 น. | AEP 4%/ปี)</text>

      <g font-family="${FONT}" font-size="9" fill="#475569">
        <text x="${x0 - 4}" y="${y0 + 3}" text-anchor="end">0</text>
        <text x="${x0 - 4}" y="${iy(140) + 3}" text-anchor="end">140</text>
        <text x="${x0 - 4}" y="${iy(280) + 3}" text-anchor="end">280</text>
        <text x="${ix(15)}" y="${y0 + 13}" text-anchor="middle">15น.</text>
        <text x="${ix(120)}" y="${y0 + 13}" text-anchor="middle">120น.</text>
        <text x="${ix(240)}" y="${y0 + 13}" text-anchor="middle">240น.</text>
        <text x="${ix(360)}" y="${y0 + 13}" text-anchor="middle">360น.</text>
      </g>

      <!-- Right: Worst-Signal Gate -->
      <rect x="394" y="34" width="194" height="174" rx="7" fill="#ffffff" stroke="#cbd5e1" />
      <text x="491" y="52" text-anchor="middle" font-family="${FONT}" font-size="10.2" font-weight="700" fill="#0f172a">ตรรกะ Worst-Signal Escalation</text>

      <rect x="404" y="62" width="84" height="22" rx="4" fill="#fff7ed" stroke="#f97316" />
      <text x="446" y="76" text-anchor="middle" font-family="${FONT}" font-size="9" font-weight="700" fill="#c2410c">S_rain = 2 (95 มม.)</text>

      <rect x="404" y="90" width="84" height="22" rx="4" fill="#fff7ed" stroke="#f97316" />
      <text x="446" y="104" text-anchor="middle" font-family="${FONT}" font-size="9" font-weight="700" fill="#c2410c">S_canal = 2</text>

      <rect x="404" y="118" width="84" height="22" rx="4" fill="#fefce8" stroke="#eab308" />
      <text x="446" y="132" text-anchor="middle" font-family="${FONT}" font-size="9" font-weight="700" fill="#a16207">S_tide = 1</text>

      <rect x="404" y="146" width="84" height="22" rx="4" fill="#fef2f2" stroke="#dc2626" stroke-width="1.6" />
      <text x="446" y="160" text-anchor="middle" font-family="${FONT}" font-size="9" font-weight="700" fill="#b91c1c">S_MSL = 3 (+2.0ม.)</text>

      <line x1="488" y1="73" x2="512" y2="112" stroke="#94a3b8" stroke-width="1.2" />
      <line x1="488" y1="101" x2="512" y2="112" stroke="#94a3b8" stroke-width="1.2" />
      <line x1="488" y1="129" x2="512" y2="112" stroke="#94a3b8" stroke-width="1.2" />
      <line x1="488" y1="157" x2="512" y2="112" stroke="#dc2626" stroke-width="2" marker-end="url(#icsArr)" />

      <rect x="514" y="90" width="66" height="44" rx="6" fill="#dc2626" />
      <text x="547" y="106" text-anchor="middle" font-family="${FONT}" font-size="9" font-weight="700" fill="#ffffff">MAX(...)</text>
      <text x="547" y="122" text-anchor="middle" font-family="${FONT}" font-size="10.5" font-weight="700" fill="#fef08a">ICS 3</text>

      <text x="491" y="188" text-anchor="middle" font-family="${FONT}" font-size="9" font-weight="700" fill="#b91c1c">ยึดสัญญาณสูงสุด → วิกฤต/อพยพ</text>
      <text x="491" y="200" text-anchor="middle" font-family="${FONT}" font-size="8.4" fill="#475569">ไม่ถูกกลบด้วยค่าเฉลี่ย</text>
    </svg>
  `;
}

export function mountTheoryVisuals(params = null) {
  const slots = {
    'viz-sec-1': renderViz1ScsCn(),
    'viz-sec-2': renderViz2UnitHydrograph(),
    'viz-sec-3': renderViz3Hydraulics(),
    'viz-sec-4': renderViz4D8Bathtub(),
    'viz-sec-5': renderViz5Ahp(params?.ahp_model?.factors),
    'viz-sec-6': renderViz6IdfIcs()
  };

  Object.entries(slots).forEach(([id, svgHtml]) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = svgHtml;
  });
}
