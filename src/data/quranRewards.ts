import type { AchievementBadge } from '../utils/achievementsEngine';

export interface QuranRewardState {
  type: 'surah' | 'special' | 'khatmah';
  title: string;
  subtitle: string;
  quote: string;
  source: string;
  dua?: string;
  completedSurahsCount: number;
  readPagesCount: number;
  khatmahCount: number;
  newlyUnlockedBadges?: AchievementBadge[];
}

export interface BlessedPassageShortcut {
  id: string;
  titleAr: string;
  subtitleAr: string;
  pageNumber: number;
  surahNumber?: number;
  targetGlobalAyah?: number;
  virtueQuote: string;
  virtueSource: string;
}

export const BLESSED_PASSAGES: BlessedPassageShortcut[] = [
  {
    id: 'fatiha',
    titleAr: 'سورة الفاتحة',
    subtitleAr: 'صفحة 1 · أم القرآن',
    pageNumber: 1,
    surahNumber: 1,
    virtueQuote:
      '«وَاللَّهِ مَا أُنْزِلَ فِي التَّوْرَاةِ وَلَا فِي الْإِنْجِيلِ وَلَا فِي الزَّبُورِ وَلَا فِي الْفُرْقَانِ مِثْلُهَا، إِنَّهَا السَّبْعُ الْمَثَانِي وَالْقُرْآنُ الْعَظِيمُ الَّذِي أُعْطِيتُهُ»',
    virtueSource: 'رواه الترمذي وصححه (عن أبي هريرة وأُبي بن كعب)',
  },
  {
    id: 'kursi',
    titleAr: 'آية الكرسي',
    subtitleAr: 'صفحة 42 · أعظم آية',
    pageNumber: 42,
    surahNumber: 2,
    targetGlobalAyah: 262, // Surah 2, Ayah 255
    virtueQuote:
      '«يَا أَبَا الْمُنْذِرِ، أَتَدْرِي أَيُّ آيَةٍ مِنْ كِتَابِ اللَّهِ مَعَكَ أَعْظَمُ؟ قَالَ: اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ، فَضَرَبَ فِي صَدْرِي وَقَالَ: لِيَهْنِكَ الْعِلْمُ أَبَا الْمُنْذِرِ»',
    virtueSource: 'رواه مسلم',
  },
  {
    id: 'baqarah-end',
    titleAr: 'خواتيم البقرة',
    subtitleAr: 'صفحة 49 · الآيتان 285-286',
    pageNumber: 49,
    surahNumber: 2,
    targetGlobalAyah: 293, // Surah 2, Ayah 286
    virtueQuote:
      '«مَنْ قَرَأَ بِالْآيَتَيْنِ مِنْ آخِرِ سُورَةِ الْبَقَرَةِ فِي لَيْلَةٍ كَفَتَاهُ»',
    virtueSource: 'متفق عليه (البخاري ومسلم)',
  },
  {
    id: 'kahf',
    titleAr: 'سورة الكهف',
    subtitleAr: 'صفحة 293 · نور الجمعة',
    pageNumber: 293,
    surahNumber: 18,
    virtueQuote:
      '«مَنْ حَفِظَ عَشْرَ آيَاتٍ مِنْ أَوَّلِ سُورَةِ الْكَهْفِ عُصِمَ مِنَ الدَّجَّالِ» وفي رواية: «مَنْ قَرَأَ سُورَةَ الْكَهْفِ فِي يَوْمِ الْجُمُعَةِ أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الْجُمُعَتَيْنِ»',
    virtueSource: 'رواه مسلم، والرواية الثانية رواه الحاكم والبيهقي',
  },
  {
    id: 'mulk',
    titleAr: 'سورة الملك',
    subtitleAr: 'صفحة 562 · المانعة المنجية',
    pageNumber: 562,
    surahNumber: 67,
    virtueQuote:
      '«إِنَّ سُورَةً مِنَ الْقُرْآنِ ثَلَاثُونَ آيَةً شَفَعَتْ لِرَجُلٍ حَتَّى غُفِرَ لَهُ، وَهِيَ سُورَةُ تَبَارَكَ الَّذِي بِيَدِهِ الْمُلْكُ»',
    virtueSource: 'رواه الترمذي وأبو داود وحسنه الألباني',
  },
  {
    id: 'ikhlas-muawwidhat',
    titleAr: 'الإخلاص والمعوذتان',
    subtitleAr: 'صفحة 604 · ختام المصحف',
    pageNumber: 604,
    surahNumber: 112,
    virtueQuote:
      '«قُلْ هُوَ اللَّهُ أَحَدٌ وَالْمُعَوِّذَتَيْنِ حِينَ تُمْسِي وَحِينَ تُصْبِحُ ثَلَاثَ مَرَّاتٍ تَكْفِيكَ مِنْ كُلِّ شَيْءٍ»',
    virtueSource: 'رواه أبو داود والترمذي وحسنه',
  },
];

