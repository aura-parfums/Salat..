export type CalculationPreset = 'morocco' | 'ummAlQura' | 'egyptian' | 'mwl' | 'dubai';

export interface CityLocation {
  id: string;
  apiCityId?: number;
  nameAr: string;
  regionAr: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  method: CalculationPreset;
}

export const CITIES: CityLocation[] = [
  {
    id: 'drarga',
    apiCityId: 117,
    nameAr: 'الدراركة',
    regionAr: 'أكادير، المغرب',
    latitude: 30.3833,
    longitude: -9.4833,
    timeZone: 'Africa/Casablanca',
    method: 'morocco',
  },
  {
    id: 'agadir',
    apiCityId: 117,
    nameAr: 'أكادير',
    regionAr: 'المغرب',
    latitude: 30.4278,
    longitude: -9.5981,
    timeZone: 'Africa/Casablanca',
    method: 'morocco',
  },
  {
    id: 'casablanca',
    apiCityId: 58,
    nameAr: 'الدار البيضاء',
    regionAr: 'المغرب',
    latitude: 33.5731,
    longitude: -7.5898,
    timeZone: 'Africa/Casablanca',
    method: 'morocco',
  },
  {
    id: 'rabat',
    apiCityId: 1,
    nameAr: 'الرباط',
    regionAr: 'المغرب',
    latitude: 34.0209,
    longitude: -6.8416,
    timeZone: 'Africa/Casablanca',
    method: 'morocco',
  },
  {
    id: 'marrakech',
    apiCityId: 104,
    nameAr: 'مراكش',
    regionAr: 'المغرب',
    latitude: 31.6295,
    longitude: -7.9811,
    timeZone: 'Africa/Casablanca',
    method: 'morocco',
  },
  {
    id: 'fes',
    apiCityId: 81,
    nameAr: 'فاس',
    regionAr: 'المغرب',
    latitude: 34.0181,
    longitude: -5.0078,
    timeZone: 'Africa/Casablanca',
    method: 'morocco',
  },
  {
    id: 'tangier',
    apiCityId: 14,
    nameAr: 'طنجة',
    regionAr: 'المغرب',
    latitude: 35.7595,
    longitude: -5.834,
    timeZone: 'Africa/Casablanca',
    method: 'morocco',
  },
  {
    id: 'makkah',
    nameAr: 'مكة المكرمة',
    regionAr: 'المملكة العربية السعودية',
    latitude: 21.3891,
    longitude: 39.8579,
    timeZone: 'Asia/Riyadh',
    method: 'ummAlQura',
  },
  {
    id: 'madinah',
    nameAr: 'المدينة المنورة',
    regionAr: 'المملكة العربية السعودية',
    latitude: 24.5247,
    longitude: 39.5692,
    timeZone: 'Asia/Riyadh',
    method: 'ummAlQura',
  },
  {
    id: 'riyadh',
    nameAr: 'الرياض',
    regionAr: 'المملكة العربية السعودية',
    latitude: 24.7136,
    longitude: 46.6753,
    timeZone: 'Asia/Riyadh',
    method: 'ummAlQura',
  },
  {
    id: 'cairo',
    nameAr: 'القاهرة',
    regionAr: 'مصر',
    latitude: 30.0444,
    longitude: 31.2357,
    timeZone: 'Africa/Cairo',
    method: 'egyptian',
  },
  {
    id: 'dubai',
    nameAr: 'دبي',
    regionAr: 'الإمارات العربية المتحدة',
    latitude: 25.2048,
    longitude: 55.2708,
    timeZone: 'Asia/Dubai',
    method: 'dubai',
  },
];

export const DEFAULT_CITY = CITIES[0];
