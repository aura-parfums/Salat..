import React from 'react';
import { BookOpen, Home, Settings, Sparkles } from 'lucide-react';

export type AppTab = 'home' | 'adhkar' | 'quran' | 'settings';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'home', label: 'الرئيسية', Icon: Home },
  { id: 'adhkar', label: 'الأذكار', Icon: Sparkles },
  { id: 'quran', label: 'القرآن', Icon: BookOpen },
  { id: 'settings', label: 'الإعدادات', Icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = React.memo(({ activeTab, onSelectTab }) => {
  return (
    <div className="fixed bottom-4 inset-x-0 z-40 flex justify-center pointer-events-none px-3">
      <nav
        aria-label="التنقل الرئيسي"
        className="pointer-events-auto inline-flex items-center gap-1 p-1.5 rounded-full bg-[#F9F9FF]/[0.99] dark:bg-[#161A23]/[0.99] border border-[#D4C4B1]/90 dark:border-[#2E3440] shadow-[0_8px_22px_rgba(16,19,26,0.14)] dark:shadow-[0_10px_24px_rgba(0,0,0,0.48)] max-w-full"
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
                  ? 'bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] shadow-sm'
                  : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
              }`}
            >
              <Icon
                className="w-4 h-4 shrink-0"
                aria-hidden={true}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
});
