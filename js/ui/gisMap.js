/**
 * gisMap.js
 * แผนที่ GIS จริงของ องค์การบริหารส่วนตำบลหนองปรือ (อบต.หนองปรือ) อำเภอบางพลี จังหวัดสมุทรปราการ ด้วย Leaflet
 * - แนวเขตจริง ต.หนองปรือ (GeoJSON รหัส DOPA 110309 | 27.844 ตร.กม.)
 * - ผืนความสูงและชั้นข้อมูลแบบ Smooth Bilinear Interpolated Raster (L.imageOverlay ตัดขอบตามแนวเขตจริง ไม่มี L.rectangle)
 * - เส้นชั้นความสูง Lowland Contour Lines ([0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 5.0] ม.รทก.) และแนวขอบน้ำท่วม (Flood Shoreline)
 */

import { bilinearSample, pointInBoundary } from '../models/overland2d.js';
import { ROAD_STATUS_META } from '../models/icsEscalation.js';

function latToMercY(latDeg) {
  const rad = (latDeg * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function mercYToLat(y) {
  return (360 / Math.PI) * (Math.atan(Math.exp(y)) - Math.PI / 4);
}

function lerpColor(c1, c2, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k)
  ];
}

function sampleColorRamp(stops, val) {
  if (val <= stops[0][0]) return stops[0][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (val <= v1) {
      return lerpColor(c0, c1, (val - v0) / (v1 - v0 || 1));
    }
  }
  return stops[stops.length - 1][1];
}

const DEM_COLOR_STOPS = [
  [0.0, [14, 165, 233]],  // ฟ้าเข้ม (ลุ่มต่ำมาก <0.8 ม.รทก.)
  [0.8, [34, 197, 94]],   // เขียว (0.8–1.5 ม.)
  [1.5, [132, 204, 22]],  // เขียวอ่อน (1.5–2.5 ม.)
  [2.5, [234, 179, 8]],   // เหลือง (2.5–4.0 ม.)
  [4.0, [249, 115, 22]],  // ส้ม (4.0–6.0 ม.)
  [6.0, [185, 28, 28]]    // แดงเข้ม (>6.0 ม.รทก. คัน/พื้นที่ถมสูง)
];

const FSI_COLOR_STOPS = [
  [1.0, [34, 197, 94]],
  [2.0, [132, 204, 22]],
  [3.0, [234, 179, 8]],
  [4.0, [249, 115, 22]],
  [5.0, [239, 68, 68]]
];

const LULC_COLOR_STOPS = [
  [1.0, [21, 128, 61]],
  [2.0, [101, 163, 13]],
  [3.0, [163, 230, 53]],
  [4.0, [244, 114, 182]],
  [5.0, [100, 116, 139]]
];

const STATIC_DEM_CONTOUR_LEVELS = [0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 5.0];

/**
 * Marching Squares สำหรับสกัดเส้นชั้นความสูง (Contour Segments) ที่ระดับ threshold
 */
function buildContourPolylines(field, fineRows, fineCols, lats, lngs, threshold, boundaryRings) {
  const segs = [];
  const interp = (a, b, va, vb) => {
    const denom = vb - va;
    if (Math.abs(denom) < 1e-9) return (a + b) * 0.5;
    const t = Math.max(0, Math.min(1, (threshold - va) / denom));
    return a + (b - a) * t;
  };

  for (let r = 0; r < fineRows - 1; r++) {
    const lat0 = lats[r];
    const lat1 = lats[r + 1];
    for (let c = 0; c < fineCols - 1; c++) {
      const lng0 = lngs[c];
      const lng1 = lngs[c + 1];

      const vTL = field[r * fineCols + c];
      const vTR = field[r * fineCols + (c + 1)];
      const vBR = field[(r + 1) * fineCols + (c + 1)];
      const vBL = field[(r + 1) * fineCols + c];

      const idx =
        (vTL >= threshold ? 8 : 0) |
        (vTR >= threshold ? 4 : 0) |
        (vBR >= threshold ? 2 : 0) |
        (vBL >= threshold ? 1 : 0);
      if (idx === 0 || idx === 15) continue;

      const top = [lat0, interp(lng0, lng1, vTL, vTR)];
      const right = [interp(lat0, lat1, vTR, vBR), lng1];
      const bot = [lat1, interp(lng0, lng1, vBL, vBR)];
      const left = [interp(lat0, lat1, vTL, vBL), lng0];

      const pairs = [];
      switch (idx) {
        case 1: case 14: pairs.push([left, bot]); break;
        case 2: case 13: pairs.push([bot, right]); break;
        case 3: case 12: pairs.push([left, right]); break;
        case 4: case 11: pairs.push([top, right]); break;
        case 5: pairs.push([left, top], [bot, right]); break;
        case 6: case 9: pairs.push([top, bot]); break;
        case 7: case 8: pairs.push([left, top]); break;
        case 10: pairs.push([top, right], [left, bot]); break;
      }

      for (const [p1, p2] of pairs) {
        const midLat = (p1[0] + p2[0]) * 0.5;
        const midLng = (p1[1] + p2[1]) * 0.5;
        if (!boundaryRings?.length || pointInBoundary(midLng, midLat, boundaryRings)) {
          segs.push([p1, p2]);
        }
      }
    }
  }
  return segs;
}

