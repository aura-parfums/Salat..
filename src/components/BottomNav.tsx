import React from 'react';
import {
  MosqueHomeIcon,
  MushafBookIcon,
  OrnamentalGearIcon,
  SalatIconProps,
  TasbihBeadsIcon,
} from './SalatIcons';

export type AppTab = 'home' | 'adhkar' | 'quran' | 'settings';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  Icon: React.ComponentType<SalatIconProps>;
}> = [
  { id: 'home', label: 'الرئيسية', Icon: MosqueHomeIcon },
  { id: 'adhkar', label: 'الأذكار', Icon: TasbihBeadsIcon },
  { id: 'quran', label: 'القرآن', Icon: MushafBookIcon },
  { id: 'settings', label: 'الإعدادات', Icon: OrnamentalGearIcon },
];

export const BottomNav: React.FC<BottomNavProps> = React.memo(({ activeTab, onSelectTab }) => {
  return (
    <div className="fixed bottom-safe-dock inset-x-0 z-40 flex justify-center pointer-events-none px-3">
      <nav
        aria-label="التنقل الرئيسي"
        className="pointer-events-auto inline-flex items-center gap-1 p-1.5 rounded-full bg-[#F9F9FF]/[0.97] dark:bg-[#191C23]/[0.97] border border-[#D4C4B1] dark:border-[#2A2E37] shadow-[0_8px_22px_rgba(25,28,35,0.12)] dark:shadow-[0_10px_24px_rgba(0,0,0,0.48)] max-w-full"
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative inline-flex items-center justify-center gap-1.5 rounded-full px-3 sm:px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold transition-[background-color,color,transform] duration-150 active:scale-[0.95] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
                isActive
                  ? 'bg-[#805600] text-[#F9F9FF] dark:bg-[#F4B858] dark:text-[#281800]'
                  : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden={true} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
});
