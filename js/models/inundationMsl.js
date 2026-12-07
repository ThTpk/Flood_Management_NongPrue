/**
 * inundationMsl.js
 * โมดูลประเมินพื้นที่น้ำท่วมตามระดับความสูงจากระดับน้ำทะเลปานกลาง (m MSL / ม.รทก.) พื้นที่ อบต.หนองปรือ (27.844 ตร.กม.)
 */

export function assessInundationByMsl(grid, nongprueParams, demData, boundaryGeoJson, floodLevelMsl) {
  const H = Number(floodLevelMsl);
  const vElevMap = demData?.verified_points_msl || {};
  const refAreaSqkm = boundaryGeoJson?.metadata?.area_sqkm_ref
    || nongprueParams?.metadata?.target_area?.area_sqkm_from_geometry
    || 27.844;

  let boundaryCells = 0;
  let floodedBoundaryCells = 0;
  let maxDepthM = 0;
  let sumDepthFlooded = 0;

  for (const cell of grid.cells) {
    const depth = Math.max(0, H - cell.elevationM);
    cell.mslFloodDepthM = depth;
    cell.isFloodedByMsl = depth > 0;

    if (cell.inBoundary) {
      boundaryCells++;
      if (depth > 0) {
        floodedBoundaryCells++;
        sumDepthFlooded += depth;
        if (depth > maxDepthM) maxDepthM = depth;
      }
    }
  }

  const totalCells = boundaryCells || grid.cells.length || 1;
  const floodedPct = (floodedBoundaryCells / totalCells) * 100;
  const estimatedFloodedSqkm = (floodedPct / 100) * refAreaSqkm;
  const avgDepthFloodedM = floodedBoundaryCells > 0 ? sumDepthFlooded / floodedBoundaryCells : 0;

  const altElevLookup = {
    moo1_khlong_nong_ngu_hao: vElevMap.wat_nongprue ?? vElevMap.sao_nongprue_office,
    moo2_khlong_khwai: vElevMap.moo2_khlong_khwai_est ?? 1.0,
    moo3_ruamjai_phatthana: vElevMap.moo3_ruamjai_phatthana_est ?? vElevMap.rajvinit_suvarnabhumi_udomsap
  };

  const verifiedAssessment = nongprueParams.spatial_reference.verified_points
    .map((pt) => {
      const groundMsl = Number(vElevMap[pt.id] ?? altElevLookup[pt.id] ?? 1.5);
      const depthM = Math.max(0, H - groundMsl);
      const clearanceM = groundMsl - H;
      return {
        id: pt.id,
        name_th: pt.name_th,
        category: pt.category,
        moo: pt.moo || null,
        lat: pt.lat,
        lon: pt.lon,
        groundMsl,
        isFlooded: depthM > 0,
        depthM,
        clearanceM,
        source: pt.source
      };
    })
    .sort((a, b) => a.groundMsl - b.groundMsl);

  const villagePoints = nongprueParams.spatial_reference.verified_points.filter((p) => p.category === 'village');
  const villageInundation = villagePoints.map((v) => {
    const vCells = grid.cells.filter((c) => c.inBoundary && c.villageId === v.id);
    const vFlooded = vCells.filter((c) => c.isFloodedByMsl);
    const pct = vCells.length ? (vFlooded.length / vCells.length) * 100 : 0;
    const minGround = vCells.length ? Math.min(...vCells.map((c) => c.elevationM)) : 0;
    const maxGround = vCells.length ? Math.max(...vCells.map((c) => c.elevationM)) : 0;
    const refPointMsl = Number(vElevMap[v.id] ?? altElevLookup[v.id] ?? 1.5);
    const maxVDepth = vFlooded.length ? Math.max(...vFlooded.map((c) => c.mslFloodDepthM)) : 0;

    return {
      id: v.id,
      name_th: v.name_th,
      refPointMsl,
      minGroundMsl: minGround,
      maxGroundMsl: maxGround,
      floodedPct: pct,
      maxDepthM: maxVDepth,
      refPointFlooded: H > refPointMsl,
      refPointDepthM: Math.max(0, H - refPointMsl)
    };
  });

  return {
    floodLevelMsl: H,
    floodedCells: floodedBoundaryCells,
    totalCells,
    floodedPct,
    refAreaSqkm,
    estimatedFloodedSqkm,
    maxDepthM,
    avgDepthFloodedM,
    verifiedAssessment,
    villageInundation
  };
}