export function createSharedRasterCache(grid) {
  const W = 540;
  const H = 560;
  const { min_lng, max_lng, min_lat, max_lat } = grid.bounds;
  const yMercMin = latToMercY(min_lat);
  const yMercMax = latToMercY(max_lat);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mctx = maskCanvas.getContext('2d');
  mctx.clearRect(0, 0, W, H);

  if (grid.boundaryRings && grid.boundaryRings.length > 0) {
    mctx.fillStyle = '#000000';
    mctx.beginPath();
    for (const ring of grid.boundaryRings) {
      ring.forEach(([lon, lat], i) => {
        const px = ((lon - min_lng) / (max_lng - min_lng)) * (W - 1);
        const py = ((yMercMax - latToMercY(lat)) / (yMercMax - yMercMin)) * (H - 1);
        if (i === 0) mctx.moveTo(px, py);
        else mctx.lineTo(px, py);
      });
      mctx.closePath();
    }
    mctx.fill();
  } else {
    mctx.fillStyle = '#000000';
    mctx.fillRect(0, 0, W, H);
  }

  const maskPixels = mctx.getImageData(0, 0, W, H).data;
  const activeIndices = [];
  const cols = grid.cols;
  const rows = grid.rows;
  const dLng = (max_lng - min_lng) / cols;
  const dLat = (max_lat - min_lat) / rows;

  const total = W * H;
  const c0Arr = new Uint8Array(total);
  const c1Arr = new Uint8Array(total);
  const r0Arr = new Uint8Array(total);
  const r1Arr = new Uint8Array(total);
  const txArr = new Float32Array(total);
  const tyArr = new Float32Array(total);
  const elevArr = new Float32Array(total);

  for (let py = 0; py < H; py++) {
    const yMerc = yMercMax - (py / (H - 1)) * (yMercMax - yMercMin);
    const lat = mercYToLat(yMerc);
    const rowF = Math.max(0, Math.min(rows - 1, (max_lat - lat) / dLat - 0.5));
    const r0 = Math.floor(rowF);
    const r1 = Math.min(rows - 1, r0 + 1);
    const ty = rowF - r0;

    for (let px = 0; px < W; px++) {
      const pIdx = py * W + px;
      if (maskPixels[pIdx * 4 + 3] < 64) continue;
      activeIndices.push(pIdx);

      const lng = min_lng + (px / (W - 1)) * (max_lng - min_lng);
      const colF = Math.max(0, Math.min(cols - 1, (lng - min_lng) / dLng - 0.5));
      const c0 = Math.floor(colF);
      const c1 = Math.min(cols - 1, c0 + 1);
      const tx = colF - c0;

      c0Arr[pIdx] = c0;
      c1Arr[pIdx] = c1;
      r0Arr[pIdx] = r0;
      r1Arr[pIdx] = r1;
      txArr[pIdx] = tx;
      tyArr[pIdx] = ty;

      const v00 = grid.cells[r0 * cols + c0].elevationM;
      const v10 = grid.cells[r0 * cols + c1].elevationM;
      const v01 = grid.cells[r1 * cols + c0].elevationM;
      const v11 = grid.cells[r1 * cols + c1].elevationM;
      elevArr[pIdx] = (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
    }
  }

  const fCols = 96;
  const fRows = 100;
  const fLats = [];
  const fLngs = [];
  for (let r = 0; r < fRows; r++) fLats.push(max_lat - (r / (fRows - 1)) * (max_lat - min_lat));
  for (let c = 0; c < fCols; c++) fLngs.push(min_lng + (c / (fCols - 1)) * (max_lng - min_lng));
  const fDem = new Float32Array(fRows * fCols);
  for (let r = 0; r < fRows; r++) {
    for (let c = 0; c < fCols; c++) {
      fDem[r * fCols + c] = bilinearSample(grid, fLats[r], fLngs[c], (cell) => cell.elevationM);
    }
  }

  return {
    W, H, cols, activeIndices, maskPixels,
    c0Arr, c1Arr, r0Arr, r1Arr, txArr, tyArr, elevArr,
    workCanvas: maskCanvas,
    workCtx: mctx,
    staticDemUrl: null,
    staticDemContours: null,
    contourGrid: { fCols, fRows, fLats, fLngs, fDem }
  };
}

function renderRasterDataUrl(rc, pixelColorFn) {
  const imgData = rc.workCtx.createImageData(rc.W, rc.H);
  const data = imgData.data;

  for (let i = 0; i < rc.activeIndices.length; i++) {
    const pIdx = rc.activeIndices[i];
    const rgba = pixelColorFn(pIdx, rc);
    if (!rgba || rgba[3] === 0) continue;
    const off = pIdx * 4;
    data[off] = rgba[0];
    data[off + 1] = rgba[1];
    data[off + 2] = rgba[2];
    data[off + 3] = rgba[3];
  }

  rc.workCtx.putImageData(imgData, 0, 0);
  return rc.workCanvas.toDataURL('image/png');
}

function sampleBilinearOnPixel(grid, rc, pIdx, accessor) {
  const cols = rc.cols;
  const c0 = rc.c0Arr[pIdx], c1 = rc.c1Arr[pIdx];
  const r0 = rc.r0Arr[pIdx], r1 = rc.r1Arr[pIdx];
  const tx = rc.txArr[pIdx], ty = rc.tyArr[pIdx];
  const v00 = accessor(grid.cells[r0 * cols + c0]);
  const v10 = accessor(grid.cells[r0 * cols + c1]);
  const v01 = accessor(grid.cells[r1 * cols + c0]);
  const v11 = accessor(grid.cells[r1 * cols + c1]);
  return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
}

function initLeafletBaseAndPanes(containerEl, center, boundaryGeoJson, { zoomControl = false } = {}) {
  const L = window.L;
  const map = L.map(containerEl, {
    center: [center.lat, center.lon],
    zoom: 13,
    zoomControl
  });

  const rasterPane = map.createPane('rasterPane');
  rasterPane.style.zIndex = 350;
  const waterwayPane = map.createPane('waterwayPane');
  waterwayPane.style.zIndex = 430;
  const highlightPane = map.createPane('highlightPane');
  highlightPane.style.zIndex = 460;
  const icsPane = map.createPane('icsPane');
  icsPane.style.zIndex = 475;

  const basemaps = {
    osm: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }),
    satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 18,
      attribution: 'Tiles &copy; Esri'
    }),
    topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17,
      attribution: '&copy; OpenTopoMap (CC-BY-SA)'
    })
  };
  basemaps.osm.addTo(map);
  L.control.scale({ metric: true, imperial: false }).addTo(map);

  let boundaryBounds = null;
  if (boundaryGeoJson) {
    boundaryBounds = L.geoJSON(boundaryGeoJson).getBounds();
    map.fitBounds(boundaryBounds, { padding: [18, 18] });
  }
  return { map, basemaps, boundaryBounds };
}

function drawBoundaryGeoJsonLayer(L, boundaryGeoJson, targetGroup, onClick = null) {
  if (!boundaryGeoJson) return;
  const layer = L.geoJSON(boundaryGeoJson, {
    style: {
      color: '#7e22ce',
      weight: 3.0,
      opacity: 0.95,
      fillColor: '#a855f7',
      fillOpacity: 0.03
    }
  }).bindTooltip('แนวเขต อบต.หนองปรือ อ.บางพลี จ.สมุทรปราการ (DOPA 110309 | 27.844 ตร.กม.)', { sticky: true });
  if (onClick) {
    layer.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      onClick();
    });
  }
  layer.addTo(targetGroup);
}

function drawDynamicFloodOverlayGroup(L, grid, rc, simState, imageBounds, targetGroup) {
  const dynMaxDepth = simState?.overlandMaxDepthM || 0;
  if (dynMaxDepth < 0.08) return;
  const dynFloodUrl = renderRasterDataUrl(rc, (pIdx) => {
    const d = sampleBilinearOnPixel(grid, rc, pIdx, (c) => Number(c.depthEstM) || 0);
    if (d < 0.08) return null;
    const rgb = sampleColorRamp([
      [0.08, [125, 211, 252]],
      [0.10, [56, 189, 248]],
      [0.30, [2, 132, 199]],
      [0.60, [29, 78, 216]],
      [1.00, [126, 34, 206]]
    ], d);
    const alpha = d < 0.10 ? Math.round(90 + ((d - 0.08) / 0.02) * 55) : Math.round(Math.min(205, 145 + d * 48));
    return [rgb[0], rgb[1], rgb[2], alpha];
  });
  L.imageOverlay(dynFloodUrl, imageBounds, { interactive: false, pane: 'rasterPane' }).addTo(targetGroup);

  const { fCols, fRows, fLats, fLngs } = rc.contourGrid;
  const fDepth = new Float32Array(fRows * fCols);
  for (let r = 0; r < fRows; r++) {
    for (let c = 0; c < fCols; c++) {
      fDepth[r * fCols + c] = bilinearSample(grid, fLats[r], fLngs[c], (cell) => Number(cell.depthEstM) || 0);
    }
  }
  const dynShorelineSegs = buildContourPolylines(fDepth, fRows, fCols, fLats, fLngs, 0.10, grid.boundaryRings);
  if (dynShorelineSegs.length > 0) {
    L.polyline(dynShorelineSegs, {
      pane: 'waterwayPane',
      color: '#0369a1',
      weight: 2.0,
      opacity: 0.9,
      dashArray: '4,3'
    })
      .bindTooltip('แนวขอบเขตน้ำท่วมแบบจำลอง (ฝน × เวลา) ระดับลึก >= 10 ซม.', { sticky: true })
      .addTo(targetGroup);
  }
}

function drawMslFloodOverlayGroup(L, grid, rc, mslAssessment, imageBounds, targetGroup) {
  const floodLevel = mslAssessment?.floodLevelMsl ?? 1.5;
  const floodUrl = renderRasterDataUrl(rc, (pIdx) => {
    const depth = floodLevel - rc.elevArr[pIdx];
    if (depth <= 0) return null;
    const rgb = sampleColorRamp([
      [0.0, [56, 189, 248]],
      [0.5, [2, 132, 199]],
      [1.5, [29, 78, 216]],
      [3.0, [49, 46, 129]]
    ], depth);
    return [rgb[0], rgb[1], rgb[2], 172];
  });
  L.imageOverlay(floodUrl, imageBounds, { interactive: false, pane: 'rasterPane' }).addTo(targetGroup);

  const { fCols, fRows, fLats, fLngs, fDem } = rc.contourGrid;
  const shorelineSegs = buildContourPolylines(fDem, fRows, fCols, fLats, fLngs, floodLevel, grid.boundaryRings);
  if (shorelineSegs.length > 0) {
    L.polyline(shorelineSegs, {
      color: '#1e3a8a',
      weight: 2.3,
      opacity: 0.92
    })
      .bindTooltip(`แนวขอบเขตน้ำท่วมที่ระดับ +${floodLevel.toFixed(1)} ม.รทก.`, { sticky: true })
      .addTo(targetGroup);
  }
}

