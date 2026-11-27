export interface MapClusterInputPoint {
  id: string;
  indexNumber: number;
  label: string;
  lat: number;
  lng: number;
}

export interface MapClusterBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface MapMarkerCluster {
  key: string;
  centerLat: number;
  centerLng: number;
  /** Optional screen-space offset in pixels when a cluster sits directly beneath the selected pin */
  badgeOffsetPx: { x: number; y: number };
  members: MapClusterInputPoint[];
  bounds: MapClusterBounds;
  shouldSpiderfyOnClick: boolean;
}

export interface MapClusterLayout {
  selectedPoint: MapClusterInputPoint | null;
  singlePoints: MapClusterInputPoint[];
  clusters: MapMarkerCluster[];
}

export interface SpiderfyMarkerPosition {
  point: MapClusterInputPoint;
  lat: number;
  lng: number;
}

const MAX_MERCATOR_LAT = 85.05112878;
const EARTH_RADIUS_M = 6371000;

export function clampMercatorLat(lat: number): number {
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
}

export function projectLatLngToWorldPx(
  lat: number,
  lng: number,
  zoom: number
): { x: number; y: number } {
  const safeLat = clampMercatorLat(lat);
  const scale = 256 * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((safeLat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function unprojectWorldPxToLatLng(
  x: number,
  y: number,
  zoom: number
): { lat: number; lng: number } {
  const scale = 256 * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

export function approxDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function clusterMapPoints(params: {
  points: MapClusterInputPoint[];
  selectedId: string | null;
  zoom: number;
  clusterRadiusPx?: number;
  spiderfyZoomThreshold?: number;
  colocatedDistanceMeters?: number;
}): MapClusterLayout {
  const {
    points,
    selectedId,
    zoom,
    clusterRadiusPx = 54,
    spiderfyZoomThreshold = 17,
    colocatedDistanceMeters = 25,
  } = params;

  const validPoints = points.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)
  );

  let selectedPoint: MapClusterInputPoint | null = null;
  const remaining: MapClusterInputPoint[] = [];

  for (const pt of validPoints) {
    if (!selectedPoint && selectedId && pt.id === selectedId) {
      selectedPoint = pt;
    } else {
      remaining.push(pt);
    }
  }

  interface InternalBucket {
    members: MapClusterInputPoint[];
    sumLat: number;
    sumLng: number;
    centerPx: { x: number; y: number };
  }

  const buckets: InternalBucket[] = [];

  for (const pt of remaining) {
    const px = projectLatLngToWorldPx(pt.lat, pt.lng, zoom);
    let nearestBucket: InternalBucket | null = null;
    let nearestDist = Infinity;

    for (const bucket of buckets) {
      const dx = px.x - bucket.centerPx.x;
      const dy = px.y - bucket.centerPx.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= clusterRadiusPx && dist < nearestDist) {
        nearestDist = dist;
        nearestBucket = bucket;
      }
    }

    if (nearestBucket) {
      nearestBucket.members.push(pt);
      nearestBucket.sumLat += pt.lat;
      nearestBucket.sumLng += pt.lng;
      const count = nearestBucket.members.length;
      nearestBucket.centerPx = projectLatLngToWorldPx(
        nearestBucket.sumLat / count,
        nearestBucket.sumLng / count,
        zoom
      );
    } else {
      buckets.push({
        members: [pt],
        sumLat: pt.lat,
        sumLng: pt.lng,
        centerPx: px,
      });
    }
  }

  const selectedPx = selectedPoint
    ? projectLatLngToWorldPx(selectedPoint.lat, selectedPoint.lng, zoom)
    : null;

  const singlePoints: MapClusterInputPoint[] = [];
  const clusters: MapMarkerCluster[] = [];

  for (const bucket of buckets) {
    if (bucket.members.length === 1) {
      singlePoints.push(bucket.members[0]);
      continue;
    }

    const count = bucket.members.length;
    const centerLat = bucket.sumLat / count;
    const centerLng = bucket.sumLng / count;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    let maxSpreadMeters = 0;

    for (const m of bucket.members) {
      if (m.lat < minLat) minLat = m.lat;
      if (m.lat > maxLat) maxLat = m.lat;
      if (m.lng < minLng) minLng = m.lng;
      if (m.lng > maxLng) maxLng = m.lng;
      const d = approxDistanceMeters({ lat: centerLat, lng: centerLng }, m);
      if (d > maxSpreadMeters) maxSpreadMeters = d;
    }

    let badgeOffsetPx = { x: 0, y: 0 };
    if (selectedPx) {
      const distToSelected = Math.hypot(
        bucket.centerPx.x - selectedPx.x,
        bucket.centerPx.y - selectedPx.y
      );
      if (distToSelected < 22) {
        badgeOffsetPx = { x: 28, y: -28 };
      }
    }

    const key = bucket.members
      .map((m) => m.id)
      .sort()
      .join('|');

    clusters.push({
      key,
      centerLat,
      centerLng,
      badgeOffsetPx,
      members: bucket.members,
      bounds: { minLat, maxLat, minLng, maxLng },
      shouldSpiderfyOnClick:
        zoom >= spiderfyZoomThreshold || maxSpreadMeters < colocatedDistanceMeters,
    });
  }

  return { selectedPoint, singlePoints, clusters };
}

export function computeSpiderfyPositions(params: {
  centerLat: number;
  centerLng: number;
  members: MapClusterInputPoint[];
  zoom: number;
}): SpiderfyMarkerPosition[] {
  const { centerLat, centerLng, members, zoom } = params;
  const count = members.length;
  if (count === 0) return [];

  const centerPx = projectLatLngToWorldPx(centerLat, centerLng, zoom);
  const results: SpiderfyMarkerPosition[] = [];

  if (count <= 8) {
    const radius = Math.max(52, 34 + count * 6);
    const angleStep = (Math.PI * 2) / count;
    const startAngle = -Math.PI / 2;

    for (let i = 0; i < count; i++) {
      const angle = startAngle + i * angleStep;
      const targetX = centerPx.x + radius * Math.cos(angle);
      const targetY = centerPx.y + radius * Math.sin(angle);
      const { lat, lng } = unprojectWorldPxToLatLng(targetX, targetY, zoom);
      results.push({ point: members[i], lat, lng });
    }
    return results;
  }

  // Spiral layout for dense co-located clusters (> 8 venues)
  const separation = 38;
  let angle = 0;
  for (let i = 0; i < count; i++) {
    const radius = 36 + 14 * Math.sqrt(i + 1);
    angle += separation / Math.max(radius, 1);
    const targetX = centerPx.x + radius * Math.cos(angle);
    const targetY = centerPx.y + radius * Math.sin(angle);
    const { lat, lng } = unprojectWorldPxToLatLng(targetX, targetY, zoom);
    results.push({ point: members[i], lat, lng });
  }
  return results;
}