const SURAH_SPECIFIC_REWARDS: Record<number, { quote: string; source: string; note: string }> = {
  1: {
    note: 'قرأتَ أمَّ القرآن والسبع المثاني.',
    quote:
      '«وَاللَّهِ مَا أُنْزِلَ فِي التَّوْرَاةِ وَلَا فِي الْإِنْجِيلِ وَلَا فِي الزَّبُورِ وَلَا فِي الْفُرْقَانِ مِثْلُهَا، إِنَّهَا السَّبْعُ الْمَثَانِي وَالْقُرْآنُ الْعَظِيمُ الَّذِي أُعْطِيتُهُ»',
    source: 'رواه الترمذي وصححه',
  },
  2: {
    note: 'أتممتَ سنام القرآن؛ أخذُها بركة في البيت والنفس.',
    quote:
      '«اقْرَؤُوا سُورَةَ الْبَقَرَةِ، فَإِنَّ أَخْذَهَا بَرَكَةٌ، وَتَرْكَهَا حَسْرَةٌ، وَلَا تَسْتَطِيعُهَا الْبَطَلَةُ»',
    source: 'رواه مسلم',
  },
  3: {
    note: 'بارك الله لك في إتمام إحدى الزهراوين.',
    quote:
      '«اقْرَؤُوا الزَّهْرَاوَيْنِ: الْبَقَرَةَ وَسُورَةَ آلِ عِمْرَانَ، فَإِنَّهُمَا تَأْتِيَانِ يَوْمَ الْقِيَامَةِ كَأَنَّهُمَا غَمَامَتَانِ... تَحَاجَّانِ عَنْ أَصْحَابِهِمَا»',
    source: 'رواه مسلم',
  },
  18: {
    note: 'جعل الله لك فيها نوراً وهدايةً وعصمةً.',
    quote:
      '«مَنْ قَرَأَ سُورَةَ الْكَهْفِ فِي يَوْمِ الْجُمُعَةِ أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الْجُمُعَتَيْنِ»',
    source: 'رواه الحاكم والبيهقي وصححه الألباني',
  },
  67: {
    note: 'مواظبتك على سورة الملك حرزٌ وشفاعةٌ بإذن الله.',
    quote:
      '«إِنَّ سُورَةً مِنَ الْقُرْآنِ ثَلَاثُونَ آيَةً شَفَعَتْ لِرَجُلٍ حَتَّى غُفِرَ لَهُ، وَهِيَ سُورَةُ تَبَارَكَ الَّذِي بِيَدِهِ الْمُلْكُ»',
    source: 'رواه الترمذي وحسنه',
  },
  112: {
    note: 'سورة تعدل ثلث القرآن في الأجر والمعنى.',
    quote:
      '«أَيَعْجِزُ أَحَدُكُمْ أَنْ يَقْرَأَ فِي لَيْلَةٍ ثُلُثَ الْقُرْآنِ؟ ... قُلْ هُوَ اللَّهُ أَحَدٌ تَعْدِلُ ثُلُثَ الْقُرْآنِ»',
    source: 'رواه مسلم',
  },
  113: {
    note: 'تحصّنتَ بإحدى المعوذتين؛ حفظك الله من كل سوء.',
    quote:
      '«أَلَمْ تَرَ آيَاتٍ أُنْزِلَتِ اللَّيْلَةَ لَمْ يُرَ مِثْلُهُنَّ قَطُّ: قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ وَقُلْ أَعُوذُ بِرَبِّ النَّاسِ»',
    source: 'رواه مسلم',
  },
  114: {
    note: 'أتممتَ المعوذة الثانية وخاتمة المصحف الشريف.',
    quote:
      '«أَلَمْ تَرَ آيَاتٍ أُنْزِلَتِ اللَّيْلَةَ لَمْ يُرَ مِثْلُهُنَّ قَطُّ: قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ وَقُلْ أَعُوذُ بِرَبِّ النَّاسِ»',
    source: 'رواه مسلم',
  },
};