export class NongPrueGisMap {
  constructor(mapContainerEl, inspectorEl, coordsReadoutEl, nongprueParams, demData, boundaryGeoJson, waterwaysGeoJson, drainageData, grid, sharedRasterCache = null) {
    this.container = mapContainerEl;
    this.inspectorEl = inspectorEl;
    this.coordsReadoutEl = coordsReadoutEl;
    this.nongprueParams = nongprueParams;
    this.demData = demData;
    this.boundaryGeoJson = boundaryGeoJson;
    this.waterwaysGeoJson = waterwaysGeoJson;
    this.drainageData = drainageData;
    this.grid = grid;

    // ค่าเริ่มต้นแผนที่หลักเปิดเพียง 3 ชั้นข้อมูลเท่านั้น: แนวเขต อบต.หนองปรือ, ลำน้ำจริง OSM, และความสูง DEM m MSL
    this.layers = {
      boundary_nongprue: true,
      osm_waterways: true,
      dem_elevation_msl: true,
      canal_overflow_zones: false,
      dynamic_rain_flood: false,
      inundation_msl: false,
      flood_risk_heatmap: false,
      verified_points: false,
      pumping_stations_ref: false,
      canal_flow: false,
      land_use: false,
      twi_layer: false,
      ics_command_posts: false,
      ics_shelter_candidates: false,
      ics_road_crossings: false,
      ics_pump_sandbag_deployments: false
    };

    this.simState = null;
    this.mslAssessment = null;
    this.icsState = null;
    this.map = null;
    this.basemaps = {};
    this.activeBasemapKey = 'osm';
    this.overlayGroups = {};
    this.boundaryBounds = null;
    this.rasterCache = sharedRasterCache || createSharedRasterCache(grid);
    this.osmLayerById = new Map();
    this.schematicLayerByCanalId = new Map();
    this.highlightGroup = null;

    this._initLeaflet();
  }

  _buildRasterDataUrl(pixelColorFn) {
    return renderRasterDataUrl(this.rasterCache, pixelColorFn);
  }

  _sampleBilinearOnPixel(pIdx, accessor) {
    return sampleBilinearOnPixel(this.grid, this.rasterCache, pIdx, accessor);
  }

  _initLeaflet() {
    if (typeof window.L === 'undefined') {
      this.container.innerHTML = '<div style="padding:20px;color:#b91c1c;">ไม่สามารถโหลด Leaflet Map ได้ (อาจไม่มีอินเทอร์เน็ต)</div>';
      return;
    }
    const L = window.L;
    const center = this.nongprueParams.spatial_reference.map_center;
    const base = initLeafletBaseAndPanes(this.container, center, this.boundaryGeoJson, { zoomControl: false });
    this.map = base.map;
    this.basemaps = base.basemaps;
    this.boundaryBounds = base.boundaryBounds;

    for (const key of Object.keys(this.layers)) {
      this.overlayGroups[key] = L.layerGroup();
      if (this.layers[key]) {
        this.overlayGroups[key].addTo(this.map);
      }
    }
    this.highlightGroup = L.layerGroup().addTo(this.map);

    this.map.on('mousemove', (e) => {
      if (this.coordsReadoutEl) {
        const elev = this._lookupElevationAt(e.latlng.lat, e.latlng.lng);
        const inside = pointInBoundary(e.latlng.lng, e.latlng.lat, this.grid.boundaryRings);
        const zoneTag = inside ? 'ในเขต ต.หนองปรือ' : 'นอกเขต ต.หนองปรือ';
        const elevText = elev !== null ? ` | ความสูง ~${elev.toFixed(2)} ม.รทก.` : '';
        this.coordsReadoutEl.textContent = `EPSG:4326 | ${e.latlng.lat.toFixed(5)}°N, ${e.latlng.lng.toFixed(5)}°E${elevText} (${zoneTag})`;
      }
    });

    this.map.on('click', (e) => {
      this._inspectCoordinate(e.latlng.lat, e.latlng.lng);
    });
  }

  _lookupElevationAt(lat, lng) {
    if (!this.grid) return null;
    const { min_lng, max_lng, min_lat, max_lat } = this.grid.bounds;
    if (lng < min_lng || lng > max_lng || lat < min_lat || lat > max_lat) return null;
    return bilinearSample(this.grid, lat, lng, (c) => c.elevationM);
  }

  setBasemap(key) {
    if (!this.map || !this.basemaps[key] || key === this.activeBasemapKey) return;
    if (this.basemaps[this.activeBasemapKey]) {
      this.map.removeLayer(this.basemaps[this.activeBasemapKey]);
    }
    this.basemaps[key].addTo(this.map);
    this.activeBasemapKey = key;
  }

  setLayerVisible(layerId, visible) {
    this.layers[layerId] = visible;
    if (!this.map || !this.overlayGroups[layerId]) return;
    if (visible) {
      this.overlayGroups[layerId].addTo(this.map);
    } else {
      this.map.removeLayer(this.overlayGroups[layerId]);
    }
  }

  _renderCanalInspector(canalResult, focusArea = null) {
    if (!this.inspectorEl || !canalResult) return;
    const geomBadge = canalResult.is_demo_geometry
      ? '<span class="badge-demo">Demo Geometry (รอสำรวจเส้น)</span>'
      : '<span class="badge-verified">ข้อมูลจริง OSM+DEM</span>';
    const paramBadge = '<span class="badge-demo">Demo Cross-Section</span>';
    const areaBlock = focusArea
      ? `<div class="citation-line" style="margin-top:4px;"><strong>จุดล้นที่เลือก:</strong> ${focusArea.area_name_th} (${focusArea.moo}) | <strong>ถนนกระทบ:</strong> ${focusArea.road_impact} | <strong>สถานะพิกัด:</strong> ${focusArea.coord_status === 'verified_reference_point' ? 'พิกัดอ้างอิงจริง' : 'ประมาณการตามแนวคลอง'}</div>`
      : `<div class="citation-line" style="margin-top:4px;"><strong>พื้นที่เสี่ยงล้นตลิ่ง:</strong> ${(canalResult.overflowAreas || []).map((a) => `${a.area_name_th} (${a.moo})`).join('; ')}</div>`;

    const condLabel = canalResult.canalCondition === 'clean' ? 'คลองสะอาด (ขุดลอก)' : 'คลองตื้นเขิน/สิ่งกีดขวาง';
    const rainMm = this.simState?.canalCapacities?.rain24hMm ?? 0;

    this.inspectorEl.innerHTML = `
      <div class="inspector-title">${canalResult.name_th} ${geomBadge} ${paramBadge}</div>
      <div class="inspector-meta">
        <span>สถานะ (ฝน ${rainMm.toFixed(0)} มม. | ${condLabel}): <strong style="color:${canalResult.loadStatus.color}">${canalResult.loadStatus.label_th} (${canalResult.loadPct.toFixed(0)}%)</strong></span>
        <span>ความจุ Q<sub>bankfull</sub>: <strong>${canalResult.qBankfullCms.toFixed(2)} ลบ.ม./วิ</strong> (สะอาด ${canalResult.qBankfullCleanCms.toFixed(1)} / ตื้นเขิน ${canalResult.qBankfullSiltedCms.toFixed(1)})</span>
        <span>น้ำไหลเข้า Q<sub>in</sub>: <strong>${canalResult.qInCms.toFixed(2)} ลบ.ม./วิ</strong></span>
        <span>น้ำล้นสะสม: <strong>${(canalResult.overflowVolumeM3 / 1000).toFixed(1)} พัน ลบ.ม.</strong></span>
        <span>เกณฑ์ฝนเริ่มล้น P<sub>crit,24h</sub>: <strong>${canalResult.pCritActiveMm.toFixed(1)} มม.</strong> (ตื้นเขิน ${canalResult.pCritSiltedMm.toFixed(1)} / สะอาด ${canalResult.pCritCleanMm.toFixed(1)} มม.)</span>
        <span>ความยาว/ลาดชัน (L/S): <strong>${canalResult.length_m.toLocaleString()} ม. / ${canalResult.slope_s.toFixed(5)}</strong></span>
      </div>
      ${areaBlock}
      <p class="inspector-note"><strong>แหล่งอ้างอิง:</strong> ${canalResult.geometry_source} | หน้าตัดออกแบบ (${canalResult.design_cross_section.bottom_width_m}×${canalResult.design_cross_section.bank_depth_m} ม., n=${canalResult.effectiveManningN.toFixed(3)}) ใช้เพื่อการจำลองจนกว่าจะรังวัดจริง</p>
    `;
  }

