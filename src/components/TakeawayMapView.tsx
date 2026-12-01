import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ExternalLink,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Scan,
  Store,
  Users,
} from 'lucide-react';
import type { KioskShift, TakeawayKiosk, UserProfile } from '../shared/types';
import {
  formatYMD,
  getGoogleMapsDirectionsUrl,
  getGoogleMapsOpenUrl,
} from '../utils/scheduleUtils';

interface TakeawayMapViewProps {
  kiosks: TakeawayKiosk[];
  shifts: KioskShift[];
  users: UserProfile[];
  canManageKiosks?: boolean;
  onOpenKiosksTab?: () => void;
}

type MapStyleMode = 'street' | 'satellite';

const VIETNAM_CENTER = { lat: 10.7769, lng: 106.7009 };

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const TakeawayMapView: React.FC<TakeawayMapViewProps> = ({
  kiosks,
  shifts,
  users,
  canManageKiosks = false,
  onOpenKiosksTab,
}) => {
  const todayYMD = useMemo(() => formatYMD(new Date()), []);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const pinnedKiosks = useMemo(
    () => kiosks.filter((k) => k.lat !== null && k.lng !== null),
    [kiosks]
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    () => pinnedKiosks[0]?.id || kiosks[0]?.id || null
  );
  const [mapStyle, setMapStyle] = useState<MapStyleMode>('street');
  const [isMobileMapExpanded, setIsMobileMapExpanded] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [fitAllTick, setFitAllTick] = useState(0);
  const [userFocusTick, setUserFocusTick] = useState(0);
  const [selectionTick, setSelectionTick] = useState(0);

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
    if (!selectedId || !kiosks.some((k) => k.id === selectedId)) {
      setSelectedId(pinnedKiosks[0]?.id || kiosks[0]?.id || null);
    }
  }, [kiosks, pinnedKiosks, selectedId]);

  const selectedKiosk = useMemo(
    () => kiosks.find((k) => k.id === selectedId) || kiosks[0] || null,
    [kiosks, selectedId]
  );

  const todayShiftsByKiosk = useMemo(() => {
    const map = new Map<string, KioskShift[]>();
    for (const s of shifts) {
      if (s.status !== 'scheduled' || s.workDate !== todayYMD) continue;
      const arr = map.get(s.kioskId);
      if (arr) arr.push(s);
      else map.set(s.kioskId, [s]);
    }
    return map;
  }, [shifts, todayYMD]);

  const hasKiosks = kiosks.length > 0;

  useEffect(() => {
    if (!hasKiosks) return;
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [VIETNAM_CENTER.lat, VIETNAM_CENTER.lng],
      zoom: 12,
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

    const handleInvalidate = () => map.invalidateSize();
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleInvalidate) : null;
    if (ro) ro.observe(container);
    window.addEventListener('orientationchange', handleInvalidate);
    const timerId = window.setTimeout(handleInvalidate, 200);

    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('orientationchange', handleInvalidate);
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      userLayerRef.current = null;
      streetLayerRef.current = null;
      satLayerRef.current = null;
      satLabelsLayerRef.current = null;
      lastCenteredIdRef.current = null;
    };
  }, [hasKiosks]);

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

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasKiosks) return;

    const currentId = selectedKiosk?.id || null;
    const explicitSelectionChanged = selectionTick !== lastSelectionTickRef.current;
    const targetIdChanged = currentId !== lastCenteredIdRef.current;
    if (!explicitSelectionChanged && !targetIdChanged) return;

    lastSelectionTickRef.current = selectionTick;
    lastCenteredIdRef.current = currentId;

    if (selectedKiosk && selectedKiosk.lat !== null && selectedKiosk.lng !== null) {
      map.setView([selectedKiosk.lat, selectedKiosk.lng], Math.max(map.getZoom(), 16), {
        animate: true,
      });
    } else if (pinnedKiosks.length > 0) {
      const coords = pinnedKiosks.map((k) => [k.lat as number, k.lng as number] as [number, number]);
      map.fitBounds(L.latLngBounds(coords), { padding: [44, 44], maxZoom: 14 });
    }
    window.setTimeout(() => map.invalidateSize(), 120);
  }, [hasKiosks, pinnedKiosks, selectedKiosk, selectionTick]);

  // Render kiosk markers + GPS geofence radius circles
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    for (const k of pinnedKiosks) {
      if (k.lat === null || k.lng === null) continue;
      const isSelected = k.id === selectedKiosk?.id;
      const circle = L.circle([k.lat, k.lng], {
        radius: k.radiusMeters || 150,
        color: isSelected ? '#EA580C' : '#52525B',
        fillColor: isSelected ? '#EA580C' : '#71717A',
        fillOpacity: isSelected ? 0.16 : 0.08,
        weight: isSelected ? 2 : 1,
        interactive: false,
      });
      circle.addTo(layer);

      const safeTitle = escapeHtml(`${k.code} · ${k.name.slice(0, 16)}`);
      const markerIcon = L.divIcon({
        className: '',
        html: `<div style="min-height:30px;padding:5px 10px;border-radius:10px;background:${
          isSelected ? '#EA580C' : k.isActive ? '#18181B' : '#71717A'
        };color:#ffffff;font-size:11px;font-weight:600;white-space:nowrap;border:2px solid #ffffff;box-shadow:0 4px 10px rgba(9,9,11,0.35);transform:translate(-50%,-100%);cursor:pointer;display:inline-flex;align-items:center;">${safeTitle}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([k.lat, k.lng], {
        icon: markerIcon,
        zIndexOffset: isSelected ? 1000 : 300,
      }).addTo(layer);

      marker.on('click', () => {
        setSelectedId(k.id);
        setSelectionTick((t) => t + 1);
      });
    }
  }, [pinnedKiosks, selectedKiosk?.id]);

  useEffect(() => {
    if (fitAllTick === 0) return;
    const map = mapRef.current;
    if (!map || pinnedKiosks.length === 0) return;
    const coords = pinnedKiosks.map((k) => [k.lat as number, k.lng as number] as [number, number]);
    map.fitBounds(L.latLngBounds(coords), { padding: [44, 44], maxZoom: 15 });
  }, [fitAllTick, pinnedKiosks]);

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

  function handleSelectKioskCard(kioskId: string) {
    setSelectedId(kioskId);
    setSelectionTick((t) => t + 1);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      mapWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  if (kiosks.length === 0) {
    return (
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center">
        <Store className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Chưa có điểm bán Quầy Takeaway nào được định vị
        </h3>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
          Khi các quầy Takeaway được tạo và ghim tọa độ, vị trí và vùng bán kính Check-in sẽ hiển thị trực quan tại đây.
        </p>
        {canManageKiosks && onOpenKiosksTab && (
          <button
            type="button"
            onClick={onOpenKiosksTab}
            className="mt-4 min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
          >
            Đi đến Quản lý Quầy & Ca
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100dvh-195px)] lg:min-h-[540px]">
      <div className="order-2 lg:order-1 lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col max-h-[420px] lg:max-h-none lg:h-full">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              Các Quầy Takeaway ({kiosks.length})
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums truncate">
              Đã ghim GPS: {pinnedKiosks.length}/{kiosks.length} điểm bán
            </p>
          </div>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0">Chọn để xem</span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
          {kiosks.map((k) => {
            const isSelected = k.id === selectedKiosk?.id;
            const todayList = todayShiftsByKiosk.get(k.id) || [];
            const staffNames = Array.from(
              new Set(todayList.map((s) => userMap.get(s.userId)?.internalName || s.userId))
            );
            return (
              <div
                key={k.id}
                onClick={() => handleSelectKioskCard(k.id)}
                className={`p-3.5 cursor-pointer transition-colors touch-manipulation ${
                  isSelected
                    ? 'bg-orange-50/75 dark:bg-orange-950/30'
                    : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-mono font-bold text-orange-700 dark:text-orange-400">
                    {k.code}
                  </span>
                  <span aria-hidden="true" className="text-zinc-400">·</span>
                  <span
                    className={
                      k.isActive
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }
                  >
                    {k.isActive ? 'Đang bán' : 'Tạm ngưng'}
                  </span>
                  {k.lat === null || k.lng === null ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="text-amber-700 dark:text-amber-300 font-medium">
                        Chưa ghim GPS
                      </span>
                    </>
                  ) : null}
                </div>
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                  {k.name}
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1">
                  {k.address}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                    Bán kính {k.radiusMeters}m
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-zinc-400" />
                    Hôm nay: {staffNames.length > 0 ? staffNames.join(', ') : 'Chưa xếp ca'}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <a
                    href={getGoogleMapsDirectionsUrl({
                      lat: k.lat,
                      lng: k.lng,
                      address: k.address,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="h-9 px-3 bg-orange-600 hover:bg-orange-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1 touch-manipulation"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Chỉ đường Google Maps</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div
        ref={mapWrapperRef}
        className="order-1 lg:order-2 lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col lg:h-full"
      >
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

            {pinnedKiosks.length > 0 && (
              <button
                type="button"
                onClick={() => setFitAllTick((t) => t + 1)}
                className="h-9 sm:h-8 px-2.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 text-[11px] font-medium rounded-lg inline-flex items-center gap-1 cursor-pointer touch-manipulation whitespace-nowrap"
              >
                <Scan className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" />
                <span>Tất cả quầy</span>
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

        {selectedKiosk && (
          <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {selectedKiosk.code} — {selectedKiosk.name}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {selectedKiosk.address} · Bán kính check-in {selectedKiosk.radiusMeters}m
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={getGoogleMapsOpenUrl({
                  lat: selectedKiosk.lat,
                  lng: selectedKiosk.lng,
                  address: selectedKiosk.address,
                  mapsUrl: selectedKiosk.mapsUrl,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 touch-manipulation"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Mở Google Maps</span>
              </a>
              <a
                href={getGoogleMapsDirectionsUrl({
                  lat: selectedKiosk.lat,
                  lng: selectedKiosk.lng,
                  address: selectedKiosk.address,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3 bg-orange-600 hover:bg-orange-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 touch-manipulation"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Chỉ đường</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
