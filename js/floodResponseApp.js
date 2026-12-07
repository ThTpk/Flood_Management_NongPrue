/**
 * floodResponseApp.js
 * หน้า 6: ข้อมูลพื้นฐานและการเตรียมพร้อมรับมือน้ำท่วม — อบต.หนองปรือ อ.บางพลี จ.สมุทรปราการ
 * โหลดข้อมูลจริงจาก ./data/flood_response_operational_data.json
 */

import { loadJson } from './models/dataLoader.js?v=20261207np6p';

const CITIZEN_STORAGE_KEY = 'nongprue_citizen_prep_v1';
const DATUM_OFFSET_M = 1.84; // ม.รทก. = ร.ส.ท. - 1.84 ม. (ป้อมพระจุลจอมเกล้าฯ GLF001)

const CITIZEN_CHECKLIST_ITEMS = [
  // ก่อนเกิดเหตุ
  { id: 'cit_pre_bag', phase: 'pre', text: 'จัดกระเป๋าฉุกเฉิน 72 ชม. (น้ำดื่ม อาหารแห้ง ยา ไฟฉาย แบตสำรอง เอกสารสำคัญใส่ถุงกันน้ำ)' },
  { id: 'cit_pre_lift', phase: 'pre', text: 'ยกทรัพย์สิน ปลั๊กพ่วง และหนุนเครื่องใช้ไฟฟ้าสูง >= 30 ซม. เหนือระดับน้ำคาดการณ์ + ปิดฝาถังน้ำสำรอง' },
  { id: 'cit_pre_car', phase: 'pre', text: 'เตรียมจุดย้ายรถล่วงหน้าพ้น 5 จุดเสี่ยง (ซอยอุดมทรัพย์, บ้านคลองควาย, ศรัทธาธรรม, นายกสุชาติ, กุหลาบพัฒนา, ถ.ร่วมใจพัฒนา 8) ก่อนน้ำถึง 15–30 ซม.' },
  { id: 'cit_pre_vuln', phase: 'pre', text: 'แจ้งลงทะเบียนกลุ่มเปราะบาง (ผู้ป่วยติดเตียง ผู้สูงอายุ เด็กเล็ก) กับ กอ.ปภ.อบต. 02-136-1726 หรือ รพ.สต. 02-327-2399' },
  // ระหว่างเกิดเหตุ
  { id: 'cit_dur_alert', phase: 'during', text: 'ติดตามสีแจ้งเตือน 5 ระดับ & หอกระจายข่าว 15 จุด และแขวนธงขาวหน้าบ้านเมื่อขอความช่วยเหลือด่วน' },
  { id: 'cit_dur_elec', phase: 'during', text: 'กฎ กฟน. MEA 1130: สับคัตเอาต์ตัดไฟขณะพื้น/มือแห้งเมื่อน้ำเริ่มเข้าบ้าน ห้ามแตะตู้ไฟจมน้ำ (บ้าน 2 ชั้นควรแยกเบรกเกอร์บน-ล่าง)' },
  { id: 'cit_dur_lepto', phase: 'during', text: 'สวมรองเท้าบูตยาง ห้ามเดินเท้าเปล่าป้องกันไข้ฉี่หนู/น้ำกัดเท้า ล้างสบู่ทันทีและเฝ้าไข้สูง/ปวดน่อง 1–2 สัปดาห์' },
  { id: 'cit_dur_snake', phase: 'during', text: 'ส่องไฟฉายตรวจสัตว์มีพิษหนีน้ำ หากถูกกัด "ห้ามกรีดแผล ห้ามใช้ปากดูดพิษ" ล้างสะอาดแล้วโทร 1669 / รพ.ทันที' },
  // หลังน้ำลด
  { id: 'cit_post_photo', phase: 'post', text: 'ถ่ายภาพระดับรอยคราบน้ำบนผนังและทรัพย์สินเสียหายทันที เป็นหลักฐานยื่นขอช่วยเหลือตาม ม.30 พ.ร.บ. ปภ. 2550' },
  { id: 'cit_post_elec', phase: 'post', text: 'ห้ามเปิดเบรกเกอร์/เต้ารับที่เคยจมน้ำทันที ต้องให้ช่างไฟฟ้าตรวจวัดฉนวนความชื้นก่อนใช้งาน' },
  { id: 'cit_post_mwa', phase: 'post', text: 'กฎ กปน. MWA 1125: ปิดก๊อกเช็กมิเตอร์หารอยรั่ว และเปิดน้ำประปาทิ้งจนใสสะอาดก่อนใช้อุปโภคบริโภค (พบท่อแตกโทร 1125)' }
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function verificationBadgeHtml(status, customFieldText = null) {
  if (customFieldText) {
    return `<span class="badge-demo">${escapeHtml(customFieldText)}</span>`;
  }
  if (status === 'verified_public') {
    return `<span class="badge-verified">ข้อมูลจริงยืนยันแล้ว</span>`;
  }
  if (status === 'estimated_from_dem') {
    return `<span class="badge-demo">ประเมินจาก DEM — รอตรวจหน้างาน</span>`;
  }
  return `<span class="badge-unverified">รอสำรวจตรวจวัดจริง (Unverified)</span>`;
}

function formatMissingText(val) {
  const s = String(val ?? '');
  if (!s || s.includes('NOT_FOUND_PUBLIC_NEEDS_SAO_FIELD_VERIFY')) {
    return `<span class="fr-missing-tag">ยังไม่พบข้อมูลสาธารณะ — รอตรวจยืนยันหน้างาน อบต.หนองปรือ</span>`;
  }
  return escapeHtml(s);
}

function initDatumConverter() {
  const rstEl = document.getElementById('fr-rst-input');
  const mslEl = document.getElementById('fr-msl-input');
  const statusEl = document.getElementById('fr-datum-status');
  const presets = Array.from(document.querySelectorAll('[data-rst-preset]'));
  if (!rstEl || !mslEl || !statusEl) return;

  function updateStatus(mslVal, rstVal) {
    presets.forEach((btn) => {
      const p = Number(btn.getAttribute('data-rst-preset'));
      btn.classList.toggle('active-preset', Math.abs(p - rstVal) < 0.015);
    });

    let levelLabel = 'ปกติ (< +1.00 ม.รทก.)';
    let cls = 'is-normal';
    if (mslVal >= 1.70) {
      levelLabel = '⚠️ วิกฤตน้ำทะเลหนุนสูง (>= +1.70 ม.รทก. / ~3.54+ ม. ร.ส.ท.)';
      cls = 'is-critical';
    } else if (mslVal >= 1.50) {
      levelLabel = 'ระดับแจ้งเตือน (+1.50 ถึง +1.69 ม.รทก.)';
      cls = 'is-warning';
    } else if (mslVal >= 1.00) {
      levelLabel = 'ระดับเฝ้าระวัง (+1.00 ถึง +1.49 ม.รทก.)';
      cls = 'is-watch';
    }

    const sign = mslVal >= 0 ? '+' : '';
    statusEl.className = `fr-datum-status ${cls}`;
    statusEl.innerHTML = `<strong>${rstVal.toFixed(2)} ม. ร.ส.ท.</strong> = <strong>${sign}${mslVal.toFixed(2)} ม.รทก.</strong> &nbsp;|&nbsp; ${levelLabel}`;
  }

  rstEl.addEventListener('input', () => {
    const rst = Number(rstEl.value);
    if (!Number.isFinite(rst)) return;
    const msl = rst - DATUM_OFFSET_M;
    mslEl.value = msl.toFixed(2);
    updateStatus(msl, rst);
  });

  mslEl.addEventListener('input', () => {
    const msl = Number(mslEl.value);
    if (!Number.isFinite(msl)) return;
    const rst = msl + DATUM_OFFSET_M;
    rstEl.value = rst.toFixed(2);
    updateStatus(msl, rst);
  });

  presets.forEach((btn) => {
    btn.addEventListener('click', () => {
      const rst = Number(btn.getAttribute('data-rst-preset'));
      const msl = rst - DATUM_OFFSET_M;
      rstEl.value = rst.toFixed(2);
      mslEl.value = msl.toFixed(2);
      updateStatus(msl, rst);
    });
  });

  const initRst = Number(rstEl.value) || 3.64;
  updateStatus(initRst - DATUM_OFFSET_M, initRst);
}

function renderTelemetryAndFlow(data) {
  const tmdEl = document.getElementById('fr-tmd-thresholds');
  const stationsTbody = document.getElementById('fr-stations-tbody');
  const rainGrid = document.getElementById('fr-rain-stations-grid');
  const flowWrap = document.getElementById('fr-flow-chain-wrap');

  const cat1 = data?.cat_1_real_time_telemetry_and_thresholds;
  const cat2 = data?.cat_2_hydraulic_infrastructure_and_flow_chain;

  const tmdCls = cat1?.req_1_2_rain_stations_and_radar?.rainfall_alert_thresholds_mm_1h_3h_24h?.official_tmd_24h_classification_mm;
  if (tmdEl && tmdCls) {
    tmdEl.innerHTML = `
      <strong>เกณฑ์ฝน 24 ชม. กรมอุตุฯ (TMD):</strong>
      <span>เล็กน้อย ${escapeHtml(tmdCls.light)}</span> •
      <span>ปานกลาง ${escapeHtml(tmdCls.moderate)}</span> •
      <span>หนัก ${escapeHtml(tmdCls.heavy)}</span> •
      <span style="color:#b91c1c;font-weight:700;">หนักมาก ${escapeHtml(tmdCls.very_heavy)} มม.</span>
      <div class="muted" style="font-size:0.71rem;margin-top:2px;">${escapeHtml(cat1?.req_1_2_rain_stations_and_radar?.rainfall_alert_thresholds_mm_1h_3h_24h?.operational_short_duration_1h_3h_note || '')}</div>
    `;
  }

  const waterStations = cat1?.req_1_1_water_level_stations?.stations || [];
  const tideStations = cat1?.req_1_3_tide_stations_and_datum?.stations || [];
  if (stationsTbody) {
    const wlRows = waterStations.map((st) => {
      const bankTxt = typeof st.bank_level_m_msl === 'number'
        ? `<strong>+${st.bank_level_m_msl.toFixed(2)} ม.</strong>`
        : formatMissingText(st.bank_level_m_msl);
      const warnTxt = typeof st.warning_and_critical_levels_m_msl === 'object' && st.warning_and_critical_levels_m_msl
        ? Object.entries(st.warning_and_critical_levels_m_msl).map(([k, v]) => `${k === 'note' ? '' : `${k}: `}${v}`).join(' | ')
        : formatMissingText(st.warning_and_critical_levels_m_msl);
      const urlHtml = st.live_url && st.live_url.startsWith('http')
        ? `<a class="ref-link-pill" href="${escapeHtml(st.live_url)}" target="_blank" rel="noopener noreferrer">🌐 ดูค่าระดับสด</a>`
        : `<span class="badge-unverified">ไม่มีโทรมาตรสาธารณะ</span>`;
      const coordTxt = typeof st.lat === 'number' && typeof st.lon === 'number'
        ? `<div class="muted" style="font-size:0.69rem;margin-top:2px;">${st.lat.toFixed(5)}, ${st.lon.toFixed(5)}</div>` : '';

      return `
        <tr data-fr-search="${escapeHtml(`${st.station_code} ${st.station_name_th} ${st.canal_name} ${st.agency_owner} ${st.tambon_amphoe_province}`)}">
          <td><code>${escapeHtml(st.station_code)}</code><div style="margin-top:3px;">${verificationBadgeHtml(st.verification_status)}</div></td>
          <td><strong>${escapeHtml(st.station_name_th)}</strong><div class="muted" style="font-size:0.71rem;">${escapeHtml(st.canal_name || st.tambon_amphoe_province || '')}</div></td>
          <td>${escapeHtml(st.agency_owner)}</td>
          <td style="text-align:right;">${bankTxt}</td>
          <td style="font-size:0.73rem;">${warnTxt}</td>
          <td>${urlHtml}${coordTxt}</td>
        </tr>
      `;
    });

    const tideRows = tideStations.map((ts, i) => {
      const bankTxt = typeof ts.min_bank_m_msl === 'number' ? `<strong>+${ts.min_bank_m_msl.toFixed(2)} ม.</strong>` : formatMissingText('NOT_FOUND_PUBLIC_NEEDS_SAO_FIELD_VERIFY');
      const note = ts.typical_and_critical_high_tide_levels?.critical_high_tide_m_msl || ts.datum_conversion_note;
      const urlHtml = ts.live_telemetry_url && ts.live_telemetry_url.startsWith('http')
        ? `<a class="ref-link-pill" href="${escapeHtml(ts.live_telemetry_url)}" target="_blank" rel="noopener noreferrer">🌊 ดูค่าป้อมพระจุลฯ</a>`
        : `<span class="badge-unverified">รอตรวจสอบหน้างาน</span>`;
      return `
        <tr data-fr-search="${escapeHtml(`${ts.station_name_and_agency} ${ts.location} GLF001 ร.ส.ท. ม.รทก.`)}">
          <td><code>${i === 0 ? 'GLF001' : 'CLD-REF'}</code><div style="margin-top:3px;">${verificationBadgeHtml(ts.verification_status || 'verified_public')}</div></td>
          <td><strong>${escapeHtml(ts.station_name_and_agency)}</strong><div class="muted" style="font-size:0.71rem;">${escapeHtml(ts.location)}</div></td>
          <td>กรมอุทกศาสตร์ ทร. / สสน.</td>
          <td style="text-align:right;">${bankTxt}</td>
          <td style="font-size:0.73rem;">${formatMissingText(note)}</td>
          <td>${urlHtml}</td>
        </tr>
      `;
    });

    stationsTbody.innerHTML = [...wlRows, ...tideRows].join('');
  }

  const rainStations = cat1?.req_1_2_rain_stations_and_radar?.rain_stations || [];
  if (rainGrid) {
    rainGrid.innerHTML = rainStations.map((rs) => `
      <div class="fr-mini-card" data-fr-search="${escapeHtml(`${rs.station_code_and_name} ${rs.agency_owner} ${rs.location}`)}">
        <div class="fr-mini-head">
          <strong>${escapeHtml(rs.station_code_and_name)}</strong>
          ${verificationBadgeHtml(rs.verification_status)}
        </div>
        <div class="muted" style="font-size:0.73rem;">${escapeHtml(rs.agency_owner)} | ${escapeHtml(rs.location)}</div>
        <div style="margin-top:4px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="muted" style="font-size:0.7rem;">พิกัด ${Array.isArray(rs.lat_lon) ? rs.lat_lon.join(', ') : '-'}</span>
          <a class="ref-link-pill" href="${escapeHtml(rs.live_url)}" target="_blank" rel="noopener noreferrer">🌧️ ดูฝนสด</a>
        </div>
      </div>
    `).join('');
  }

  const flow = cat2?.req_2_2_interagency_flow_chain;
  if (flowWrap && flow) {
    const seqHtml = (flow.upstream_to_downstream_sequence || []).map((step) => `<li>${escapeHtml(step)}</li>`).join('');
    const boundRows = Object.entries(flow.jurisdiction_boundaries || {}).map(([area, owner]) => `
      <tr><td><strong>${escapeHtml(area)}</strong></td><td>${escapeHtml(owner)}</td></tr>
    `).join('');
    const bottleHtml = (flow.bottlenecks_and_backwater_mechanisms || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('');

    flowWrap.innerHTML = `
      <div class="fr-two-col">
        <div class="fr-subpanel">
          <h4>เส้นทางการไหลจากต้นน้ำหนองปรือ → อ่าวไทย (8 ลำน้ำ → สถานีสูบปลายทาง)</h4>
          <ol class="fr-step-list">${seqHtml}</ol>
          <div class="theory-note-box" style="margin-top:8px;">
            <strong>จุดคอขวด &amp; กลไกน้ำหนุนย้อน (Backwater):</strong>
            <ul style="margin:4px 0 0 18px;padding:0;">${bottleHtml}</ul>
          </div>
        </div>
        <div class="fr-subpanel">
          <h4>เขตรับผิดชอบการระบายน้ำข้ามหน่วยงานรอบ ต.หนองปรือ</h4>
          <table class="gantt-table" style="font-size:0.74rem;">
            <thead><tr><th style="width:36%;">พื้นที่ / รอยต่อ</th><th>หน่วยงานรับผิดชอบ</th></tr></thead>
            <tbody>${boundRows}</tbody>
          </table>
        </div>
      </div>
    `;
  }
}

function renderCitizenAndUtilities(data) {
  const phasesGrid = document.getElementById('fr-phases-grid');
  const utilGrid = document.getElementById('fr-utilities-grid');
  const progressEl = document.getElementById('fr-prep-progress');
  const resetBtn = document.getElementById('fr-reset-prep');

  let checkedMap = {};
  try {
    checkedMap = JSON.parse(localStorage.getItem(CITIZEN_STORAGE_KEY) || '{}') || {};
  } catch {
    checkedMap = {};
  }

  function saveState() {
    try {
      localStorage.setItem(CITIZEN_STORAGE_KEY, JSON.stringify(checkedMap));
    } catch {
      // Ignore storage quota errors
    }
  }

  function updateProgress() {
    const done = CITIZEN_CHECKLIST_ITEMS.filter((it) => Boolean(checkedMap[it.id])).length;
    const total = CITIZEN_CHECKLIST_ITEMS.length;
    if (progressEl) {
      const pct = Math.round((done / total) * 100);
      progressEl.innerHTML = `ความคืบหน้า Checklist เตรียมพร้อม: <strong>${done} / ${total} ข้อ (${pct}%)</strong>`;
    }
  }

  const sops = data?.cat_4_sops_utilities_relief_and_roads?.req_4_1_pre_during_post_sops;
  const phaseDefs = [
    { key: 'pre', title: 'ระยะ 1: ก่อนน้ำท่วม (เตรียมพร้อมล่วงหน้า)', badge: 'Mitigation & Readiness', borderColor: '#0284c7', officialList: sops?.pre_flood_preparedness || [] },
    { key: 'during', title: 'ระยะ 2: ระหว่างน้ำท่วม (เอาตัวรอด & ป้องกันโรค/ไฟ)', badge: 'Response & Health Safety', borderColor: '#ea580c', officialList: sops?.during_flood_response || [] },
    { key: 'post', title: 'ระยะ 3: หลังน้ำลด (เก็บหลักฐานเยียวยา & ฟื้นฟู)', badge: 'Recovery & Relief M.30', borderColor: '#16a34a', officialList: sops?.post_flood_recovery || [] }
  ];

  if (phasesGrid) {
    phasesGrid.innerHTML = phaseDefs.map((ph) => {
      const checks = CITIZEN_CHECKLIST_ITEMS.filter((it) => it.phase === ph.key).map((it) => `
        <label class="fr-check-item ${checkedMap[it.id] ? 'is-done' : ''}" data-fr-search="${escapeHtml(it.text)}">
          <input type="checkbox" data-cit-id="${it.id}" ${checkedMap[it.id] ? 'checked' : ''} />
          <span>${escapeHtml(it.text)}</span>
        </label>
      `).join('');

      const bullets = ph.officialList.map((t) => `<li data-fr-search="${escapeHtml(t)}">${escapeHtml(t)}</li>`).join('');

      return `
        <div class="fr-phase-card" style="border-top:4px solid ${ph.borderColor};">
          <div class="fr-mini-head">
            <strong>${escapeHtml(ph.title)}</strong>
            <span class="badge-verified">${escapeHtml(ph.badge)}</span>
          </div>
          <div class="fr-checklist-box">${checks}</div>
          <details class="fr-sop-details">
            <summary>ดูข้อปฏิบัติมาตรฐานฉบับเต็ม (แผนฯ 2568 &amp; กรมควบคุมโรค)</summary>
            <ul>${bullets}</ul>
          </details>
        </div>
      `;
    }).join('');

    phasesGrid.querySelectorAll('input[data-cit-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-cit-id');
        checkedMap[id] = cb.checked;
        cb.closest('.fr-check-item')?.classList.toggle('is-done', cb.checked);
        saveState();
        updateProgress();
      });
    });
  }

  resetBtn?.addEventListener('click', () => {
    checkedMap = {};
    saveState();
    phasesGrid?.querySelectorAll('input[data-cit-id]').forEach((cb) => {
      cb.checked = false;
      cb.closest('.fr-check-item')?.classList.remove('is-done');
    });
    updateProgress();
  });
  updateProgress();

  const util = data?.cat_4_sops_utilities_relief_and_roads?.req_4_2_mea_electrical_and_mwa_water_safety;
  if (utilGrid && util) {
    const mea = util.mea_electrical_safety || {};
    const mwa = util.mwa_water_safety || {};
    utilGrid.innerHTML = `
      <div class="ref-item-card" style="border-left-color:#ea580c;" data-fr-search="${escapeHtml(`ไฟฟ้า MEA 1130 บางพลี ${(mea.shutoff_height_and_rules || []).join(' ')}`)}">
        <div class="ref-item-head">
          <span class="ref-item-title">⚡ กฎความปลอดภัยไฟฟ้า — การไฟฟ้านครหลวง (MEA เขตบางพลี)</span>
          <a class="ref-link-pill" href="tel:1130">📞 สายด่วน MEA 1130</a>
        </div>
        <div class="muted" style="font-size:0.73rem;">${escapeHtml(mea.hotline_and_local || '')}</div>
        <ul class="fr-compact-ul">${(mea.shutoff_height_and_rules || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
      </div>
      <div class="ref-item-card" style="border-left-color:#0284c7;" data-fr-search="${escapeHtml(`น้ำประปา MWA 1125 สุวรรณภูมิ ${(mwa.safety_and_reporting_rules || []).join(' ')}`)}">
        <div class="ref-item-head">
          <span class="ref-item-title">🚰 กฎความปลอดภัยน้ำประปา — การประปานครหลวง (MWA สุวรรณภูมิ)</span>
          <a class="ref-link-pill" href="tel:1125">📞 สายด่วน MWA 1125</a>
        </div>
        <div class="muted" style="font-size:0.73rem;">${escapeHtml(mwa.hotline_and_local || '')}</div>
        <ul class="fr-compact-ul">${(mwa.safety_and_reporting_rules || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
      </div>
    `;
  }
}