  focusCanalOverflow(canalResult) {
    if (!this.map || !canalResult) return;
    const L = window.L;
    if (this.highlightGroup) this.highlightGroup.clearLayers();

    if (!this.layers.canal_overflow_zones) {
      this.setLayerVisible('canal_overflow_zones', true);
    }
    if (canalResult.osm_way_ids?.length > 0 && !this.layers.osm_waterways) {
      this.setLayerVisible('osm_waterways', true);
    }

    const focusPoints = [];
    const matchedLayers = [];
    for (const wayStr of canalResult.osm_way_ids || []) {
      const osmNum = Number(String(wayStr).replace('way/', ''));
      const layer = this.osmLayerById.get(osmNum);
      if (layer) matchedLayers.push(layer);
    }

    for (const l of matchedLayers) {
      const gj = l.toGeoJSON();
      L.geoJSON(gj, {
        pane: 'highlightPane',
        style: { color: '#facc15', weight: 7, opacity: 0.85 }
      }).addTo(this.highlightGroup);
    }

    const areas = canalResult.overflowAreas || [];
    areas.forEach((area, idx) => {
      focusPoints.push([area.lat, area.lon]);
      L.circleMarker([area.lat, area.lon], {
        radius: 14,
        color: '#facc15',
        weight: 3.5,
        dashArray: area.is_demo_geometry ? '5,3' : null,
        fillColor: canalResult.loadStatus.color,
        fillOpacity: 0.45
      })
        .bindTooltip(
          `${area.area_name_th} — ${canalResult.loadStatus.short_th} (${canalResult.loadPct.toFixed(0)}% | เกณฑ์ล้น ${canalResult.pCritActiveMm.toFixed(1)} มม.)`,
          { permanent: idx === 0, direction: 'top', className: canalResult.isOverflowing ? 'map-label-flooded' : 'map-label-normal' }
        )
        .addTo(this.highlightGroup);
    });

    if (focusPoints.length > 0) {
      if (matchedLayers.length > 0) {
        const grp = L.featureGroup([...matchedLayers, ...focusPoints.map((pt) => L.marker(pt))]);
        this.map.fitBounds(grp.getBounds(), { padding: [50, 50], maxZoom: 15 });
      } else if (focusPoints.length === 1) {
        this.map.setView(focusPoints[0], 14);
      } else {
        this.map.fitBounds(focusPoints, { padding: [60, 60], maxZoom: 14 });
      }
    }

    this._renderCanalInspector(canalResult, areas[0] || null);
  }

  focusCoordinates(lat, lon, zoom = 15, label = null) {
    if (!this.map) return;
    const L = window.L;
    if (this.highlightGroup) this.highlightGroup.clearLayers();
    this.map.setView([lat, lon], zoom);
    const halo = L.circleMarker([lat, lon], {
      pane: 'highlightPane',
      radius: 15,
      color: '#facc15',
      weight: 4,
      fillColor: '#facc15',
      fillOpacity: 0.3
    });
    if (label) {
      halo.bindTooltip(label, { permanent: true, direction: 'top', className: 'map-label-normal' });
    }
    halo.addTo(this.highlightGroup);
  }

  zoomBy(delta) {
    if (!this.map) return;
    if (delta > 1) this.map.zoomIn();
    else this.map.zoomOut();
  }

  resetView() {
    if (!this.map) return;
    if (this.boundaryBounds) {
      this.map.fitBounds(this.boundaryBounds, { padding: [20, 20] });
    } else {
      const center = this.nongprueParams.spatial_reference.map_center;
      this.map.setView([center.lat, center.lon], 13);
    }
  }

  setData(grid, simState, mslAssessment, icsState = undefined) {
    this.grid = grid;
    this.simState = simState;
    this.mslAssessment = mslAssessment;
    if (icsState !== undefined) this.icsState = icsState;
    this.render();
  }

  _inspectBoundary() {
    const meta = this.boundaryGeoJson?.metadata || {};
    this.inspectorEl.innerHTML = `
      <div class="inspector-title">${meta.name_th || 'แนวเขตองค์การบริหารส่วนตำบลหนองปรือ'} <span class="badge-verified">ขอบเขตจริง DOPA ${meta.code || '110309'}</span></div>
      <div class="inspector-meta">
        <span>พื้นที่อ้างอิง: <strong>${meta.area_sqkm_ref || 27.844} ตร.กม.</strong></span>
        <span>ขอบเขตปกครอง: <strong>อ.บางพลี จ.สมุทรปราการ (ม.1–ม.3)</strong></span>
      </div>
      <p class="inspector-note"><strong>แหล่งอ้างอิง:</strong> GeoThai/boundaries (รหัส DOPA 110309) &amp; chingchai/OpenGISData-Thailand</p>
    `;
  }

  _inspectCoordinate(lat, lng) {
    if (!this.grid) return;
    const { min_lng, max_lng, min_lat, max_lat } = this.grid.bounds;
    if (lng < min_lng || lng > max_lng || lat < min_lat || lat > max_lat) return;

    const elevM = bilinearSample(this.grid, lat, lng, (c) => c.elevationM);
    const slopePct = bilinearSample(this.grid, lat, lng, (c) => c.slopePct);
    const twiVal = bilinearSample(this.grid, lat, lng, (c) => c.twi);
    const fsiVal = bilinearSample(this.grid, lat, lng, (c) => c.fsiScore || 2.5);
    const inside = pointInBoundary(lng, lat, this.grid.boundaryRings);

    const dLng = (max_lng - min_lng) / this.grid.cols;
    const dLat = (max_lat - min_lat) / this.grid.rows;
    const col = Math.min(this.grid.cols - 1, Math.max(0, Math.floor((lng - min_lng) / dLng)));
    const row = Math.min(this.grid.rows - 1, Math.max(0, Math.floor((max_lat - lat) / dLat)));
    const cell = this.grid.cells[row * this.grid.cols + col];
    const village = this.simState?.ahp?.villageSummaries?.find((v) => v.id === cell.villageId) || null;
    const lulcItem = this.nongprueParams.hydrology_and_hydraulics.scs_cn_table_tr55.classes.find((c) => c.id === cell.lulcClass);

    const floodLevel = this.mslAssessment?.floodLevelMsl ?? 1.5;
    const depthM = Math.max(0, floodLevel - elevM);
    const mslStatus = depthM > 0
      ? `<strong style="color:#1d4ed8">ท่วมลึก ${depthM.toFixed(2)} ม.</strong> (ที่ระดับ +${floodLevel.toFixed(1)} ม.รทก.)`
      : `<strong style="color:#16a34a">พ้นน้ำ +${(elevM - floodLevel).toFixed(2)} ม.</strong>`;

    const dynDepthM = Math.max(0, bilinearSample(this.grid, lat, lng, (c) => Number(c.depthEstM) || 0));
    const dynColor = dynDepthM >= 1.0 ? '#7e22ce' : (dynDepthM >= 0.6 ? '#dc2626' : (dynDepthM >= 0.3 ? '#ea580c' : (dynDepthM >= 0.1 ? '#0284c7' : '#16a34a')));
    const dynStatus = dynDepthM >= 0.1
      ? `<strong style="color:${dynColor}">ท่วม ~${(dynDepthM * 100).toFixed(0)} ซม. (${dynDepthM.toFixed(2)} ม.)</strong>`
      : `<strong style="color:#16a34a">ไม่ท่วมขัง (${(dynDepthM * 100).toFixed(1)} ซม.)</strong>`;

    this.inspectorEl.innerHTML = `
      <div class="inspector-title">พิกัด ${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E (${inside ? 'ในเขต ต.หนองปรือ' : 'นอกเขต ต.หนองปรือ'}) — ${village ? village.name : ''} <span class="badge-verified">Bilinear DEM จริง m MSL</span></div>
      <div class="inspector-meta">
        <span>น้ำท่วมจำลอง (ฝน×เวลา): ${dynStatus}</span>
        <span>ความสูงพื้นที่: <strong>+${elevM.toFixed(2)} ม.รทก. (m MSL)</strong></span>
        <span>สถานะอ้างอิง ม.รทก.: ${mslStatus}</span>
        <span>ระยะห่างลำน้ำ: <strong>${cell.distToCanalM.toFixed(0)} ม.</strong> (D<sub>d</sub> = ${cell.drainageDensityKmSq.toFixed(2)} กม./ตร.กม.)</span>
        ${cell.isCanalOverflowArea ? `<span>น้ำล้นตลิ่ง (≤450 ม.): <strong style="color:#dc2626">+${(cell.overbankDepthM * 100).toFixed(0)} ซม.</strong></span>` : ''}
        <span>FSI (AHP): <strong>${fsiVal.toFixed(2)}</strong></span>
        <span>ความลาดชัน: <strong>${slopePct.toFixed(2)}%</strong></span>
        <span>TWI: <strong>${twiVal.toFixed(2)}</strong></span>
        <span>LULC (สาธิต): <strong>${lulcItem?.name_th || cell.lulcClass}</strong></span>
      </div>
      <p class="inspector-note"><strong>แหล่งอ้างอิง:</strong> ${this.demData?._meta?.source || 'Copernicus DEM GLO-90'}, ลำน้ำ OSM 267 features + แบบจำลอง D8/SCS-CN/Manning &amp; ขอบเขต GeoThai (DOPA 110309)</p>
    `;
  }

