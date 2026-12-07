/**
 * main.js
 * ตัวควบคุมหน้าหลัก index.html สำหรับ องค์การบริหารส่วนตำบลหนองปรือ (อบต.หนองปรือ) อ.บางพลี จ.สมุทรปราการ
 */

import { loadJson, loadCoreMapDatasets } from './models/dataLoader.js?v=20261207np';
import { computeRainfallAndEws, evaluateBasinHydrology } from './models/hydrology.js?v=20261207np';
import { buildSpatialGrid, runOverland2dSimulation, summarizeDynamicFloodAreas } from './models/overland2d.js?v=20261207np';
import { computeAhpFloodRisk } from './models/ahpRisk.js?v=20261207np';
import { assessInundationByMsl } from './models/inundationMsl.js?v=20261207np';
import { evaluateCanalCapacities } from './models/canalCapacityModel.js?v=20261207np';
import {
  evaluateWorstSignalEscalation,
  loadIcsOpsState,
  saveIcsOpsState,
  resetIcsOpsState
} from './models/icsEscalation.js?v=20261207np';
import { NongPrueGisMap } from './ui/gisMap.js?v=20261207np';
import {
  renderVillageRiskCards,
  renderGovernancePanel,
  renderVerifiedPointsSources
} from './ui/simulationPanel.js?v=20261207np';
import {
  renderIcsEscalationStrip,
  renderIcsCommandPanel
} from './ui/icsCommandPanel.js?v=20261207np';
import { renderCitizenEmergencyView } from './ui/citizenEmergencyView.js?v=20261207np';
import { FloodActionCenter } from './ui/actionCenter.js?v=20261207np';