function renderRoadAndRelief(data) {
  const depthGrid = document.getElementById('fr-road-depths-grid');
  const advGrid = document.getElementById('fr-road-advisories-grid');
  const reliefWrap = document.getElementById('fr-relief-wrap');
  const histTbody = document.getElementById('fr-history-tbody');

  const roadData = data?.cat_4_sops_utilities_relief_and_roads?.req_4_4_road_depth_and_traffic_thresholds;
  const depthColors = [
    { bg: '#f0fdf4', border: '#16a34a', titleColor: '#14532d' },
    { bg: '#fefce8', border: '#eab308', titleColor: '#854d0e' },
    { bg: '#fff7ed', border: '#f97316', titleColor: '#9a3412' },
    { bg: '#fef2f2', border: '#dc2626', titleColor: '#991b1b' }
  ];

  if (depthGrid && roadData) {
    depthGrid.innerHTML = (roadData.vehicle_depth_thresholds_cm || []).map((item, idx) => {
      const c = depthColors[idx % depthColors.length];
      return `
        <div class="fr-depth-card" style="background:${c.bg};border-left:4px solid ${c.border};" data-fr-search="${escapeHtml(`${item.depth_range_cm} ${item.risk_level} ${item.guidance}`)}">
          <div style="font-size:0.86rem;font-weight:700;color:${c.titleColor};">${escapeHtml(item.depth_range_cm)} — ${escapeHtml(item.risk_level)}</div>
          <p style="margin:4px 0 0;font-size:0.75rem;color:#1e293b;line-height:1.45;">${escapeHtml(item.guidance)}</p>
        </div>
      `;
    }).join('');
  }

  if (advGrid && roadData) {
    advGrid.innerHTML = (roadData.nongprue_specific_road_advisories || []).map((ad) => `
      <div class="fr-mini-card" style="border-left:4px solid #dc2626;" data-fr-search="${escapeHtml(`${ad.road_segment} ${ad.characteristics} ${ad.operational_advice}`)}">
        <div style="font-size:0.82rem;font-weight:700;color:#7f1d1d;">🛣️ ${escapeHtml(ad.road_segment)}</div>
        <div class="muted" style="font-size:0.72rem;margin-top:2px;">${escapeHtml(ad.characteristics)}</div>
        <p style="margin:4px 0 0;font-size:0.75rem;color:#0f172a;line-height:1.45;">${escapeHtml(ad.operational_advice)}</p>
      </div>
    `).join('');
  }

  const relief = data?.cat_4_sops_utilities_relief_and_roads?.req_4_3_disaster_relief_compensation_rules;
  if (reliefWrap && relief) {
    const schemesHtml = (relief.regulations_and_rates || []).map((sc) => `
      <div class="fr-relief-kpi" data-fr-search="${escapeHtml(`${sc.scheme_name} ${sc.amount_thb} ${sc.note}`)}">
        <div class="fr-relief-amount">${escapeHtml(sc.scheme_name)}</div>
        <div class="fr-relief-val">${escapeHtml(sc.amount_thb)}</div>
        ${Array.isArray(sc.eligibility_criteria) ? `<ul class="fr-compact-ul">${sc.eligibility_criteria.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>` : ''}
        <div class="muted" style="font-size:0.72rem;margin-top:4px;">${escapeHtml(sc.note || '')}</div>
      </div>
    `).join('');

    const docsHtml = (relief.required_documents || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('');
    const flowHtml = (relief.submission_workflow || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('');

    reliefWrap.innerHTML = `
      <div class="fr-two-col">${schemesHtml}</div>
      <div class="fr-two-col" style="margin-top:8px;">
        <div class="fr-subpanel">
          <h4>เอกสารที่ต้องเตรียมยื่นคำร้อง</h4>
          <ul class="fr-compact-ul">${docsHtml}</ul>
        </div>
        <div class="fr-subpanel">
          <h4>ขั้นตอนยื่นคำร้อง &amp; โอนจ่าย (อบต. → อำเภอ → จังหวัด → ปภ. → ออมสิน)</h4>
          <ol class="fr-step-list">${flowHtml}</ol>
        </div>
      </div>
    `;
  }

  const events = data?.cat_3_history_shelters_and_contacts?.req_3_1_historical_flood_events?.events || [];
  if (histTbody) {
    histTbody.innerHTML = events.map((ev) => `
      <tr data-fr-search="${escapeHtml(`${ev.event_year_month} ${ev.affected_locations} ${ev.cause_summary}`)}">
        <td><strong>${escapeHtml(ev.event_year_month)}</strong></td>
        <td>${escapeHtml(ev.affected_locations)}</td>
        <td>${formatMissingText(ev.reported_flood_depth_cm_or_m)}<div class="muted" style="font-size:0.7rem;margin-top:2px;">${formatMissingText(ev.duration_days_or_hours)}</div></td>
        <td>${escapeHtml(ev.cause_summary)}<div class="muted" style="font-size:0.69rem;margin-top:2px;">ที่มา: ${escapeHtml(ev.source_citation || '')}</div></td>
      </tr>
    `).join('');
  }
}

function renderSheltersAndAssets(data) {
  const sheltersTbody = document.getElementById('fr-shelters-tbody');
  const assetsGrid = document.getElementById('fr-assets-grid');

  const sites = data?.cat_3_history_shelters_and_contacts?.req_3_2_shelter_and_medical_site_audit?.sites || [];
  if (sheltersTbody) {
    sheltersTbody.innerHTML = sites.map((s) => {
      const el = s.elevation_analysis_m_msl || {};
      const groundVal = el.dem_grid_surrounding_m_msl ?? el.dem_grid_m_msl ?? el.dem_point_m_msl ?? null;
      const dsmVal = el.dem_point_dsm_m_msl ?? null;
      const elevSummary = `
        ${groundVal !== null ? `<div>พื้นดิน/รอบข้าง: <strong style="color:#b45309;">+${Number(groundVal).toFixed(2)} ม.รทก.</strong></div>` : ''}
        ${dsmVal !== null ? `<div>DSM อาคาร/ยอดไม้: <code>+${Number(dsmVal).toFixed(2)} ม.รทก.</code></div>` : ''}
        ${typeof el.canal_bank_bkk017_m_msl === 'number' ? `<div>ตลิ่งคลอง BKK017: <strong style="color:#dc2626;">+${el.canal_bank_bkk017_m_msl.toFixed(2)} ม.รทก.</strong></div>` : ''}
        <div class="muted" style="font-size:0.69rem;margin-top:2px;">${escapeHtml(el.dsm_bias_caveat || '')}</div>
      `;
      const contactLine = s.responsible_person_and_phone || s.phone || '-';

      return `
        <tr data-fr-search="${escapeHtml(`${s.site_name} ${s.role_in_eop} ${s.address} ${contactLine}`)}">
          <td><strong>${escapeHtml(s.site_name)}</strong><div style="font-size:0.72rem;color:#0369a1;font-weight:700;">${escapeHtml(s.role_in_eop)}</div><div class="muted" style="font-size:0.7rem;">${escapeHtml(s.address || '')}</div></td>
          <td>${s.capacity_and_area ? `<div><strong>${escapeHtml(s.capacity_and_area)}</strong></div>` : ''}<div style="font-size:0.72rem;">${formatMissingText(contactLine)}</div></td>
          <td style="font-size:0.73rem;">${elevSummary}</td>
          <td style="font-size:0.72rem;">
            <span class="badge-demo" style="display:inline-block;margin-bottom:4px;">รอตรวจรับรองหน้างานโดย กอปภ.อบต.หนองปรือ</span>
            <div>${escapeHtml(s.access_and_cutoff_risk || s.field_status_th || '')}</div>
          </td>
        </tr>
      `;
    }).join('');
  }

  const pumpsData = data?.cat_2_hydraulic_infrastructure_and_flow_chain?.req_2_1_pumps_and_regulators;
  if (assetsGrid && pumpsData) {
    const local = pumpsData.nongprue_sao_local_pumps_and_assets || {};
    const breakdownHtml = (local.breakdown || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('');
    const majorHtml = (pumpsData.major_pumping_stations || []).map((m) => `
      <div class="fr-major-station" data-fr-search="${escapeHtml(`${m.facility_name} ${m.agency_owner} ${m.design_capacity || ''}`)}">
        <div style="font-size:0.8rem;font-weight:700;color:#0c4a6e;">${escapeHtml(m.facility_name)}</div>
        <div class="muted" style="font-size:0.71rem;">${escapeHtml(m.agency_owner)} | ${escapeHtml(m.location || '')}</div>
        <div style="font-size:0.74rem;margin-top:3px;"><strong>ศักยภาพ:</strong> ${escapeHtml(m.design_capacity || m.operational_note || '')}</div>
        ${m.contact_phone ? `<div style="font-size:0.72rem;color:#0369a1;">โทร: ${escapeHtml(m.contact_phone)}</div>` : ''}
      </div>
    `).join('');

    assetsGrid.innerHTML = `
      <div class="fr-subpanel" data-fr-search="${escapeHtml(`${local.pumps_total} ${(local.breakdown || []).join(' ')}`)}">
        <h4>บัญชีเครื่องสูบน้ำและเครื่องจักรกล กอ.ปภ.อบต.หนองปรือ</h4>
        <div class="theory-note-box" style="margin:6px 0;"><strong>ยอดรวม:</strong> ${escapeHtml(local.pumps_total || '17 เครื่อง + ท่อพญานาค 3 + เรือพอนทูน 1')}</div>
        <ul class="fr-compact-ul">${breakdownHtml}</ul>
        <div class="muted" style="font-size:0.71rem;margin-top:4px;">${formatMissingText(local.deployment_locations_note)}</div>
      </div>
      <div class="fr-subpanel">
        <h4>สถานีสูบน้ำหลักระดับกรมชลประทาน &amp; รอยต่อภายนอก</h4>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">${majorHtml}</div>
      </div>
    `;
  }
}

function renderHotlines(data) {
  const hotlinesGrid = document.getElementById('fr-hotlines-grid');
  const contacts = data?.cat_3_history_shelters_and_contacts?.req_3_3_missing_local_contacts?.contacts || [];
  if (!hotlinesGrid) return;

  hotlinesGrid.innerHTML = contacts.map((c, idx) => {
    const phones = Array.isArray(c.phone) ? c.phone : [String(c.phone || '')];
    const phoneButtons = phones.map((raw) => {
      const cleanTel = raw.replace(/[^0-9+]/g, '');
      const copyVal = raw.trim();
      return `
        <span class="fr-phone-chip">
          ${cleanTel ? `<a class="fr-tel-link" href="tel:${escapeHtml(cleanTel)}">📞 ${escapeHtml(raw)}</a>` : `<span>${escapeHtml(raw)}</span>`}
          <button type="button" class="fr-copy-btn" data-copy-phone="${escapeHtml(copyVal)}" title="คัดลอกเบอร์">คัดลอก</button>
        </span>
      `;
    }).join('');
    const radio = c.radio_freq || c.radio_freq_province;

    return `
      <div class="ref-item-card is-agency" data-fr-search="${escapeHtml(`${c.agency} ${phones.join(' ')} ${radio || ''} ${c.address || ''}`)}">
        <div class="ref-item-head">
          <span class="ref-item-title">${idx + 1}. ${escapeHtml(c.agency)}</span>
          ${radio ? `<span class="badge-verified">📻 ${escapeHtml(radio)}</span>` : ''}
        </div>
        <div class="fr-phone-row">${phoneButtons}</div>
        ${c.fax ? `<div class="muted" style="font-size:0.71rem;">แฟกซ์: ${escapeHtml(c.fax)}</div>` : ''}
        ${c.address ? `<div class="muted" style="font-size:0.71rem;">ที่ตั้ง: ${escapeHtml(c.address)}</div>` : ''}
        ${c.note ? `<div class="muted" style="font-size:0.71rem;">หมายเหตุ: ${escapeHtml(c.note)}</div>` : ''}
        <div class="muted" style="font-size:0.68rem;">อ้างอิง: ${escapeHtml(c.source_citation || '')}</div>
      </div>
    `;
  }).join('');

  hotlinesGrid.querySelectorAll('.fr-copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = btn.getAttribute('data-copy-phone') || '';
      try {
        await navigator.clipboard.writeText(val);
        const orig = btn.textContent;
        btn.textContent = 'คัดลอกแล้ว!';
        setTimeout(() => { btn.textContent = orig; }, 1200);
      } catch {
        btn.textContent = val;
      }
    });
  });
}

function initFilters() {
  let activeCat = 'all';
  let query = '';

  const searchInput = document.getElementById('fr-search-input');
  const catBtns = Array.from(document.querySelectorAll('[data-fr-cat]'));
  const sections = Array.from(document.querySelectorAll('[data-fr-section]'));
  const badgeEl = document.getElementById('fr-summary-badge');

  function applyFilter() {
    const q = query.trim().toLowerCase();
    let visibleSections = 0;

    sections.forEach((sec) => {
      const secCat = sec.getAttribute('data-fr-section');
      const catMatch = activeCat === 'all' || secCat === activeCat;

      let searchMatch = true;
      if (q) {
        const items = Array.from(sec.querySelectorAll('[data-fr-search]'));
        if (items.length > 0) {
          let hit = 0;
          items.forEach((it) => {
            const hay = `${it.getAttribute('data-fr-search') || ''} ${it.textContent || ''}`.toLowerCase();
            const show = hay.includes(q);
            it.style.display = show ? '' : 'none';
            if (show) hit += 1;
          });
          searchMatch = hit > 0 || sec.textContent.toLowerCase().includes(q);
        } else {
          searchMatch = sec.textContent.toLowerCase().includes(q);
        }
      } else {
        sec.querySelectorAll('[data-fr-search]').forEach((it) => { it.style.display = ''; });
      }

      const showSec = catMatch && searchMatch;
      sec.style.display = showSec ? '' : 'none';
      if (showSec) visibleSections += 1;
    });

    if (badgeEl) {
      badgeEl.textContent = activeCat === 'all' && !q
        ? 'ข้อมูลรับมือครบ 5 หมวด (อบต.หนองปรือ)'
        : `กำลังแสดง ${visibleSections} / ${sections.length} หมวด`;
    }
  }

  catBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCat = btn.getAttribute('data-fr-cat') || 'all';
      catBtns.forEach((b) => b.classList.toggle('active', b === btn));
      applyFilter();
    });
  });

  searchInput?.addEventListener('input', (e) => {
    query = e.target.value || '';
    applyFilter();
  });

  applyFilter();
}

async function initFloodResponseApp() {
  initDatumConverter();
  try {
    const data = await loadJson('./data/flood_response_operational_data.json');
    renderTelemetryAndFlow(data);
    renderCitizenAndUtilities(data);
    renderRoadAndRelief(data);
    renderSheltersAndAssets(data);
    renderHotlines(data);
    initFilters();
  } catch (err) {
    console.error('Failed loading flood_response_operational_data.json:', err);
    const badgeEl = document.getElementById('fr-summary-badge');
    if (badgeEl) badgeEl.textContent = 'โหลด JSON ไม่สำเร็จ';
    renderCitizenAndUtilities(null);
    initFilters();
  }
}

initFloodResponseApp();