  _inspectVerifiedPoint(pt) {
    const vSummary = this.simState?.ahp?.villageSummaries?.find((v) => v.id === pt.id);
    const mslItem = this.mslAssessment?.verifiedAssessment?.find((a) => a.id === pt.id);
    const floodLevel = this.mslAssessment?.floodLevelMsl ?? 1.5;

    let extraHtml = '';
    if (mslItem) {
      extraHtml += `<span>ความสูงพื้นดิน: <strong>+${mslItem.groundMsl.toFixed(2)} ม.รทก. (m MSL)</strong></span>`;
      extraHtml += mslItem.isFlooded
        ? `<span>ที่ระดับ +${floodLevel.toFixed(1)} ม.รทก.: <strong style="color:#dc2626">ท่วมลึก ${mslItem.depthM.toFixed(2)} ม.</strong></span>`
        : `<span>ที่ระดับ +${floodLevel.toFixed(1)} ม.รทก.: <strong style="color:#16a34a">ปลอดภัย (+${mslItem.clearanceM.toFixed(2)} ม.)</strong></span>`;
    }
    if (vSummary) {
      extraHtml += `<span>FSI (AHP): <strong style="color:${vSummary.fsiClass.color}">${vSummary.fsiScore.toFixed(2)} (${vSummary.fsiClass.label_th})</strong></span>`;
    }

    this.inspectorEl.innerHTML = `
      <div class="inspector-title">${pt.name_th} <span class="badge-verified">พิกัดจริง (Verified)</span></div>
      <div class="inspector-meta">
        <span>พิกัด: <strong>${pt.lat.toFixed(5)}°N, ${pt.lon.toFixed(5)}°E</strong></span>
        ${extraHtml}
      </div>
      <p class="inspector-note">${pt.address || pt.notes || ''} | <strong>แหล่งอ้างอิง:</strong> ${pt.source} &amp; Copernicus DEM (m MSL)</p>
    `;
  }

