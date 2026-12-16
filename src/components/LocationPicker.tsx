import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ExternalLink,
  Layers,
  Link2,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';
import { ClearableInput } from './ClearableFields';
import { sanitizeSafeHttpUrl } from '../lib/securityUtils';

interface GeocodeCandidate {
  displayName: string;
  lat: number;
  lng: number;
}

interface LocationPickerProps {
  address: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
  addressRequired?: boolean;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onChange: (next: { address?: string; lat?: number | null; lng?: number | null; mapsUrl?: string }) => void;
}

type MapStyleMode = 'street' | 'satellite';

const DEFAULT_CENTER = { lat: 10.7769, lng: 106.7009 }; // Ho Chi Minh City

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="width:32px;height:32px;border-radius:9999px 9999px 9999px 0;background:#EA580C;transform:rotate(-45deg);border:2.5px solid #ffffff;box-shadow:0 4px 10px rgba(9,9,11,0.38);display:flex;align-items:center;justify-content:center;cursor:grab;"><div style="width:9px;height:9px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
  });
}

function looksLikeMapsUrlOrCoords(value: string): boolean {
  const t = value.trim();
  if (!t) return false;
  if (/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/.test(t)) return true;
  return /https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.|www\.google\.[^/]+\/maps|google\.[^/]+\/maps)/i.test(
    t
  );
}

