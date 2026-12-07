/**
 * theoryApp.js
 * ตัวควบคุมหน้า theory.html: ดึงน้ำหนัก AHP 7 ปัจจัย เกณฑ์ Moriasi และรายการอ้างอิงจาก nongprue_parameters.json
 * พร้อมขับเคลื่อน Micro-Calculator ทดลองคำนวณ SCS-CN + AMC ด้วยฟังก์ชันจริงจาก hydrology.js
 */

import { loadJson } from './models/dataLoader.js?v=20261207np6viz';
import { computeScsCnRunoff } from './models/hydrology.js?v=20261207np6viz';
import { mountTheory3dStage } from './ui/theory3dStage.js?v=20261207np6viz';
import { mountTheoryVisuals } from './ui/theoryVisuals.js?v=20261207np6viz';

const FALLBACK_AHP_FACTORS = [
  { name_th: 'ระยะห่างจากลำน้ำ/คลอง', weight: 0.2541 },
  { name_th: 'ความลาดชันและแอ่งลุ่มต่ำ (Lowland Slope/DEM)', weight: 0.2209 },
  { name_th: 'การใช้ประโยชน์ที่ดิน (LULC / ผิวทึบน้ำ)', weight: 0.1681 },
  { name_th: 'ดัชนีความชื้นภูมิประเทศ (TWI)', weight: 0.1383 },
  { name_th: 'ความหนาแน่นทางน้ำ (Drainage Density)', weight: 0.0856 },
  { name_th: 'ปริมาณฝนรายวัน/ความเข้มฝน', weight: 0.0725 },
  { name_th: 'ชนิดดินอุทกวิทยา (Soil HSG)', weight: 0.0605 }
];

const STATIC_AGENCY_REFS = [
  'องค์การบริหารส่วนตำบลหนองปรือ (อบต.หนองปรือ). (2568). แผนเผชิญเหตุอุทกภัย ประจำปีงบประมาณ พ.ศ. 2568 (ซอยอุดมทรัพย์, ถ.หนองปรือร่วมใจพัฒนา 8, ซอยศรัทธาธรรม, ซอยนายกสุขชาติ, ซอยกุหลาบพัฒนา) — โทร. 02-300-9590.',
  'WMO / กรมอุตุนิยมวิทยา (TMD). สถิติภูมิอากาศปกติ 1991–2020 (Bangkok Metropolis / บางนา–สุวรรณภูมิ: เฉลี่ย 1,702.1 มม./ปี, ก.ย. 335.9 มม.) และเกณฑ์ปริมาณน้ำฝนรายวัน (tmd.go.th).',
  'กรมชลประทาน (โครงการส่งน้ำและบำรุงรักษาชลหารพิจิตร สชป.11): สถานีสูบน้ำสุวรรณภูมิ (100 ลบ.ม./วิ) และสถานีสูบน้ำชลหารพิจิตร 3 (60 ลบ.ม./วิ) — water.rid.go.th.',
  'ศูนย์เตือนภัยพิบัติแห่งชาติ (ศภช.) / สถาบันสารสนเทศทรัพยากรน้ำ (สสน.) และ ปภ. (1784): เกณฑ์ฝนสะสม 24 ชม. (60 / 90 / >150 มม.), สถานีวัดน้ำวัดศรีวารีน้อย (thaiwater.net) และ พ.ร.บ. ปภ. 2550.',
  'แนวเขตตำบลหนองปรือ อ.บางพลี จ.สมุทรปราการ (รหัส DOPA 110309, พื้นที่ 27.844 ตร.กม.): GeoThai/boundaries, กรมพัฒนาที่ดิน (ldd.go.th), OpenStreetMap Overpass API (267 features) และ Copernicus DEM GLO-90 (0.00–10.19 ม.รทก.).',
  'USDA-NRCS (1986). Urban Hydrology for Small Watersheds (Technical Release 55: TR-55 SCS-CN Method & AMC Adjustment).',
  'Chow, V. T. (1959). Open-Channel Hydraulics; Chow, V. T., Maidment, D. R., & Mays, L. W. (1988). Applied Hydrology (McGraw-Hill); Rossman, L. A. (US EPA SWMM Manual).',
  'Saaty, T. L. (1980). The Analytic Hierarchy Process (AHP); Kazakis, Kougias & Patsialis (2015); Danumah et al. (2016); Vojtek & Vojteková (2019); Moriasi et al. (2007), Trans. ASABE, 50(3), 885–900.'
];