async function initOverviewApp() {
  const statusBannerEl = document.getElementById('data-status-banner');
  try {
    const [{ nongprueParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData, icsSpecData }, checklists, drainageData, matrixData] = await Promise.all([
      loadCoreMapDatasets(),
      loadJson('./data/action_checklists.json'),
      loadJson('./data/drainage_rainfall_tiers.json'),
      loadJson('./data/incident_action_matrix.json')
    ]);

    const grid = buildSpatialGrid(nongprueParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData);

    // แผนที่หลักเปิดเริ่มต้นเพียง 3 ชั้น (boundary_nongprue, osm_waterways, dem_elevation_msl)
    const gisMap = new NongPrueGisMap(
      document.getElementById('gis-map'),
      document.getElementById('feature-inspector'),
      document.getElementById('coords-readout'),
      nongprueParams,
      demData,
      boundaryGeoJson,
      waterwaysGeoJson,
      drainageData,
      grid
    );

    const actionCenter = new FloodActionCenter(
      document.getElementById('action-center-content'),
      checklists
    );

    renderGovernancePanel(document.getElementById('governance-panel'), nongprueParams);
    renderVerifiedPointsSources(document.getElementById('verified-sources-details'), nongprueParams);

    const defaultSimParams = {
      rain_input_mode: 'rate_duration',
      rain_rate_mmhr: 35,
      rainfall_duration_hr: 3,
      return_period_years: 25,
      amc_mode: 'AMC_II',
      pipe_blockage_ratio: 0.1,
      mannings_n_multiplier: 1.0,
      tailwater_offset_m: 0.2,
      pump_active: true,
      pump_multiplier: 1.0,
      suds_cn_reduction: 0,
      detention_volume_m3: 0
    };

    const rainfall = computeRainfallAndEws(nongprueParams, defaultSimParams);
    const basin = evaluateBasinHydrology(nongprueParams, defaultSimParams, rainfall);
    const canalCapacities = evaluateCanalCapacities(canalModelData, rainfall.rain24hMm, defaultSimParams, 'silted');
    const overlandRes = runOverland2dSimulation(grid, defaultSimParams, rainfall, canalCapacities);
    const dynamicFloodSummary = summarizeDynamicFloodAreas(grid, nongprueParams, canalCapacities, icsSpecData);
    const ahp = computeAhpFloodRisk(grid, nongprueParams, basin, defaultSimParams, rainfall, canalCapacities);
    const mslAssessment = assessInundationByMsl(grid, nongprueParams, demData, boundaryGeoJson, 1.5);

    const simState = {
      rainfall,
      basin,
      ahp,
      canalCapacities,
      overlandMaxDepthM: overlandRes.maxDepthM,
      dynamicFloodSummary
    };

    const overallBadgeEl = document.getElementById('overall-risk-badge');
    if (overallBadgeEl) {
      overallBadgeEl.textContent = `FSI ${ahp.overallFsi.toFixed(2)} — ${ahp.overallClass.label_th}`;
      overallBadgeEl.style.backgroundColor = ahp.overallClass.color;
    }
    renderVillageRiskCards(document.getElementById('village-risk-list'), ahp, nongprueParams);

    const icsStripEl = document.getElementById('ics-escalation-strip');
    const icsCommandPanelEl = document.getElementById('ics-command-panel');
    const citizenPanelEl = document.getElementById('citizen-emergency-panel');
    let opsState = loadIcsOpsState(icsSpecData);
    let activeReportType = 'sitrep';
    let selectedCitizenMoo = 1;

    function computeAndRenderIcs(shouldUpdateMap = false) {
      const escalation = evaluateWorstSignalEscalation({
        rain24hMm: simState.rainfall.rain24hMm,
        canalCapacities: simState.canalCapacities,
        tideDownstreamLevel: opsState.tide_downstream_level,
        waterLevelMsl: 1.5
      });
      const icsState = { escalation, opsState, specData: icsSpecData };

      if (shouldUpdateMap) {
        gisMap.setData(grid, simState, mslAssessment, icsState);
      }

      renderIcsEscalationStrip(icsStripEl, {
        escalation,
        opsState,
        specData: icsSpecData,
        returnPeriodYears: 25,
        onTideChange: (newLvl) => {
          opsState = { ...opsState, tide_downstream_level: newLvl };
          saveIcsOpsState(opsState);
          computeAndRenderIcs(true);
        }
      });

      renderIcsCommandPanel(icsCommandPanelEl, {
        escalation,
        opsState,
        specData: icsSpecData,
        matrixData,
        simState,
        rain24hMm: simState.rainfall.rain24hMm,
        waterLevelMsl: 1.5,
        activeReportType,
        onOpsStateChange: (nextOps) => {
          opsState = nextOps;
          saveIcsOpsState(opsState);
          computeAndRenderIcs(true);
        },
        onResetOpsState: () => {
          opsState = resetIcsOpsState(icsSpecData);
          actionCenter.clearChecked();
          computeAndRenderIcs(true);
        },
        onFocusLocation: (lat, lon, zoom, label) => {
          gisMap.focusCoordinates(lat, lon, zoom, label);
        },
        onSwitchReportType: (repType) => {
          activeReportType = repType;
          computeAndRenderIcs(false);
        }
      });

      renderCitizenEmergencyView(citizenPanelEl, {
        escalation,
        specData: icsSpecData,
        opsState,
        simState,
        mslAssessment,
        selectedMoo: selectedCitizenMoo,
        onSelectMoo: (moo) => {
          selectedCitizenMoo = moo;
          computeAndRenderIcs(false);
        }
      });

      actionCenter.render(simState.rainfall.ews, escalation);
    }

    document.getElementById('input-basemap')?.addEventListener('change', (e) => {
      gisMap.setBasemap(e.target.value);
    });

    document.querySelectorAll('[data-layer]').forEach((cb) => {
      cb.addEventListener('change', () => {
        gisMap.setLayerVisible(cb.getAttribute('data-layer'), cb.checked);
      });
    });

    document.getElementById('btn-zoom-in')?.addEventListener('click', () => gisMap.zoomBy(1.2));
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => gisMap.zoomBy(0.83));
    document.getElementById('btn-zoom-reset')?.addEventListener('click', () => gisMap.resetView());

    const workspaceEl = document.getElementById('workspace-main');
    const expandBtn = document.getElementById('btn-expand-map');
    if (expandBtn && workspaceEl) {
      expandBtn.addEventListener('click', () => {
        const expanded = workspaceEl.classList.toggle('map-expanded');
        expandBtn.classList.toggle('active-expand', expanded);
        expandBtn.textContent = expanded ? '✕ ย่อกลับ' : '⛶ ขยายแผนที่';
        setTimeout(() => {
          if (gisMap.map) {
            gisMap.map.invalidateSize({ animate: false });
            gisMap.resetView();
          }
        }, 60);
      });
    }

    function switchRightTab(tabId) {
      document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === tabId));
      document.getElementById('tab-ics-command').style.display = tabId === 'ics-command' ? 'block' : 'none';
      document.getElementById('tab-risk-action').style.display = tabId === 'risk-action' ? 'block' : 'none';
      document.getElementById('tab-governance').style.display = tabId === 'governance' ? 'block' : 'none';
    }

    let lastOfficialTab = 'ics-command';
    document.querySelectorAll('[data-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const role = btn.getAttribute('data-role');
        document.querySelectorAll('[data-role]').forEach((b) => b.classList.toggle('active', b === btn));
        const isCitizen = role === 'citizen';
        document.body.classList.toggle('citizen-mode', isCitizen);
        actionCenter.setRole(role);
        if (isCitizen) {
          switchRightTab('risk-action');
        } else {
          switchRightTab(lastOfficialTab);
        }
        setTimeout(() => {
          if (gisMap.map) gisMap.map.invalidateSize({ animate: false });
        }, 60);
      });
    });

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tabId = btn.getAttribute('data-tab');
        lastOfficialTab = tabId;
        switchRightTab(tabId);
      });
    });

    computeAndRenderIcs(true);
  } catch (err) {
    console.error(err);
    if (statusBannerEl) {
      statusBannerEl.className = 'status-banner error';
      statusBannerEl.innerHTML = `<strong>ไม่สามารถโหลดไฟล์ข้อมูล JSON:</strong> ${err.message} — หากเปิดผ่าน <code>file://</code> กรุณาเปิดผ่าน Local HTTP Server หรือ GitHub Pages`;
    }
  }
}

initOverviewApp();