  render() {
    if (!this.map || typeof window.L === 'undefined' || !this.grid) return;
    const L = window.L;
    const rc = this.rasterCache;
    const { min_lat, max_lat, min_lng, max_lng } = this.grid.bounds;
    const imageBounds = [[min_lat, min_lng], [max_lat, max_lng]];

    Object.values(this.overlayGroups).forEach((g) => g.clearLayers());

    drawBoundaryGeoJsonLayer(L, this.boundaryGeoJson, this.overlayGroups.boundary_nongprue, () => this._inspectBoundary());

    // 1.5 Layer: โครงข่ายคลองและแหล่งน้ำจริงจาก OpenStreetMap (267 features)
    this.osmLayerById.clear();
    this.schematicLayerByCanalId.clear();
    if (this.waterwaysGeoJson?.features) {
      const catNames = {
        river: 'คลองสายหลัก (River)',
        canal: 'คลองระบายน้ำ (Canal)',
        stream: 'ลำราง / คูสาขา',
        drain: 'คลองส่ง–ระบายน้ำ / คูระบาย (Drain)',
        ditch: 'คูน้ำริมทาง (Ditch)',
        reservoir: 'สระ/แก้มลิงกักเก็บน้ำ',
        basin: 'บ่อหน่วงน้ำ / บ่อปรับเสถียร'
      };
      const labelWayIds = new Set([844325224, 1263432052, 297768482, 183556059, 351847470, 183565797, 116847249, 116577073]);
      const shortLabels = {
        844325224: 'คลองหนองงูเห่า',
        1263432052: 'คลองควาย',
        297768482: 'คลองบางน้ำจืด',
        183556059: 'คลองเทวะตรง',
        351847470: 'คลองบางนา',
        183565797: 'คลองท้องคุ้ง',
        116847249: 'คลองจระเข้ใหญ่',
        116577073: 'คลองบางโฉลง'
      };

      const canalMapByWay = this.simState?.canalCapacities?.canalByOsmWayId || null;

      L.geoJSON(this.waterwaysGeoJson, {
        pane: 'waterwayPane',
        interactive: false,
        filter: (feat) => ['river', 'canal', 'stream', 'drain'].includes(feat.properties?.category),
        style: (feat) => {
          const cat = feat.properties?.category;
          const isModeled = Boolean(canalMapByWay?.has(feat.properties?.osm_id));
          return {
            color: '#ffffff',
            weight: isModeled ? 6.4 : (cat === 'river' ? 5.0 : 3.2),
            opacity: 0.72
          };
        }
      }).addTo(this.overlayGroups.osm_waterways);

      L.geoJSON(this.waterwaysGeoJson, {
        pane: 'waterwayPane',
        style: (feat) => {
          const osmId = feat.properties?.osm_id;
          const modeledCanal = canalMapByWay?.get(osmId);
          if (modeledCanal) {
            const weight = modeledCanal.isOverflowing ? 5.0 : (modeledCanal.loadRatio >= 0.80 ? 4.2 : 3.6);
            return {
              color: modeledCanal.loadStatus.color,
              weight,
              opacity: 0.98
            };
          }
          const cat = feat.properties?.category;
          const inPoly = feat.properties?.in_nongprue_poly;
          if (cat === 'river') return { color: '#1d4ed8', weight: inPoly ? 3.8 : 3.0, opacity: 0.94 };
          if (cat === 'canal') return { color: '#0284c7', weight: 2.6, opacity: 0.9 };
          if (cat === 'drain' || cat === 'stream') return { color: '#0ea5e9', weight: 1.9, opacity: 0.85 };
          if (cat === 'ditch') return { color: '#38bdf8', weight: 1.4, opacity: 0.78 };
          if (cat === 'reservoir') return { color: '#0369a1', weight: 1.4, fillColor: '#0284c7', fillOpacity: 0.34 };
          if (cat === 'basin') return { color: '#0ea5e9', weight: 1.3, fillColor: '#38bdf8', fillOpacity: 0.36 };
          return { color: '#0284c7', weight: 1.2, fillColor: '#38bdf8', fillOpacity: 0.28 };
        },
        onEachFeature: (feat, layer) => {
          const p = feat.properties || {};
          if (p.osm_id) this.osmLayerById.set(p.osm_id, layer);

          const modeledCanal = canalMapByWay?.get(p.osm_id);
          const hasOsmName = Boolean(p.name && p.name.trim());
          const displayName = hasOsmName
            ? p.name
            : (shortLabels[p.osm_id] || `${catNames[p.category] || p.category} (ไม่ระบุแท็กชื่อใน OSM)`);

          const statusSuffix = modeledCanal
            ? ` [${modeledCanal.loadStatus.short_th} ${modeledCanal.loadPct.toFixed(0)}%]`
            : '';

          if (labelWayIds.has(p.osm_id)) {
            layer.bindTooltip(`${shortLabels[p.osm_id] || displayName}${statusSuffix}`, {
              permanent: true,
              direction: 'center',
              className: modeledCanal?.isOverflowing ? 'map-label-flooded' : 'map-label-water'
            });
          } else {
            layer.bindTooltip(`${displayName}${statusSuffix} [OSM]`, { sticky: true });
          }

          layer.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            if (modeledCanal) {
              this._renderCanalInspector(modeledCanal);
              return;
            }
            const nameBadge = hasOsmName
              ? '<span class="badge-verified">มีชื่อใน OSM</span>'
              : '<span class="badge-demo">ไม่ระบุแท็กชื่อใน OSM</span>';
            this.inspectorEl.innerHTML = `
              <div class="inspector-title">${displayName} ${nameBadge}</div>
              <div class="inspector-meta">
                <span>ประเภท: <strong>${catNames[p.category] || p.category}</strong></span>
                <span>OSM ID: <strong>way/${p.osm_id}</strong></span>
                <span>ในแนวเขต ต.หนองปรือ: <strong>${p.in_nongprue_poly ? 'ใช่' : 'ลุ่มน้ำ/พื้นที่เชื่อมต่อ อ.บางพลี'}</strong></span>
              </div>
              <p class="inspector-note"><strong>แหล่งอ้างอิง:</strong> OpenStreetMap contributors via Overpass API</p>
            `;
          });
        }
      }).addTo(this.overlayGroups.osm_waterways);
    }

    // 1.6 Layer: จุดเสี่ยงคลองล้นตลิ่ง 8 สาย
    const overflowZones = this.simState?.canalCapacities?.overflowZones || [];
    for (const area of overflowZones) {
      const color = area.loadStatus.color;
      if (area.isOverflowing) {
        L.circleMarker([area.lat, area.lon], {
          radius: 15,
          color: '#dc2626',
          weight: 2,
          opacity: 0.7,
          fillColor: '#ef4444',
          fillOpacity: 0.22,
          interactive: false
        }).addTo(this.overlayGroups.canal_overflow_zones);
      }

      const ptMarker = L.circleMarker([area.lat, area.lon], {
        radius: area.isOverflowing ? 9.5 : 8,
        color: '#ffffff',
        weight: 2,
        dashArray: area.is_demo_geometry ? '3,2' : null,
        fillColor: color,
        fillOpacity: 0.95
      });

      const tooltipText = [
        `<strong>${area.area_name_th}</strong> (${area.moo})`,
        `คลอง: ${area.canal_name_th.split(' (')[0]}`,
        `ถนน: ${area.road_impact}`,
        `ภาระน้ำ: ${area.loadStatus.short_th} (${(area.loadRatio * 100).toFixed(0)}%) | เริ่มล้น: ${area.pCritActiveMm.toFixed(1)} มม.`
      ].join('<br>');

      ptMarker.bindTooltip(tooltipText, { sticky: true, direction: 'top' });
      ptMarker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        const canalObj = this.simState?.canalCapacities?.canals?.find((c) => c.id === area.canal_id);
        if (canalObj) this._renderCanalInspector(canalObj, area);
      });
      ptMarker.addTo(this.overlayGroups.canal_overflow_zones);
    }

    // 2. Layer: ความสูงพื้นที่จากระดับน้ำทะเล (Lowland DEM 0–6+ ม.รทก.)
    if (!rc.staticDemUrl) {
      rc.staticDemUrl = this._buildRasterDataUrl((pIdx) => {
        const rgb = sampleColorRamp(DEM_COLOR_STOPS, rc.elevArr[pIdx]);
        return [rgb[0], rgb[1], rgb[2], 145];
      });
    }
    L.imageOverlay(rc.staticDemUrl, imageBounds, { interactive: false, pane: 'rasterPane' }).addTo(this.overlayGroups.dem_elevation_msl);

    if (!rc.staticDemContours) {
      const { fCols, fRows, fLats, fLngs, fDem } = rc.contourGrid;
      rc.staticDemContours = [];
      for (const level of STATIC_DEM_CONTOUR_LEVELS) {
        const segs = buildContourPolylines(fDem, fRows, fCols, fLats, fLngs, level, this.grid.boundaryRings);
        if (segs.length > 0) rc.staticDemContours.push({ level, segs });
      }
    }
    for (const { level, segs } of rc.staticDemContours) {
      const isMajor = Number.isInteger(level);
      L.polyline(segs, {
        color: isMajor ? '#334155' : '#64748b',
        weight: isMajor ? 1.4 : 0.75,
        opacity: isMajor ? 0.72 : 0.45,
        interactive: isMajor
      })
        .bindTooltip(`เส้นชั้นความสูง +${level.toFixed(1)} ม.รทก. (m MSL)`, { sticky: true })
        .addTo(this.overlayGroups.dem_elevation_msl);
    }

    // 3A & 3B: ผืนน้ำท่วมจำลอง ฝน×เวลา และ ม.รทก.
    drawDynamicFloodOverlayGroup(L, this.grid, rc, this.simState, imageBounds, this.overlayGroups.dynamic_rain_flood);
    drawMslFloodOverlayGroup(L, this.grid, rc, this.mslAssessment, imageBounds, this.overlayGroups.inundation_msl);

    // 4. Layer: แผนที่ความเสี่ยง AHP FSI 5 ระดับ
    const fsiUrl = this._buildRasterDataUrl((pIdx) => {
      const fsi = this._sampleBilinearOnPixel(pIdx, (c) => c.fsiScore || 2.5);
      const rgb = sampleColorRamp(FSI_COLOR_STOPS, fsi);
      return [rgb[0], rgb[1], rgb[2], 148];
    });
    L.imageOverlay(fsiUrl, imageBounds, { interactive: false, pane: 'rasterPane' }).addTo(this.overlayGroups.flood_risk_heatmap);

    // 5. Layer: การใช้ที่ดิน LULC
    const lulcUrl = this._buildRasterDataUrl((pIdx) => {
      const val = this._sampleBilinearOnPixel(pIdx, (c) => c.lulcNumeric || 3);
      const rgb = sampleColorRamp(LULC_COLOR_STOPS, val);
      return [rgb[0], rgb[1], rgb[2], 130];
    });
    L.imageOverlay(lulcUrl, imageBounds, { interactive: false, pane: 'rasterPane' }).addTo(this.overlayGroups.land_use);

    // 6. Layer: ดัชนี TWI
    const twiUrl = this._buildRasterDataUrl((pIdx) => {
      const twi = this._sampleBilinearOnPixel(pIdx, (c) => c.twi || 7);
      const t = Math.min(1, Math.max(0, (twi - 4) / 10));
      return [14, 165, 233, Math.round(35 + t * 155)];
    });
    L.imageOverlay(twiUrl, imageBounds, { interactive: false, pane: 'rasterPane' }).addTo(this.overlayGroups.twi_layer);

    // 7. Layer: ทางหลวงหลักสังเขป & ทิศทางไหล D8
    const polylines = this.nongprueParams.spatial_reference.demo_schematic_polylines || { highways: [], canals: [] };
    for (const hwy of polylines.highways || []) {
      L.polyline(hwy.coordinates, { color: '#44403c', weight: 3.6, dashArray: '8, 5' })
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.inspectorEl.innerHTML = `
            <div class="inspector-title">${hwy.name_th} <span class="badge-demo">Demo / Schematic Geometry</span></div>
            <div class="inspector-meta"><span>บทบาท: <strong>${hwy.role}</strong></span></div>
            <p class="inspector-note">${polylines.warning_th || ''}</p>
          `;
        })
        .addTo(this.overlayGroups.canal_flow);
    }

    for (const cell of this.grid.cells) {
      if (!cell.inBoundary) continue;
      if (cell.row % 2 !== 0 || cell.col % 2 !== 0) continue;
      const [vx, vy] = cell.flowVec;
      if (vx === 0 && vy === 0) continue;
      const endLat = cell.lat - vy * 0.0024;
      const endLng = cell.lng + vx * 0.0024;
      L.polyline([[cell.lat, cell.lng], [endLat, endLng]], {
        color: '#0e7490',
        weight: 1.4,
        opacity: 0.72
      }).addTo(this.overlayGroups.canal_flow);
    }

    // 8. Layer: จุดอ้างอิงจริง 9 จุด (verified_points) & สถานีสูบน้ำปลายทาง
    for (const pt of this.nongprueParams.spatial_reference.verified_points || []) {
      const mslItem = this.mslAssessment?.verifiedAssessment?.find((a) => a.id === pt.id);
      const isFlooded = mslItem?.isFlooded;
      const targetGroup = pt.category === 'drainage_pump'
        ? this.overlayGroups.pumping_stations_ref
        : this.overlayGroups.verified_points;

      let fillColor = '#7c3aed';
      if (pt.category === 'drainage_pump') fillColor = '#0369a1';
      else if (pt.category === 'village') fillColor = isFlooded ? '#dc2626' : '#16a34a';
      else if (pt.category === 'administration') fillColor = isFlooded ? '#dc2626' : '#7c3aed';
      else if (pt.category === 'landmark' || pt.category === 'airport_flood_zone') fillColor = '#0f766e';

      const mslTxt = mslItem ? `+${mslItem.groundMsl.toFixed(2)} ม.รทก.` : '';
      const statusTxt = mslItem
        ? (isFlooded ? `ท่วม ${mslItem.depthM.toFixed(2)} ม.` : 'พ้นน้ำ')
        : '';

      const marker = L.circleMarker([pt.lat, pt.lon], {
        radius: pt.category === 'administration' ? 9 : 7.5,
        color: '#ffffff',
        weight: 2,
        fillColor,
        fillOpacity: 0.95
      });

      const shortName = pt.name_th.split(' (')[0];
      marker.bindTooltip(`${shortName} (${mslTxt} | ${statusTxt})`, {
        permanent: pt.category === 'village' || pt.category === 'administration',
        direction: 'top',
        className: isFlooded ? 'map-label-flooded' : 'map-label-normal'
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        this._inspectVerifiedPoint(pt);
      });
      marker.addTo(targetGroup);
    }

    // 9. 4 Operational ICS Layers
    if (this.icsState?.specData && this.icsState?.opsState) {
      const { specData, opsState, escalation } = this.icsState;
      const opLayers = specData.gis_operational_layers || [];
      const cmdDef = opLayers.find((l) => l.layer_id === 'ics_command_posts');
      const shDef = opLayers.find((l) => l.layer_id === 'ics_shelter_candidates');
      const roadDef = opLayers.find((l) => l.layer_id === 'ics_road_crossings');
      const pumpDef = opLayers.find((l) => l.layer_id === 'ics_pump_sandbag_deployments');
      const vElevMap = this.demData?.verified_points_msl || {};

      for (const cp of cmdDef?.features || []) {
        const isPrimary = cp.role === 'PRIMARY_COMMAND_POST';
        const warn = isPrimary && escalation?.commandPostWarning?.needsRelocationWarning;
        const cpElev = cp.dem_elevation_m_msl ?? (isPrimary ? vElevMap.sao_nongprue_office : vElevMap.rajvinit_suvarnabhumi_udomsap) ?? 1.89;
        if (warn) {
          L.circleMarker([cp.lat, cp.lon], {
            pane: 'icsPane',
            radius: 17,
            color: '#dc2626',
            weight: 2.5,
            fillColor: '#ef4444',
            fillOpacity: 0.25,
            interactive: false
          }).addTo(this.overlayGroups.ics_command_posts);
        }
        const m = L.circleMarker([cp.lat, cp.lon], {
          pane: 'icsPane',
          radius: isPrimary ? 9.5 : 8,
          color: '#ffffff',
          weight: 2.5,
          dashArray: cp.requires_field_verification_by_sao ? '4,3' : null,
          fillColor: warn ? '#dc2626' : (isPrimary ? '#1e3a8a' : '#0f766e'),
          fillOpacity: 0.96
        });
        const ttText = warn
          ? `⚠️ สนง. อบต.หนองปรือ (+${Number(cpElev).toFixed(2)} ม.): เตรียมย้ายขึ้นชั้นบน / รร.ราชวินิตสุวรรณภูมิ`
          : `${isPrimary ? '🏛️ กอปภ.อบต.หนองปรือ' : '🏕️ จุดสำรอง รร.ราชวินิตฯ'} (+${Number(cpElev).toFixed(2)} ม.รทก.)`;
        m.bindTooltip(ttText, {
          permanent: Boolean(warn),
          sticky: !warn,
          direction: 'top',
          className: warn ? 'map-label-flooded' : 'map-label-normal'
        });
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.inspectorEl.innerHTML = `
            <div class="inspector-title">${cp.name_th} ${cp.is_verified_location ? '<span class="badge-verified">จุดจริง อบต.หนองปรือ</span>' : '<span class="badge-demo">รอตรวจหน้างาน</span>'}</div>
            <div class="inspector-meta">
              <span>ความสูง DEM: <strong>+${Number(cpElev).toFixed(2)} ม.รทก.</strong></span>
              ${cp.phone ? `<span>โทร: <strong>${cp.phone}</strong></span>` : ''}
            </div>
            <p class="inspector-note">${isPrimary ? (escalation?.commandPostWarning?.message_th || '') : 'โรงเรียนราชวินิตสุวรรณภูมิ (+3.37 ม.รทก.) สำหรับย้ายศูนย์สำรองกรณีฉุกเฉิน'}</p>
          `;
        });
        m.addTo(this.overlayGroups.ics_command_posts);
      }

      const allShelters = [
        ...(shDef?.features || []),
        ...(opsState.custom_shelters || []).filter((s) => Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lon)))
      ];
      for (const sh of allShelters) {
        const st = opsState.shelters?.[sh.id] || sh;
        const verified = Boolean(st.verified_by_sao);
        const checksDone = Array.isArray(st.checklist_5) ? st.checklist_5.filter(Boolean).length : 0;
        const cap = Number(st.capacity_people) || 0;
        const ev = Number(st.current_evacuees) || 0;
        const shElev = sh.dem_elevation_m_msl
          ?? (sh.id === 'shelter_cand_ratchawinit_suvarnabhumi' ? vElevMap.rajvinit_suvarnabhumi_udomsap
            : (sh.id === 'shelter_cand_wat_nongprue' ? vElevMap.wat_nongprue : vElevMap.bangna_trat_km18));

        const m = L.circleMarker([Number(sh.lat), Number(sh.lon)], {
          pane: 'icsPane',
          radius: 9,
          color: verified ? '#ffffff' : '#b45309',
          weight: 2.5,
          dashArray: verified ? null : '4,3',
          fillColor: verified ? '#16a34a' : '#fef3c7',
          fillOpacity: 0.95
        });
        m.bindTooltip(
          `${verified ? '✔ ศูนย์พักพิง (รับรองแล้ว)' : '⏳ รอตรวจรับรองหน้างาน'}: ${sh.name_th} (${shElev ? `+${Number(shElev).toFixed(2)} ม.` : '-'})`,
          { sticky: true, direction: 'top' }
        );
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.inspectorEl.innerHTML = `
            <div class="inspector-title">${sh.name_th} ${verified ? '<span class="badge-verified">ตรวจรับรองแล้ว</span>' : '<span class="badge-demo">รอตรวจรับรองหน้างาน</span>'}</div>
            <div class="inspector-meta">
              <span>พื้นที่: <strong>${sh.moo ? `ม.${sh.moo}` : 'นอกเขต ต.หนองปรือ'}</strong></span>
              <span>ความสูง DEM: <strong>${shElev ? `+${Number(shElev).toFixed(2)} ม.รทก.` : '-'}</strong></span>
              <span>ตรวจเกณฑ์ 5 ข้อ: <strong>${checksDone}/5 ข้อ</strong></span>
              <span>ความจุ/ผู้พักพิง: <strong>${ev}/${cap} คน</strong></span>
            </div>
            <p class="inspector-note">สามารถตรวจรับรอง 5 ข้อหน้างานได้ที่แท็บ "บัญชาการ ICS"</p>
          `;
        });
        m.addTo(this.overlayGroups.ics_shelter_candidates);
      }

      for (const rd of roadDef?.features || []) {
        const code = opsState.road_statuses?.[rd.id] || rd.default_status || 'OPEN';
        const rMeta = ROAD_STATUS_META[code] || ROAD_STATUS_META.OPEN;
        const m = L.circleMarker([rd.lat, rd.lon], {
          pane: 'icsPane',
          radius: 8,
          color: '#0f172a',
          weight: 2,
          fillColor: rMeta.color,
          fillOpacity: 0.95
        });
        m.bindTooltip(`🛣️ ${rd.name_th}: <strong>${rMeta.label_th}</strong>`, { sticky: true, direction: 'top' });
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.inspectorEl.innerHTML = `
            <div class="inspector-title">จุดตัดถนน: ${rd.name_th} <span class="matrix-pill" style="background:${rMeta.badgeBg};color:${rMeta.badgeText};border:1px solid ${rMeta.color};">${rMeta.label_th}</span></div>
            <div class="inspector-meta">
              <span>พื้นที่: <strong>${rd.moo}</strong></span>
              <span>หน่วยงานรับผิดชอบ: <strong>${rd.road_agency}</strong></span>
            </div>
            <p class="inspector-note">${rd.source_note || ''} — เปลี่ยนสถานะเปิด/ปิดถนนได้ที่แท็บ "บัญชาการ ICS"</p>
          `;
        });
        m.addTo(this.overlayGroups.ics_road_crossings);
      }

      for (const pz of pumpDef?.seed_zones || []) {
        const res = opsState.resources_by_zone?.[pz.zone_id] || {};
        const pStatus = res.pump_status || 'STANDBY';
        const col = pStatus === 'FAULT' ? '#dc2626' : (pStatus === 'RUNNING' ? '#0d9488' : '#0284c7');
        const m = L.circleMarker([pz.lat, pz.lon], {
          pane: 'icsPane',
          radius: 8.5,
          color: '#ffffff',
          weight: 2,
          fillColor: col,
          fillOpacity: 0.94
        });
        m.bindTooltip(
          `⚙️ ${pz.name_th}: สูบ ${res.pumps_count || 0} เครื่อง (${Number(res.total_pump_cms || 0).toFixed(1)} m³/s) | ${pStatus} | กระสอบ ${(res.sandbags_deployed || 0).toLocaleString()} ใบ`,
          { sticky: true, direction: 'top' }
        );
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.inspectorEl.innerHTML = `
            <div class="inspector-title">${pz.name_th} ${res.is_user_verified_inventory ? '<span class="badge-verified">ยอดตรวจนับหน้างานจริง</span>' : '<span class="badge-demo">ค่าตั้งต้นแบบจำลอง</span>'}</div>
            <div class="inspector-meta">
              <span>เครื่องสูบน้ำ: <strong>${res.pumps_count || 0} เครื่อง (${Number(res.total_pump_cms || 0).toFixed(1)} m³/s)</strong></span>
              <span>สถานะสูบ: <strong>${pStatus}</strong></span>
              <span>กระสอบทราย: <strong>${(res.sandbags_deployed || 0).toLocaleString()} ใบ</strong></span>
              <span>เรือ / รถยกสูง: <strong>${res.boats_count || 0} ลำ / ${res.trucks_count || 0} คัน</strong></span>
            </div>
            <p class="inspector-note">${pz.note_th}</p>
          `;
        });
        m.addTo(this.overlayGroups.ics_pump_sandbag_deployments);
      }
    }
  }
}