function renderAhpAndRefs(params) {
  const ahpTbody = document.getElementById('theory-ahp-tbody');
  const consEl = document.getElementById('ahp-consistency-line');
  const calTbody = document.getElementById('theory-cal-tbody');
  const refsOl = document.getElementById('theory-refs-list');

  const factors = params?.ahp_model?.factors || FALLBACK_AHP_FACTORS;
  if (ahpTbody) {
    const rowsHtml = factors.map((f, idx) => `
      <tr>
        <td><strong>${idx + 1}. ${f.name_th}</strong></td>
        <td style="text-align:right;"><code>${Number(f.weight).toFixed(4)}</code></td>
        <td style="text-align:right;"><strong>${(Number(f.weight) * 100).toFixed(2)}%</strong></td>
      </tr>
    `).join('');
    const totalW = factors.reduce((s, f) => s + Number(f.weight || 0), 0);
    ahpTbody.innerHTML = `${rowsHtml}<tr style="background:#f1f5f9;"><td><strong>รวมทั้งหมด (7 ปัจจัย)</strong></td><td style="text-align:right;"><strong>${totalW.toFixed(4)}</strong></td><td style="text-align:right;"><strong>100.00%</strong></td></tr>`;
  }

  const cons = params?.ahp_model?.consistency;
  if (consEl && cons) {
    consEl.innerHTML = `ค่าความสอดคล้องจาก <code>nongprue_parameters.json</code>: &lambda;<sub>max</sub> = ${cons.lambda_max} | CI = ${cons.ci} | RI = ${cons.ri} | <strong>CR = ${cons.cr} (&lt; ${cons.cr_threshold})</strong>`;
  }

  const metrics = params?.model_chain_config?.calibration_validation_metrics;
  if (calTbody && Array.isArray(metrics) && metrics.length > 0) {
    calTbody.innerHTML = metrics.map((m) => `
      <tr><td><strong>${m.metric}</strong> (${m.full_name})</td><td>${m.acceptable_threshold}</td></tr>
    `).join('');
  }

  if (refsOl) {
    const paramRefs = (params?.references || []).map((r) => r.citation).filter(Boolean);
    const allRefs = [...paramRefs, ...STATIC_AGENCY_REFS];
    refsOl.innerHTML = allRefs.map((txt) => `<li>${txt}</li>`).join('');
  }
}

