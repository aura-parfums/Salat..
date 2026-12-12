import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Navigation, Search, X } from 'lucide-react';
import { MihrabPinIcon } from './SalatIcons';
import { CITIES, CityLocation } from '../data/cities';
import { normalizeArabicSearch } from '../utils/quranApi';
import { ApiCityRecord, fetchAvailableMoroccanCities } from '../utils/salahApi';

interface CitySelectorModalProps {
  isOpen: boolean;
  selectedCity: CityLocation;
  onSelectCity: (city: CityLocation) => void;
  onClose: () => void;
}

export const CitySelectorModal: React.FC<CitySelectorModalProps> = ({
  isOpen,
  selectedCity,
  onSelectCity,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [apiCities, setApiCities] = useState<ApiCityRecord[]>([]);
  const [loadingApiCities, setLoadingApiCities] = useState(false);
  const [apiError, setApiError] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || apiCities.length > 0) return;

    let active = true;
    setLoadingApiCities(true);
    setApiError(false);

    void fetchAvailableMoroccanCities()
      .then((list) => {
        if (!active) return;
        setApiCities(list);
      })
      .catch(() => {
        if (!active) return;
        setApiError(true);
      })
      .finally(() => {
        if (active) setLoadingApiCities(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, apiCities.length]);

  const combinedCities = useMemo<CityLocation[]>(() => {
    const map = new Map<string, CityLocation>();

    // Keep Drarga (linked to Agadir cityId 117) first
    const drarga = CITIES[0];
    map.set(`drarga-${drarga.nameAr}`, drarga);

    // Add all 190 Moroccan cities from api-salah.vercel.app
    for (const c of apiCities) {
      const nameAr = c.arabicCityName || c.ar;
      if (!nameAr) continue;
      const existing = CITIES.find((preset) => preset.apiCityId === c.id && preset.id !== 'drarga');
      map.set(`api-${c.id}`, {
        id: existing ? existing.id : `ma-${c.id}`,
        apiCityId: c.id,
        nameAr,
        regionAr: 'المغرب · وزارة الأوقاف',
        latitude: existing ? existing.latitude : 31.7917,
        longitude: existing ? existing.longitude : -7.0926,
        timeZone: 'Africa/Casablanca',
        method: 'morocco',
      });
    }

    // Add fallback presets (and international cities like Makkah, Madinah, Cairo, Dubai)
    for (const preset of CITIES.slice(1)) {
      if (preset.apiCityId && apiCities.length > 0) continue;
      map.set(preset.id, preset);
    }

    return Array.from(map.values());
  }, [apiCities]);

  const filteredCities = useMemo(() => {
    const normQuery = normalizeArabicSearch(query);
    if (!normQuery) return combinedCities;
    return combinedCities.filter(
      (c) =>
        normalizeArabicSearch(c.nameAr).includes(normQuery) ||
        normalizeArabicSearch(c.regionAr).includes(normQuery)
    );
  }, [combinedCities, query]);

  if (!isOpen) return null;

  const handleUseGeolocation = () => {
    if (!navigator.geolocation) {
      setGeoError('المتصفح لا يدعم تحديد الموقع الجغرافي');
      return;
    }

    setLocating(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Casablanca';
        const customCity: CityLocation = {
          id: 'gps-current',
          nameAr: 'موقعي الحالي',
          regionAr: `${latitude.toFixed(2)}°، ${longitude.toFixed(2)}°`,
          latitude,
          longitude,
          timeZone: tz,
          method: tz.includes('Casablanca')
            ? 'morocco'
            : tz.includes('Riyadh')
            ? 'ummAlQura'
            : tz.includes('Cairo')
            ? 'egyptian'
            : 'mwl',
        };
        setLocating(false);
        onSelectCity(customCity);
        onClose();
      },
      () => {
        setLocating(false);
        setGeoError('تعذر الوصول إلى الموقع، يرجى اختيار المدينة من القائمة');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/72 p-0 sm:p-4 animate-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="اختيار المدينة"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#F9F9FF] dark:bg-[#191C23] border-t sm:border border-[#D4C4B1] dark:border-[#2A2E37] p-5 pb-safe flex flex-col gap-4 max-h-[85vh] animate-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[#D4C4B1] dark:bg-[#2A2E37] mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <h2 className="font-title text-lg font-bold text-[#191C23] dark:text-[#F5F6FA]">
              اختيار المدينة
            </h2>
            {apiCities.length > 0 && (
              <span className="text-xs text-[#504537] dark:text-[#A9ABB4] tabular-nums">
                {apiCities.length} مدينة مغربية متاحة
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex items-center justify-center rounded-full min-w-[44px] min-h-[44px] text-[#504537] dark:text-[#A9ABB4] hover:bg-[#ECEDF8] dark:hover:bg-[#272A32] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleUseGeolocation}
          disabled={locating}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#F4B858] text-[#281800] px-4 py-3 min-h-[48px] text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{locating ? 'جارٍ تحديد موقعك...' : 'تحديد موقعي الحالي تلقائياً'}</span>
        </button>

        {geoError && (
          <p className="text-xs text-[#BA1A1A] dark:text-[#FFB4AB] text-center">
            {geoError}
          </p>
        )}

        <div className="relative">
          <Search
            className="w-4 h-4 text-[#504537] dark:text-[#A9ABB4] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن مدينة..."
            className="w-full rounded-2xl bg-[#ECEDF8] dark:bg-[#1D2027] border border-[#D4C4B1] dark:border-[#2A2E37] pr-10 pl-4 py-2.5 min-h-[44px] text-sm text-[#191C23] dark:text-[#F5F6FA] placeholder:text-[#504537]/70 dark:placeholder:text-[#A9ABB4]/70 focus:outline-none focus:ring-2 focus:ring-[#F4B858]"
          />
        </div>

        {loadingApiCities && (
          <div className="flex items-center justify-center gap-2 py-2 text-xs text-[#504537] dark:text-[#A9ABB4]">
            <Loader2 className="w-4 h-4 animate-spin text-[#F4B858]" aria-hidden="true" />
            <span>جارٍ تحميل المدن المغربية...</span>
          </div>
        )}

        {apiError && apiCities.length === 0 && (
          <p className="text-xs text-[#504537] dark:text-[#A9ABB4] text-center">
            يتم عرض المدن الافتراضية حالياً
          </p>
        )}

        <ul className="overflow-y-auto flex-1 divide-y divide-[#D4C4B1]/60 dark:divide-[#2A2E37]/80">
          {filteredCities.length === 0 ? (
            <li className="py-8 text-center text-sm text-[#504537] dark:text-[#A9ABB4]">
              لا توجد مدينة مطابقة لبحثك
            </li>
          ) : (
            filteredCities.map((city) => {
              const active =
                city.id === selectedCity.id ||
                (city.apiCityId !== undefined &&
                  city.apiCityId === selectedCity.apiCityId &&
                  city.nameAr === selectedCity.nameAr);

              return (
                <li key={city.id} className="cv-list-item">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCity(city);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-3 min-h-[52px] rounded-xl text-start transition-colors ${
                      active
                        ? 'bg-[#F4B858]/15 text-[#191C23] dark:text-[#F5F6FA]'
                        : 'hover:bg-[#ECEDF8] dark:hover:bg-[#272A32]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <MihrabPinIcon
                        className={`w-[18px] h-[18px] shrink-0 ${
                          active
                            ? 'text-[#805600] dark:text-[#F4B858]'
                            : 'text-[#504537] dark:text-[#A9ABB4]'
                        }`}
                        aria-hidden={true}
                      />
                      <div className="flex flex-col">
                        <span className="font-title text-sm font-semibold text-[#191C23] dark:text-[#F5F6FA]">
                          {city.nameAr}
                        </span>
                        <span className="text-xs text-[#504537] dark:text-[#A9ABB4]">
                          {city.regionAr}
                        </span>
                      </div>
                    </div>

                    {active && (
                      <Check
                        className="w-4 h-4 text-[#805600] dark:text-[#F4B858] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
};
