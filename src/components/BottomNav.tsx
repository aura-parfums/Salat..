import React from 'react';
import { BookOpen, Home, Settings } from 'lucide-react';

export type AppTab = 'home' | 'quran' | 'settings';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <div className="fixed bottom-5 inset-x-0 z-40 flex justify-center pointer-events-none px-4">
      <nav
        aria-label="التنقل الرئيسي"
        className="pointer-events-auto inline-flex items-center gap-1 p-1.5 rounded-full bg-[#F9F9FF]/92 dark:bg-[#161A23]/92 backdrop-blur-xl border border-[#D4C4B1]/85 dark:border-[#2E3440] shadow-[0_16px_40px_rgba(16,19,26,0.18)] dark:shadow-[0_18px_44px_rgba(0,0,0,0.65)]"
      >
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 sm:px-5 py-2.5 min-h-[44px] text-sm font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
            activeTab === 'home'
              ? 'bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] shadow-[0_4px_14px_rgba(244,184,88,0.28)]'
              : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] hover:bg-[#ECEDF8]/75 dark:hover:bg-[#272A31]/65'
          }`}
        >
          <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>الرئيسية</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('quran')}
          aria-current={activeTab === 'quran' ? 'page' : undefined}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 sm:px-5 py-2.5 min-h-[44px] text-sm font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
            activeTab === 'quran'
              ? 'bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] shadow-[0_4px_14px_rgba(244,184,88,0.28)]'
              : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] hover:bg-[#ECEDF8]/75 dark:hover:bg-[#272A31]/65'
          }`}
        >
          <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>القرآن</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 sm:px-5 py-2.5 min-h-[44px] text-sm font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
            activeTab === 'settings'
              ? 'bg-gradient-to-b from-[#F7C266] to-[#E8A73B] text-[#281800] shadow-[0_4px_14px_rgba(244,184,88,0.28)]'
              : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA] hover:bg-[#ECEDF8]/75 dark:hover:bg-[#272A31]/65'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>الإعدادات</span>
        </button>
      </nav>
    </div>
  );
};