export const LocationPicker: React.FC<LocationPickerProps> = ({
  address,
  lat,
  lng,
  mapsUrl,
  addressRequired = true,
  apiFetch,
  onChange,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const satLabelsLayerRef = useRef<L.TileLayer | null>(null);
  const isUserTypingAddressRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [mapStyle, setMapStyle] = useState<MapStyleMode>('street');
  const [focusTick, setFocusTick] = useState(0);
  const [searching, setSearching] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [resolvingLink, setResolvingLink] = useState(false);
  const [reverseGeocoding, setReverseGeocoding] = useState(false);
  const [candidates, setCandidates] = useState<GeocodeCandidate[]>([]);
  const [linkInput, setLinkInput] = useState(mapsUrl);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [geoStatusTone, setGeoStatusTone] = useState<'success' | 'warning'>('success');

  useEffect(() => {
    setLinkInput(mapsUrl);
  }, [mapsUrl]);

  const applyCoordinates = useCallback(
    (
      nextLat: number,
      nextLng: number,
      options?: {
        nextAddress?: string;
        preserveMapsUrl?: string;
        statusMessage?: string;
        statusTone?: 'success' | 'warning';
      }
    ) => {
      const fixedLat = Number(nextLat.toFixed(6));
      const fixedLng = Number(nextLng.toFixed(6));
      const gUrl =
        options?.preserveMapsUrl ||
        `https://www.google.com/maps/search/?api=1&query=${fixedLat},${fixedLng}`;

      onChangeRef.current({
        lat: fixedLat,
        lng: fixedLng,
        mapsUrl: gUrl,
        ...(options?.nextAddress !== undefined ? { address: options.nextAddress } : {}),
      });
      setFocusTick((t) => t + 1);
      if (options?.statusMessage) {
        setGeoStatus(options.statusMessage);
        setGeoStatusTone(options.statusTone || 'success');
      }
      setGeoError(null);
    },
    []
  );

  const fetchReverseAddress = useCallback(
    async (targetLat: number, targetLng: number): Promise<string> => {
      try {
        const res = await apiFetch<{ results: GeocodeCandidate[] }>(
          `/api/geocode?lat=${encodeURIComponent(String(targetLat))}&lng=${encodeURIComponent(
            String(targetLng)
          )}`
        );
        return res.results?.[0]?.displayName || '';
      } catch {
        return '';
      }
    },
    [apiFetch]
  );

  // Initialize OpenStreetMap / Leaflet engine (zero API key required, mobile-optimized)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const initialPos: [number, number] =
      lat !== null && lng !== null ? [lat, lng] : [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng];
    const map = L.map(container, {
      center: initialPos,
      zoom: lat !== null && lng !== null ? 16 : 12,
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

    const bindMarkerDrag = (m: L.Marker) => {
      m.on('dragend', () => {
        const pos = m.getLatLng();
        applyCoordinates(pos.lat, pos.lng, {
          statusMessage: 'Đã cập nhật tọa độ theo vị trí ghim vừa kéo.',
        });
      });
    };

    if (lat !== null && lng !== null) {
      const marker = L.marker([lat, lng], {
        icon: createPinIcon(),
        draggable: true,
      }).addTo(map);
      bindMarkerDrag(marker);
      markerRef.current = marker;
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      applyCoordinates(e.latlng.lat, e.latlng.lng, {
        statusMessage: 'Đã đặt ghim tại điểm vừa chọn trên bản đồ.',
      });
    });

    mapRef.current = map;

    const handleInvalidate = () => map.invalidateSize();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(handleInvalidate)
        : null;
    if (ro) ro.observe(container);
    window.addEventListener('orientationchange', handleInvalidate);
    const timerId = window.setTimeout(handleInvalidate, 240);

    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('orientationchange', handleInvalidate);
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      streetLayerRef.current = null;
      satLayerRef.current = null;
      satLabelsLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync Leaflet tile style (street vs satellite)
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

  // Sync Leaflet draggable marker position when lat/lng updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (lat !== null && lng !== null) {
      if (!markerRef.current) {
        const marker = L.marker([lat, lng], {
          icon: createPinIcon(),
          draggable: true,
        }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          applyCoordinates(pos.lat, pos.lng, {
            statusMessage: 'Đã cập nhật tọa độ theo vị trí ghim vừa kéo.',
          });
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng([lat, lng]);
      }
      map.setView([lat, lng], Math.max(map.getZoom(), 16), { animate: true });
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
  }, [lat, lng, focusTick, applyCoordinates]);

  // Debounced auto-suggest address search while typing
  useEffect(() => {
    if (!isUserTypingAddressRef.current) return;
    const query = address.trim();
    if (query.length < 3) {
      setCandidates([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        setSearching(true);
        const res = await apiFetch<{ results: GeocodeCandidate[] }>(
          `/api/geocode?q=${encodeURIComponent(query)}`
        );
        if (isUserTypingAddressRef.current) {
          setCandidates(res.results || []);
        }
      } catch {
        // Silent fail for background auto-suggest; manual search still shows error
      } finally {
        setSearching(false);
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [address, apiFetch]);

  async function handleSearchAddress() {
    if (!address.trim() || address.trim().length < 2) {
      setGeoError('Nhập ít nhất 2 ký tự địa chỉ để tìm trên bản đồ.');
      return;
    }
    isUserTypingAddressRef.current = false;
    setGeoError(null);
    setGeoStatus(null);
    setSearching(true);
    try {
      const res = await apiFetch<{ results: GeocodeCandidate[] }>(
        `/api/geocode?q=${encodeURIComponent(address.trim())}`
      );
      setCandidates(res.results || []);
      if (!res.results || res.results.length === 0) {
        setGeoError(
          'Không tìm thấy địa điểm khớp. Bạn có thể bấm "Định vị hiện tại", dán link Google Maps hoặc chạm lên bản đồ.'
        );
      }
    } catch (err) {
      setGeoError(err instanceof Error ? err.message : 'Lỗi tìm địa điểm.');
    } finally {
      setSearching(false);
    }
  }

  async function handleLocateCurrentPosition() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Trình duyệt hoặc thiết bị này không hỗ trợ định vị GPS.');
      return;
    }

    setGeoError(null);
    setGeoStatus(null);
    setLocatingGps(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));

        let autoAddress: string | undefined;
        if (!address.trim()) {
          const found = await fetchReverseAddress(nextLat, nextLng);
          if (found) {
            isUserTypingAddressRef.current = false;
            autoAddress = found;
          }
        }

        applyCoordinates(nextLat, nextLng, {
          nextAddress: autoAddress,
          statusMessage: autoAddress
            ? 'Đã ghim vị trí hiện tại và tự điền địa chỉ.'
            : 'Đã ghim theo vị trí GPS hiện tại của bạn.',
        });
        setCandidates([]);
        setLocatingGps(false);
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            'Bạn chưa cấp quyền truy cập vị trí. Hãy bật quyền Vị trí cho trình duyệt rồi thử lại.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Quá thời gian chờ tín hiệu GPS. Hãy thử lại hoặc chọn trực tiếp trên bản đồ.');
        } else {
          setGeoError('Không lấy được vị trí hiện tại. Hãy kiểm tra GPS/mạng hoặc ghim thủ công.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  async function handleReverseFillAddress() {
    if (lat === null || lng === null) return;
    setReverseGeocoding(true);
    setGeoError(null);
    const found = await fetchReverseAddress(lat, lng);
    setReverseGeocoding(false);
    if (found) {
      isUserTypingAddressRef.current = false;
      onChange({ address: found });
      setGeoStatus('Đã cập nhật địa chỉ từ tọa độ ghim.');
    } else {
      setGeoError('Không tra cứu được tên đường tại tọa độ này.');
    }
  }

  async function handleResolveLink(overrideInput?: string) {
    const trimmed = (overrideInput ?? linkInput).trim();
    if (!trimmed) return;
    setGeoError(null);
    setGeoStatus(null);

    const coordMatch = trimmed.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);
    if (coordMatch) {
      const nextLat = Number(coordMatch[1]);
      const nextLng = Number(coordMatch[2]);
      let autoAddress: string | undefined;
      if (!address.trim()) {
        const found = await fetchReverseAddress(nextLat, nextLng);
        if (found) {
          isUserTypingAddressRef.current = false;
          autoAddress = found;
        }
      }
      applyCoordinates(nextLat, nextLng, {
        nextAddress: autoAddress,
        statusMessage: 'Đã lấy tọa độ từ chuỗi kinh độ/vĩ độ.',
      });
      return;
    }

    setResolvingLink(true);
    try {
      const res = await apiFetch<{
        lat: number;
        lng: number;
        precision?: 'pin' | 'viewport';
        resolvedUrl: string;
        suggestedAddress?: string;
      }>('/api/resolve-maps-link', {
        method: 'POST',
        body: JSON.stringify({ url: trimmed }),
      });

      let nextAddress: string | undefined;
      if (!address.trim() && res.suggestedAddress) {
        isUserTypingAddressRef.current = false;
        nextAddress = res.suggestedAddress;
      }

      const isViewportOnly = res.precision === 'viewport';
      applyCoordinates(res.lat, res.lng, {
        nextAddress,
        preserveMapsUrl: trimmed,
        statusTone: isViewportOnly ? 'warning' : 'success',
        statusMessage: isViewportOnly
          ? 'Liên kết chỉ chứa tâm khung nhìn bản đồ (không có ghim cụ thể) — vui lòng kiểm tra hoặc kéo chỉnh lại ghim cam nếu cần.'
          : nextAddress
          ? 'Đã trích xuất tọa độ ghim chính xác và gợi ý địa chỉ từ link Google Maps.'
          : 'Đã trích xuất tọa độ ghim chính xác từ link Google Maps.',
      });
      setCandidates([]);
    } catch (err) {
      setGeoError(
        err instanceof Error ? err.message : 'Không trích xuất được tọa độ từ liên kết.'
      );
    } finally {
      setResolvingLink(false);
    }
  }

  const previewGoogleMapsUrl =
    lat !== null && lng !== null
      ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
      : sanitizeSafeHttpUrl(mapsUrl) ||
        (address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : '');

  return (
    <div className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Địa chỉ chi tiết{' '}
            {addressRequired ? (
              <span className="text-red-600 dark:text-red-400">*</span>
            ) : (
              <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                (có thể bỏ trống và cập nhật sau)
              </span>
            )}
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLocateCurrentPosition}
              disabled={locatingGps}
              className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 disabled:opacity-50 cursor-pointer touch-manipulation"
            >
              {locatingGps ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
              <span>{locatingGps ? 'Đang định vị...' : 'Định vị hiện tại'}</span>
            </button>

            {previewGoogleMapsUrl && (
              <a
                href={previewGoogleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <span>Mở Google Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          <ClearableInput
            type="text"
            value={address}
            onChange={(e) => {
              isUserTypingAddressRef.current = true;
              onChange({ address: e.target.value });
            }}
            onClear={() => {
              isUserTypingAddressRef.current = true;
              setCandidates([]);
              onChange({ address: '' });
            }}
            clearButtonLabel="Xóa địa chỉ"
            containerClassName="flex-1"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearchAddress();
              }
            }}
            placeholder="Nhập số nhà, tên đường hoặc tên quán để gợi ý tự động..."
            className="w-full h-10 px-3 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
          />
          <button
            type="button"
            onClick={() => void handleSearchAddress()}
            disabled={searching}
            className="h-10 px-3.5 bg-orange-600 hover:bg-orange-700 disabled:bg-zinc-400 dark:disabled:bg-zinc-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
          >
            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Tìm ghim</span>
          </button>
        </div>

        {candidates.length > 0 && (
          <div className="relative z-20 mt-1.5 border border-zinc-200 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-900 shadow-md divide-y divide-zinc-100 dark:divide-zinc-800 max-h-44 overflow-y-auto">
            {candidates.map((cand, i) => (
              <button
                key={`${cand.lat}_${cand.lng}_${i}`}
                type="button"
                onClick={() => {
                  isUserTypingAddressRef.current = false;
                  applyCoordinates(cand.lat, cand.lng, {
                    nextAddress: cand.displayName,
                    statusMessage: 'Đã chọn địa điểm từ gợi ý.',
                  });
                  setCandidates([]);
                }}
                className="w-full text-left px-3 py-2.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 flex items-start gap-2 cursor-pointer touch-manipulation"
              >
                <MapPin className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                <span className="line-clamp-2">{cand.displayName}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
          Dán link Google Maps (kể cả link rút gọn maps.app.goo.gl) hoặc tọa độ
        </label>
        <div className="flex gap-2">
          <ClearableInput
            type="text"
            value={linkInput}
            onChange={(e) => {
              const val = e.target.value;
              setLinkInput(val);
              onChange({ mapsUrl: val });
            }}
            onClear={() => {
              setLinkInput('');
              onChange({ mapsUrl: '' });
            }}
            clearButtonLabel="Xóa liên kết hoặc tọa độ"
            containerClassName="flex-1"
            leftIcon={<Link2 className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text').trim();
              if (looksLikeMapsUrlOrCoords(pasted)) {
                setLinkInput(pasted);
                onChange({ mapsUrl: pasted });
                void handleResolveLink(pasted);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleResolveLink();
              }
            }}
            placeholder="https://maps.app.goo.gl/... hoặc 10.8037, 106.7351"
            className="w-full h-10 pl-8 pr-3 text-xs font-mono bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-600"
          />
          <button
            type="button"
            onClick={() => void handleResolveLink()}
            disabled={resolvingLink || !linkInput.trim()}
            className="h-10 px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-50 text-zinc-800 dark:text-zinc-200 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
          >
            {resolvingLink && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{resolvingLink ? 'Đang lấy...' : 'Lấy tọa độ'}</span>
          </button>
        </div>
      </div>

      {geoError && (
        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 rounded-lg px-3 py-2">
          {geoError}
        </p>
      )}
      {geoStatus && !geoError && (
        <p
          className={
            geoStatusTone === 'warning'
              ? 'text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 rounded-lg px-3 py-1.5'
              : 'text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 rounded-lg px-3 py-1.5'
          }
        >
          {geoStatus}
        </p>
      )}

      <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-950">
        {/* Dedicated Top Toolbar above the map — zero overlap with map tiles or dragged pin */}
        <div className="px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
            Bản đồ ghim vị trí (OpenStreetMap)
          </span>
          <div className="inline-flex items-center bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg p-0.5 shadow-2xs shrink-0">
            <button
              type="button"
              onClick={() => setMapStyle('street')}
              className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors touch-manipulation whitespace-nowrap ${
                mapStyle === 'street'
                  ? 'bg-orange-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Đường phố</span>
            </button>
            <button
              type="button"
              onClick={() => setMapStyle('satellite')}
              className={`h-7 px-2.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors touch-manipulation whitespace-nowrap ${
                mapStyle === 'satellite'
                  ? 'bg-orange-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Vệ tinh
            </button>
          </div>
        </div>

        <div className="relative isolate z-0 w-full h-[230px] sm:h-[260px] overflow-hidden">
          <div ref={mapContainerRef} className="w-full h-full" />
        </div>

        <div className="px-3 py-2 bg-white dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>Chạm bản đồ hoặc kéo thả ghim cam để chỉnh vị trí</span>
          <div className="flex items-center gap-2">
            {lat !== null && lng !== null && (
              <button
                type="button"
                onClick={() => void handleReverseFillAddress()}
                disabled={reverseGeocoding}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 cursor-pointer touch-manipulation"
              >
                {reverseGeocoding ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>Điền địa chỉ từ ghim</span>
              </button>
            )}
            <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
              {lat !== null && lng !== null
                ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
                : 'Chưa ghim tọa độ'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