/**
 * แผนที่แยกสำหรับหน้าวิเคราะห์ ฝน×เวลา (model_flood) และ น้ำท่วม ม.รทก. (msl_flood)
 */
export class SplitFloodMap {
  constructor({ containerEl, mode, nongprueParams, boundaryGeoJson, waterwaysGeoJson, grid, sharedRasterCache }) {
    this.container = containerEl;
    this.mode = mode;
    this.nongprueParams = nongprueParams;
    this.boundaryGeoJson = boundaryGeoJson;
    this.waterwaysGeoJson = waterwaysGeoJson;
    this.grid = grid;
    this.rasterCache = sharedRasterCache || createSharedRasterCache(grid);

    this.map = null;
    this.basemaps = {};
    this.activeBasemapKey = 'osm';
    this.boundaryBounds = null;
    this.overlayGroup = null;
    this.highlightGroup = null;
    this.simState = null;
    this.mslAssessment = null;

    this._init();
  }

  _init() {
    if (!this.container || typeof window.L === 'undefined') return;
    const L = window.L;
    const center = this.nongprueParams.spatial_reference.map_center;
    const base = initLeafletBaseAndPanes(this.container, center, this.boundaryGeoJson, { zoomControl: true });
    this.map = base.map;
    this.basemaps = base.basemaps;
    this.boundaryBounds = base.boundaryBounds;
    this.overlayGroup = L.layerGroup().addTo(this.map);
    this.highlightGroup = L.layerGroup().addTo(this.map);
  }