function initMicroCalculator() {
  const cnEl = document.getElementById('calc-cn');
  const rainEl = document.getElementById('calc-rain');
  const amcEl = document.getElementById('calc-amc');
  const sudsEl = document.getElementById('calc-suds');
  if (!cnEl || !rainEl || !amcEl || !sudsEl) return;

  const cnValEl = document.getElementById('calc-cn-val');
  const rainValEl = document.getElementById('calc-rain-val');
  const sudsValEl = document.getElementById('calc-suds-val');

  const outCnEffEl = document.getElementById('out-cn-eff');
  const outCnNoteEl = document.getElementById('out-cn-note');
  const outSIaEl = document.getElementById('out-s-ia');
  const outIaSubEl = document.getElementById('out-ia-sub');
  const outQMmEl = document.getElementById('out-q-mm');
  const outQRatioEl = document.getElementById('out-q-ratio');
  const outVolM3El = document.getElementById('out-vol-m3');
  const outDrainHintEl = document.getElementById('out-drain-hint');

  const AREA_KM2 = 27.844;
  const Q_CAP_CMS = 68.62;

  function updateCalc() {
    const cn2 = Number(cnEl.value) || 89;
    const pMm = Number(rainEl.value) || 0;
    const amc = amcEl.value || 'AMC_II';
    const suds = Number(sudsEl.value) || 0;

    const zoneTag = cn2 === 89 ? ' (ม.1 คลองหนองงูเห่า)' : (cn2 === 87 ? ' (ม.2 คลองควาย)' : (cn2 === 90 ? ' (ม.3 ร่วมใจพัฒนา)' : ''));
    if (cnValEl) cnValEl.textContent = `${cn2}${zoneTag}`;
    if (rainValEl) rainValEl.textContent = `${pMm.toFixed(1)} มม.`;
    if (sudsValEl) sudsValEl.textContent = `-${suds} CN`;

    const res = computeScsCnRunoff(pMm, cn2, suds, amc);
    const ratioPct = pMm > 0 ? (res.runoffMm / pMm) * 100 : 0;
    const volMillionM3 = (res.runoffMm / 1000) * AREA_KM2; // (mm/1000 m) * (km2 * 1e6 m2) / 1e6 = (mm/1000) * km2
    const drainHr = (volMillionM3 * 1e6) / (Q_CAP_CMS * 3600);

    if (outCnEffEl) outCnEffEl.textContent = res.effectiveCn.toFixed(1);
    if (outCnNoteEl) outCnNoteEl.textContent = `จาก CN_II = ${cn2}, หัก SuDS -${suds} → โหมด ${amc.replace('_', ' ')}`;
    if (outSIaEl) outSIaEl.textContent = `S = ${res.S_mm.toFixed(1)} มม.`;
    if (outIaSubEl) outIaSubEl.textContent = `I_a = 0.2S = ${res.Ia_mm.toFixed(1)} มม.`;
    if (outQMmEl) outQMmEl.textContent = `${res.runoffMm.toFixed(1)} มม.`;
    if (outQRatioEl) outQRatioEl.textContent = pMm <= res.Ia_mm ? 'ฝน ≤ I_a ยังไม่เกิดน้ำท่า (0%)' : `คิดเป็นน้ำท่า ${ratioPct.toFixed(1)}% ของฝน`;
    if (outVolM3El) outVolM3El.textContent = `${volMillionM3.toFixed(2)} ล้าน ลบ.ม.`;
    if (outDrainHintEl) outDrainHintEl.textContent = `เทียบความจุระบาย 68.6 m³/s ≈ ${drainHr.toFixed(1)} ชม.`;

    document.querySelectorAll('[data-calc-cn]').forEach((b) => {
      b.classList.toggle('active-preset', Number(b.getAttribute('data-calc-cn')) === cn2);
    });
    document.querySelectorAll('[data-calc-rain]').forEach((b) => {
      b.classList.toggle('active-preset', Math.abs(Number(b.getAttribute('data-calc-rain')) - pMm) < 0.05);
    });
  }

  [cnEl, rainEl, amcEl, sudsEl].forEach((el) => {
    el.addEventListener('input', updateCalc);
    el.addEventListener('change', updateCalc);
  });

  document.querySelectorAll('[data-calc-cn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cnEl.value = btn.getAttribute('data-calc-cn');
      updateCalc();
    });
  });

  document.querySelectorAll('[data-calc-rain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rainEl.value = btn.getAttribute('data-calc-rain');
      updateCalc();
    });
  });

  updateCalc();
}

async function initTheoryApp() {
  initMicroCalculator();
  let params = null;
  let demData = null;
  try {
    [params, demData] = await Promise.all([
      loadJson('./data/nongprue_parameters.json'),
      loadJson('./data/nongprue_dem_elevation.json')
    ]);
    renderAhpAndRefs(params);
    mountTheoryVisuals(params);
  } catch (err) {
    console.warn('Fallback theory params used:', err);
    renderAhpAndRefs(null);
    mountTheoryVisuals(null);
  }

  const stageEl = document.getElementById('sec-3d-animation');
  if (stageEl) {
    await mountTheory3dStage({
      containerEl: stageEl,
      demData,
      nongprueParams: params
    });
  }
}

initTheoryApp();