export function getSurahRewardState(params: {
  surahNumber: number;
  surahName: string;
  completedSurahsCount: number;
  readPagesCount: number;
  khatmahCount: number;
}): QuranRewardState {
  const custom = SURAH_SPECIFIC_REWARDS[params.surahNumber];
  return {
    type: 'surah',
    title: `أتممت ${params.surahName}`,
    subtitle:
      custom?.note ?? 'بوركت تلاوتك؛ فلك بكل حرفٍ قرأتَه عشر حسناتٍ بإذن الله.',
    quote:
      custom?.quote ??
      '«مَنْ قَرَأَ حَرْفًا مِنْ كِتَابِ اللَّهِ فَلَهُ بِهِ حَسَنَةٌ، وَالْحَسَنَةُ بِعَشْرِ أَمْثَالِهَا، لَا أَقُولُ الم حَرْفٌ، وَلَكِنْ أَلِفٌ حَرْفٌ وَلَامٌ حَرْفٌ وَمِيمٌ حَرْفٌ»',
    source: custom?.source ?? 'رواه الترمذي وصححه',
    completedSurahsCount: params.completedSurahsCount,
    readPagesCount: params.readPagesCount,
    khatmahCount: params.khatmahCount,
  };
}

export function getSpecialPassageRewardState(params: {
  passage: BlessedPassageShortcut;
  completedSurahsCount: number;
  readPagesCount: number;
  khatmahCount: number;
}): QuranRewardState {
  return {
    type: 'special',
    title: `تقبّل الله قراءتك: ${params.passage.titleAr}`,
    subtitle: 'حافظتَ على موضعٍ عظيمِ البركة والأجر من كتاب الله.',
    quote: params.passage.virtueQuote,
    source: params.passage.virtueSource,
    completedSurahsCount: params.completedSurahsCount,
    readPagesCount: params.readPagesCount,
    khatmahCount: params.khatmahCount,
  };
}

export function getKhatmahRewardState(params: {
  completedSurahsCount: number;
  readPagesCount: number;
  khatmahCount: number;
}): QuranRewardState {
  return {
    type: 'khatmah',
    title: 'هنيئاً لك ختم القرآن الكريم',
    subtitle:
      params.khatmahCount > 1
        ? `تقبّل الله منك الختمة رقم ${params.khatmahCount}؛ جعله الله شاهداً لك لا عليك.`
        : 'أعظم نعمةٍ وفّقك الله إليها؛ تقبّل الله منك ختم كتابه الكريم.',
    quote:
      '«يُقَالُ لِصَاحِبِ الْقُرْآنِ: اقْرَأْ، وَارْتَقِ، وَرَتِّلْ كَمَا كُنْتَ تُرَتِّلُ فِي الدُّنْيَا، فَإِنَّ مَنْزِلَتَكَ عِنْدَ آخِرِ آيَةٍ تَقْرَؤُهَا»',
    source: 'رواه أبو داود والترمذي وصححه',
    dua: 'اللَّهُمَّ ارْحَمْنِي بِالْقُرْآنِ وَاجْعَلْهُ لِي إِمَامًا وَنُورًا وَهُدًى وَرَحْمَةً، اللَّهُمَّ ذَكِّرْنِي مِنْهُ مَا نَسِيتُ وَعَلِّمْنِي مِنْهُ مَا جَهِلْتُ، وَارْزُقْنِي تِلَاوَتَهُ آنَاءَ اللَّيْلِ وَأَطْرَافَ النَّهَارِ.',
    completedSurahsCount: params.completedSurahsCount,
    readPagesCount: params.readPagesCount,
    khatmahCount: params.khatmahCount,
  };
}