  setBasemap(key) {
    if (!this.map || !this.basemaps[key] || key === this.activeBasemapKey) return;
    if (this.basemaps[this.activeBasemapKey]) this.map.removeLayer(this.basemaps[this.activeBasemapKey]);
    this.basemaps[key].addTo(this.map);
    this.activeBasemapKey = key;
  }

  invalidateSize() {
    if (this.map) this.map.invalidateSize({ animate: false });
  }

  focusCoordinates(lat, lon, zoom = 15, label = null) {
    if (!this.map) return;
    const L = window.L;
    if (this.highlightGroup) this.highlightGroup.clearLayers();
    this.map.setView([lat, lon], zoom);
    const halo = L.circleMarker([lat, lon], {
      pane: 'highlightPane',
      radius: 14,
      color: '#facc15',
      weight: 3.5,
      fillColor: '#facc15',
      fillOpacity: 0.28
    });
    if (label) halo.bindTooltip(label, { permanent: true, direction: 'top', className: 'map-label-normal' });
    halo.addTo(this.highlightGroup);
  }

  focusCanalOverflow(canalResult) {
    if (!this.map || !canalResult) return;
    const L = window.L;
    if (this.highlightGroup) this.highlightGroup.clearLayers();
    const areas = canalResult.overflowAreas || [];
    if (areas.length === 0) return;
    const pts = [];
    areas.forEach((area, idx) => {
      pts.push([area.lat, area.lon]);
      L.circleMarker([area.lat, area.lon], {
        pane: 'highlightPane',
        radius: 13,
        color: '#facc15',
        weight: 3.5,
        fillColor: canalResult.loadStatus.color,
        fillOpacity: 0.45
      })
        .bindTooltip(`${area.area_name_th} (${canalResult.loadPct.toFixed(0)}%)`, { permanent: idx === 0, direction: 'top' })
        .addTo(this.highlightGroup);
    });
    if (pts.length === 1) this.map.setView(pts[0], 14);
    else this.map.fitBounds(pts, { padding: [50, 50], maxZoom: 14 });
  }

  setData(grid, simState, mslAssessment) {
    this.grid = grid;
    this.simState = simState;
    this.mslAssessment = mslAssessment;
    this.render();
  }

  render() {
    if (!this.map || typeof window.L === 'undefined' || !this.grid || !this.overlayGroup) return;
    const L = window.L;
    const { min_lat, max_lat, min_lng, max_lng } = this.grid.bounds;
    const imageBounds = [[min_lat, min_lng], [max_lat, max_lng]];

    this.overlayGroup.clearLayers();
    drawBoundaryGeoJsonLayer(L, this.boundaryGeoJson, this.overlayGroup);

    if (this.waterwaysGeoJson?.features) {
      const canalMapByWay = this.mode === 'model_flood'
        ? (this.simState?.canalCapacities?.canalByOsmWayId || null)
        : null;
      L.geoJSON(this.waterwaysGeoJson, {
        pane: 'waterwayPane',
        filter: (feat) => ['river', 'canal', 'stream', 'drain', 'reservoir'].includes(feat.properties?.category),
        style: (feat) => {
          const osmId = feat.properties?.osm_id;
          const modeled = canalMapByWay?.get(osmId);
          if (modeled) {
            return {
              color: modeled.loadStatus.color,
              weight: modeled.isOverflowing ? 4.6 : 3.4,
              opacity: 0.96
            };
          }
          const cat = feat.properties?.category;
          if (cat === 'reservoir') return { color: '#0369a1', weight: 1.4, fillColor: '#0284c7', fillOpacity: 0.3 };
          if (cat === 'river') return { color: '#1d4ed8', weight: 3.0, opacity: 0.9 };
          if (cat === 'canal') return { color: '#0284c7', weight: 2.3, opacity: 0.85 };
          return { color: '#0ea5e9', weight: 1.6, opacity: 0.78 };
        }
      }).addTo(this.overlayGroup);
    }

    if (this.mode === 'model_flood') {
      drawDynamicFloodOverlayGroup(L, this.grid, this.rasterCache, this.simState, imageBounds, this.overlayGroup);

      const zones = this.simState?.canalCapacities?.overflowZones || [];
      for (const area of zones) {
        if (!area.isOverflowing && area.loadRatio < 0.8) continue;
        L.circleMarker([area.lat, area.lon], {
          pane: 'highlightPane',
          radius: area.isOverflowing ? 8.5 : 6.5,
          color: '#ffffff',
          weight: 2,
          dashArray: area.is_demo_geometry ? '3,2' : null,
          fillColor: area.loadStatus.color,
          fillOpacity: 0.95
        })
          .bindTooltip(`${area.area_name_th} (${area.loadStatus.short_th} ${(area.loadRatio * 100).toFixed(0)}%)`, {
            sticky: true,
            direction: 'top'
          })
          .addTo(this.overlayGroup);
      }
    } else if (this.mode === 'msl_flood') {
      drawMslFloodOverlayGroup(L, this.grid, this.rasterCache, this.mslAssessment, imageBounds, this.overlayGroup);

      const floodLevel = this.mslAssessment?.floodLevelMsl ?? 1.5;
      for (const pt of (this.nongprueParams?.spatial_reference?.verified_points || [])) {
        if (pt.category === 'drainage_pump') continue;
        const mslItem = this.mslAssessment?.verifiedAssessment?.find((a) => a.id === pt.id);
        const isFlooded = Boolean(mslItem?.isFlooded);
        const m = L.circleMarker([pt.lat, pt.lon], {
          pane: 'highlightPane',
          radius: 7.5,
          color: '#ffffff',
          weight: 2,
          fillColor: isFlooded ? '#dc2626' : '#16a34a',
          fillOpacity: 0.95
        });
        const label = mslItem
          ? `${pt.name_th.split(' (')[0]} (+${mslItem.groundMsl.toFixed(2)} ม. | ${isFlooded ? `ท่วม ${mslItem.depthM.toFixed(2)} ม.` : 'พ้นน้ำ'})`
          : pt.name_th;
        m.bindTooltip(label, {
          permanent: pt.category === 'village' || pt.category === 'administration',
          direction: 'top',
          className: isFlooded ? 'map-label-flooded' : 'map-label-normal'
        });
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          m.bindPopup(`<strong>${pt.name_th}</strong><br>ระดับอ้างอิง +${floodLevel.toFixed(1)} ม.รทก.: ${isFlooded ? `ท่วม ~${mslItem.depthM.toFixed(2)} ม.` : 'พ้นน้ำ'}`).openPopup();
        });
        m.addTo(this.overlayGroup);
      }
    }
  }
}
