/**
 * dataLoader.js
 * ตัวโหลดไฟล์ข้อมูล GeoJSON/JSON สำหรับระบบ GIS และแบบจำลองน้ำท่วม อบต.หนองปรือ อ.บางพลี จ.สมุทรปราการ
 */

export async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`ไม่สามารถโหลด ${path} (HTTP ${res.status})`);
  return res.json();
}

export async function loadCoreMapDatasets() {
  const [nongprueParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData, icsSpecData] = await Promise.all([
    loadJson('./data/nongprue_parameters.json'),
    loadJson('./data/nongprue_dem_elevation.json'),
    loadJson('./data/nongprue_boundary.geojson'),
    loadJson('./data/nongprue_waterways.geojson'),
    loadJson('./data/canal_capacity_model.json'),
    loadJson('./data/ics_system_spec.json')
  ]);
  return { nongprueParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData, icsSpecData };
}
