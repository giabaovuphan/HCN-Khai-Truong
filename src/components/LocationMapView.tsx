import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Calendar,
  ExternalLink,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Scan,
  Users,
} from 'lucide-react';
import type { Assignment, OpeningEvent } from '../shared/types';
import {
  filterAvailableMapOpenings,
  formatDateRunsSummary,
  formatYMD,
  getGoogleMapsDirectionsUrl,
  getGoogleMapsOpenUrl,
  getOpeningEffectiveDates,
  getOpeningLocationMissingInfo,
  hasNavigableOpeningLocation,
} from '../utils/scheduleUtils';
import {
  clusterMapPoints,
  computeSpiderfyPositions,
  type MapClusterInputPoint,
} from '../utils/mapClustering';

interface LocationMapViewProps {
  openings: OpeningEvent[];
  assignments: Assignment[];
  onSelectOpening: (opening: OpeningEvent) => void;
}

type MapStyleMode = 'street' | 'satellite';

const VIETNAM_CENTER = { lat: 14.0583, lng: 108.2772 };
const EMPTY_ASSIGNMENTS: Assignment[] = [];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const LocationMapView: React.FC<LocationMapViewProps> = ({
  openings,
  assignments,
  onSelectOpening,
}) => {
  const [todayYMD, setTodayYMD] = useState<string>(() => formatYMD(new Date()));

  useEffect(() => {
    const syncToday = () => {
      const next = formatYMD(new Date());
      setTodayYMD((prev) => (prev === next ? prev : next));
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncToday();
      }
    };
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(syncToday, 60_000);
    return () => {
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, []);

  const { availableOpenings, hiddenPastCount } = useMemo(
    () => filterAvailableMapOpenings(openings, assignments, todayYMD),
    [openings, assignments, todayYMD]
  );

  const assignmentsByOpeningId = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    for (const a of assignments) {
      const arr = map.get(a.openingId);
      if (arr) arr.push(a);
      else map.set(a.openingId, [a]);
    }
    return map;
  }, [assignments]);

  const pinnedOpenings = useMemo(
    () => availableOpenings.filter((o) => o.lat !== null && o.lng !== null),
    [availableOpenings]
  );
  const hasAvailableOpenings = availableOpenings.length > 0;

  const [selectedId, setSelectedId] = useState<string | null>(
    () => pinnedOpenings[0]?.id || availableOpenings[0]?.id || null
  );
  const [mapStyle, setMapStyle] = useState<MapStyleMode>('street');
  const [isMobileMapExpanded, setIsMobileMapExpanded] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [fitAllTick, setFitAllTick] = useState(0);
  const [userFocusTick, setUserFocusTick] = useState(0);
  const [selectionTick, setSelectionTick] = useState(0);
  const [mapZoom, setMapZoom] = useState<number>(6);
  const [spiderfiedClusterKey, setSpiderfiedClusterKey] = useState<string | null>(null);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const mapWrapperRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const satLabelsLayerRef = useRef<L.TileLayer | null>(null);
  const lastCenteredIdRef = useRef<string | null>(null);
  const lastSelectionTickRef = useRef<number>(0);

  useEffect(() => {
    if (!selectedId || !availableOpenings.some((o) => o.id === selectedId)) {
      setSelectedId(pinnedOpenings[0]?.id || availableOpenings[0]?.id || null);
    }
  }, [availableOpenings, pinnedOpenings, selectedId]);

  const selectedOpening = useMemo(
    () => availableOpenings.find((o) => o.id === selectedId) || availableOpenings[0] || null,
    [availableOpenings, selectedId]
  );

  // Initialize OpenStreetMap / Leaflet engine (zero API key required, responsive on all mobile screens)
  useEffect(() => {
    if (!hasAvailableOpenings) return;
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [VIETNAM_CENTER.lat, VIETNAM_CENTER.lng],
      zoom: 6,
      zoomControl: false,
      tapTolerance: 15,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    });
    const satLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: '&copy; Esri',
        maxZoom: 19,
      }
    );
    const satLabelsLayer = L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png',
      {
        maxZoom: 19,
        pane: 'overlayPane',
      }
    );

    streetLayerRef.current = streetLayer;
    satLayerRef.current = satLayer;
    satLabelsLayerRef.current = satLabelsLayer;
    streetLayer.addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setMapZoom(map.getZoom());

    const handleZoomEnd = () => {
      setMapZoom(map.getZoom());
      setSpiderfiedClusterKey(null);
    };
    const handleMapBgClick = () => {
      setSpiderfiedClusterKey(null);
    };
    map.on('zoomend', handleZoomEnd);
    map.on('click', handleMapBgClick);

    const handleInvalidate = () => {
      map.invalidateSize();
      if (typeof window !== 'undefined') {
        setIsCompactViewport(window.innerWidth < 640);
      }
    };
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(handleInvalidate)
        : null;
    if (ro) ro.observe(container);
    window.addEventListener('orientationchange', handleInvalidate);
    const timerId = window.setTimeout(handleInvalidate, 200);

    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('orientationchange', handleInvalidate);
      ro?.disconnect();
      map.off('zoomend', handleZoomEnd);
      map.off('click', handleMapBgClick);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      userLayerRef.current = null;
      streetLayerRef.current = null;
      satLayerRef.current = null;
      satLabelsLayerRef.current = null;
      lastCenteredIdRef.current = null;
    };
  }, [hasAvailableOpenings]);

  // Recalculate tile viewport immediately after toggling mobile expanded height
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const rafId = window.requestAnimationFrame(() => map.invalidateSize());
    const tId = window.setTimeout(() => map.invalidateSize(), 220);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(tId);
    };
  }, [isMobileMapExpanded]);

  // Toggle Leaflet Street vs Satellite layers
  useEffect(() => {
    const map = mapRef.current;
    const street = streetLayerRef.current;
    const sat = satLayerRef.current;
    const satLabels = satLabelsLayerRef.current;
    if (!map || !street || !sat || !satLabels) return;

    if (mapStyle === 'satellite') {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(sat)) sat.addTo(map);
      if (!map.hasLayer(satLabels)) satLabels.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (map.hasLayer(satLabels)) map.removeLayer(satLabels);
      if (!map.hasLayer(street)) street.addTo(map);
    }
  }, [mapStyle]);

  // Focus camera only when user selects a venue card/pin or initial load completes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasAvailableOpenings) return;

    const currentId = selectedOpening?.id || null;
    const explicitSelectionChanged = selectionTick !== lastSelectionTickRef.current;
    const targetIdChanged = currentId !== lastCenteredIdRef.current;

    if (!explicitSelectionChanged && !targetIdChanged) {
      return;
    }

    lastSelectionTickRef.current = selectionTick;
    lastCenteredIdRef.current = currentId;

    if (selectedOpening && selectedOpening.lat !== null && selectedOpening.lng !== null) {
      const targetZoom = Math.max(map.getZoom(), 15);
      map.setView([selectedOpening.lat, selectedOpening.lng], targetZoom, { animate: true });
    } else {
      const coordsList = pinnedOpenings
        .filter((o): o is OpeningEvent & { lat: number; lng: number } => o.lat !== null && o.lng !== null)
        .map((o) => [o.lat, o.lng] as [number, number]);
      if (coordsList.length > 0) {
        map.fitBounds(L.latLngBounds(coordsList), { padding: [44, 44], maxZoom: 13 });
      }
    }
    window.setTimeout(() => map.invalidateSize(), 120);
  }, [hasAvailableOpenings, pinnedOpenings, selectedOpening, selectionTick]);

  // Render clustered / spiderfied markers while keeping the selected opening pin unclustered on top
  const clusterLayout = useMemo(() => {
    const points: MapClusterInputPoint[] = [];
    availableOpenings.forEach((op, index) => {
      if (op.lat === null || op.lng === null) return;
      points.push({
        id: op.id,
        indexNumber: index + 1,
        label: op.locationName,
        lat: op.lat,
        lng: op.lng,
      });
    });
    return clusterMapPoints({
      points,
      selectedId: selectedOpening?.id || null,
      zoom: mapZoom,
      clusterRadiusPx: isCompactViewport ? 56 : 50,
    });
  }, [availableOpenings, selectedOpening?.id, mapZoom, isCompactViewport]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const makeVenuePinIcon = (pt: MapClusterInputPoint, isSelected: boolean) => {
      const safeLabel = escapeHtml(pt.label.slice(0, 18));
      return L.divIcon({
        className: '',
        html: `<div style="min-height:30px;padding:5px 10px;border-radius:10px;background:${
          isSelected ? '#EA580C' : '#18181B'
        };color:#ffffff;font-size:11px;font-weight:600;white-space:nowrap;border:2px solid #ffffff;box-shadow:0 4px 10px rgba(9,9,11,0.35);transform:translate(-50%,-100%);cursor:pointer;display:inline-flex;align-items:center;">${
          pt.indexNumber
        }. ${safeLabel}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
    };

    const bindPinSelect = (marker: L.Marker, ptId: string) => {
      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setSpiderfiedClusterKey(null);
        setSelectedId(ptId);
        setSelectionTick((t) => t + 1);
      });
    };

    // 1. Render clusters or expanded spiderfy legs
    for (const cluster of clusterLayout.clusters) {
      const isSpiderfied = spiderfiedClusterKey === cluster.key;

      if (isSpiderfied) {
        const spiderPositions = computeSpiderfyPositions({
          centerLat: cluster.centerLat,
          centerLng: cluster.centerLng,
          members: cluster.members,
          zoom: mapZoom,
        });

        for (const item of spiderPositions) {
          L.polyline(
            [
              [cluster.centerLat, cluster.centerLng],
              [item.lat, item.lng],
            ],
            {
              color: mapStyle === 'satellite' ? '#FFFFFF' : '#52525B',
              weight: 1.75,
              opacity: 0.85,
              dashArray: '4 4',
              interactive: false,
            }
          ).addTo(layer);

          const pin = L.marker([item.lat, item.lng], {
            icon: makeVenuePinIcon(item.point, false),
            zIndexOffset: 750,
          }).addTo(layer);
          bindPinSelect(pin, item.point.id);
        }

        const hubIcon = L.divIcon({
          className: '',
          html: `<button type="button" aria-label="Thu gọn cụm ${cluster.members.length} điểm" style="width:44px;height:44px;border-radius:12px;background:#ffffff;color:#18181B;font-size:12px;font-weight:700;border:2px solid #EA580C;box-shadow:0 4px 12px rgba(9,9,11,0.35);transform:translate(-50%,-50%);cursor:pointer;display:flex;align-items:center;justify-content:center;">×</button>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        const hubMarker = L.marker([cluster.centerLat, cluster.centerLng], {
          icon: hubIcon,
          zIndexOffset: 700,
        }).addTo(layer);
        hubMarker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          setSpiderfiedClusterKey(null);
        });
        continue;
      }

      const count = cluster.members.length;
      const offsetX = cluster.badgeOffsetPx.x;
      const offsetY = cluster.badgeOffsetPx.y;
      const clusterIcon = L.divIcon({
        className: '',
        html: `<div title="${count} điểm khai trương gần nhau — chạm để mở rộng" style="min-width:44px;height:44px;padding:0 10px;border-radius:12px;background:#18181B;color:#ffffff;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;border:2px solid #ffffff;box-shadow:0 6px 14px rgba(9,9,11,0.42);transform:translate(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px));cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;"><span>${count}</span><span style="font-size:10px;font-weight:500;opacity:0.82;">điểm</span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const clusterMarker = L.marker([cluster.centerLat, cluster.centerLng], {
        icon: clusterIcon,
        zIndexOffset: 500,
      }).addTo(layer);

      clusterMarker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (cluster.shouldSpiderfyOnClick) {
          setSpiderfiedClusterKey(cluster.key);
          return;
        }
        setSpiderfiedClusterKey(null);
        map.fitBounds(
          L.latLngBounds(
            [cluster.bounds.minLat, cluster.bounds.minLng],
            [cluster.bounds.maxLat, cluster.bounds.maxLng]
          ),
          { padding: [60, 60], maxZoom: 18, animate: true }
        );
      });
    }

    // 2. Render isolated unclustered pins
    for (const pt of clusterLayout.singlePoints) {
      const marker = L.marker([pt.lat, pt.lng], {
        icon: makeVenuePinIcon(pt, false),
        zIndexOffset: 250,
      }).addTo(layer);
      bindPinSelect(marker, pt.id);
    }

    // 3. Always render the active selected point unclustered on top
    if (clusterLayout.selectedPoint) {
      const sel = clusterLayout.selectedPoint;
      const selMarker = L.marker([sel.lat, sel.lng], {
        icon: makeVenuePinIcon(sel, true),
        zIndexOffset: 1000,
      }).addTo(layer);
      bindPinSelect(selMarker, sel.id);
    }
  }, [clusterLayout, spiderfiedClusterKey, mapZoom, mapStyle]);

  // Sync Leaflet "Fit all" trigger
  useEffect(() => {
    if (fitAllTick === 0) return;
    const map = mapRef.current;
    if (!map) return;
    setSpiderfiedClusterKey(null);
    const coords = pinnedOpenings
      .filter((o): o is OpeningEvent & { lat: number; lng: number } => o.lat !== null && o.lng !== null)
      .map((o) => [o.lat, o.lng] as [number, number]);
    if (coords.length > 0) {
      map.fitBounds(L.latLngBounds(coords), { padding: [44, 44], maxZoom: 14 });
    }
  }, [fitAllTick, pinnedOpenings]);

  // Sync Leaflet user location pin
  useEffect(() => {
    const map = mapRef.current;
    const layer = userLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!userLocation) return;

    const gpsIcon = L.divIcon({
      className: '',
      html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563EB;border:3px solid #ffffff;box-shadow:0 0 0 5px rgba(37,99,235,0.28);"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    L.marker([userLocation.lat, userLocation.lng], { icon: gpsIcon })
      .bindTooltip('Vị trí của bạn', { direction: 'top' })
      .addTo(layer);

    if (userFocusTick > 0) {
      map.setView([userLocation.lat, userLocation.lng], 15, { animate: true });
    }
  }, [userLocation, userFocusTick]);

  function handleLocateMe() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Thiết bị không hỗ trợ định vị GPS.');
      return;
    }
    setGpsError(null);
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setUserFocusTick((t) => t + 1);
        setLocatingGps(false);
      },
      () => {
        setLocatingGps(false);
        setGpsError('Không lấy được vị trí GPS hiện tại. Hãy cấp quyền Vị trí cho trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function handleSelectVenueCard(openingId: string) {
    setSpiderfiedClusterKey(null);
    setSelectedId(openingId);
    setSelectionTick((t) => t + 1);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      mapWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  if (availableOpenings.length === 0) {
    return (
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center">
        <MapPin className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Chưa có điểm khai trương đang hoặc sắp diễn ra
        </h3>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
          {hiddenPastCount > 0
            ? 'Các lịch khai trương đã qua đã được ẩn khỏi bản đồ. Khi có lịch khai trương từ hôm nay trở đi, điểm đến sẽ hiển thị tại đây.'
            : 'Khi có lịch khai trương từ hôm nay trở đi được phân công và ghim tọa độ, điểm đến sẽ hiển thị trên bản đồ tại đây.'}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100dvh-195px)] lg:min-h-[540px]">
      {/* List of venues — shown second on mobile so the map is immediately visible on top */}
      <div className="order-2 lg:order-1 lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col max-h-[420px] lg:max-h-none lg:h-full">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              Các điểm khai trương ({availableOpenings.length})
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums truncate">
              Hiện tại & sắp tới · Đã ghim tọa độ: {pinnedOpenings.length}/{availableOpenings.length}
            </p>
          </div>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0">Chọn để định vị</span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
          {availableOpenings.map((op, index) => {
            const isSelected = op.id === selectedOpening?.id;
            const opAsgs = assignmentsByOpeningId.get(op.id) || EMPTY_ASSIGNMENTS;
            const staffCount = new Set(opAsgs.map((a) => a.userId)).size;
            const dateRunsLabel = formatDateRunsSummary(
              getOpeningEffectiveDates(op, opAsgs),
              false
            );

            const locationInfo = getOpeningLocationMissingInfo(op);
            const canNavigateMaps = hasNavigableOpeningLocation(op);

            return (
              <div
                key={op.id}
                onClick={() => handleSelectVenueCard(op.id)}
                className={`p-3.5 cursor-pointer transition-colors touch-manipulation ${
                  isSelected
                    ? 'bg-orange-50/75 dark:bg-orange-950/30'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-orange-700 dark:text-orange-400 tabular-nums">
                        #{index + 1} · {op.customerName}
                      </span>
                      {locationInfo.isMissingLocation && (
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          · {locationInfo.summaryLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                      {op.locationName}
                    </div>
                    <p
                      className={`text-xs line-clamp-2 mt-1 ${
                        locationInfo.missingAddress
                          ? 'text-amber-700 dark:text-amber-300 font-medium'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {op.address || 'Chưa cập nhật địa chỉ'}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>{dateRunsLabel}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-zinc-400" />
                    {staffCount} nhân sự
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {canNavigateMaps && (
                    <a
                      href={getGoogleMapsDirectionsUrl(op)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="h-9 px-3 bg-orange-600 hover:bg-orange-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1 touch-manipulation"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Chỉ đường Google Maps</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectOpening(op);
                    }}
                    className="h-9 px-3 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg cursor-pointer touch-manipulation"
                  >
                    {locationInfo.isMissingLocation ? 'Chi tiết / Cập nhật vị trí' : 'Chi tiết'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Map canvas — dedicated non-overlapping toolbar above an isolated map viewport */}
      <div
        ref={mapWrapperRef}
        className="order-1 lg:order-2 lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col lg:h-full"
      >
        {/* Dedicated Map Controls Bar — never covers pins, dragged map, or zoom buttons */}
        <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locatingGps}
              className="h-9 sm:h-8 px-2.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-[11px] font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 touch-manipulation whitespace-nowrap"
            >
              {locatingGps ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-600" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              )}
              <span>Vị trí của tôi</span>
            </button>

            {pinnedOpenings.length > 0 && (
              <button
                type="button"
                onClick={() => setFitAllTick((t) => t + 1)}
                className="h-9 sm:h-8 px-2.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-[11px] font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <Scan className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" />
                <span>Tất cả điểm</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <div className="inline-flex items-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setMapStyle('street')}
                className={`h-8 sm:h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors touch-manipulation whitespace-nowrap ${
                  mapStyle === 'street'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Đường phố</span>
              </button>
              <button
                type="button"
                onClick={() => setMapStyle('satellite')}
                className={`h-8 sm:h-7 px-2.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors touch-manipulation whitespace-nowrap ${
                  mapStyle === 'satellite'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                Vệ tinh
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileMapExpanded((v) => !v)}
              aria-label={isMobileMapExpanded ? 'Thu gọn bản đồ' : 'Mở rộng bản đồ'}
              className="lg:hidden h-9 w-9 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 rounded-lg inline-flex items-center justify-center cursor-pointer touch-manipulation shrink-0"
            >
              {isMobileMapExpanded ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {gpsError && (
          <div className="px-3 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs shrink-0">
            {gpsError}
          </div>
        )}

        <div
          className={`relative isolate z-0 w-full bg-zinc-100 dark:bg-zinc-950 overflow-hidden transition-[height] duration-200 ${
            isMobileMapExpanded
              ? 'h-[70dvh] min-h-[400px]'
              : 'h-[50dvh] min-h-[300px] max-h-[420px] sm:h-[450px] sm:max-h-none'
          } lg:h-auto lg:max-h-none lg:flex-1 lg:min-h-0`}
        >
          <div ref={mapContainerRef} className="w-full h-full" />
        </div>

        {selectedOpening && (
          <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {selectedOpening.customerName} — {selectedOpening.locationName}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {selectedOpening.address || 'Chưa cập nhật địa chỉ'}
                {selectedOpening.lat === null || selectedOpening.lng === null
                  ? ' · (Chưa ghim tọa độ trên bản đồ)'
                  : ''}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasNavigableOpeningLocation(selectedOpening) ? (
                <>
                  <a
                    href={getGoogleMapsOpenUrl(selectedOpening)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 touch-manipulation"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Mở Google Maps</span>
                  </a>
                  <a
                    href={getGoogleMapsDirectionsUrl(selectedOpening)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 bg-orange-600 hover:bg-orange-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 touch-manipulation"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Chỉ đường</span>
                  </a>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectOpening(selectedOpening)}
                  className="h-9 px-3 bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <span>Cập nhật vị trí</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
