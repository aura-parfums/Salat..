import React from 'react';
import { motion } from 'motion/react';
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
    <div className="fixed bottom-4 inset-x-0 z-40 flex justify-center pointer-events-none px-3 transform-gpu">
      <nav
        aria-label="التنقل الرئيسي"
        className="pointer-events-auto inline-flex items-center gap-1 p-1.5 rounded-full bg-[#F9F9FF]/[0.98] dark:bg-[#161A23]/[0.98] backdrop-blur-md border border-[#D4C4B1]/90 dark:border-[#2E3440] shadow-[0_8px_24px_rgba(16,19,26,0.14)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.52)] max-w-full"
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <motion.button
              key={id}
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative inline-flex items-center justify-center gap-1.5 rounded-full px-3 sm:px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B858] ${
                isActive
                  ? 'text-[#281800]'
                  : 'text-[#504537] dark:text-[#A9ABB4] hover:text-[#191C23] dark:hover:text-[#F5F6FA]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-gradient-to-b from-[#F7C266] to-[#E8A73B] shadow-sm"
                />
              )}
              <Icon
                className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-200 ${
                  isActive ? 'scale-105' : ''
                }`}
                aria-hidden={true}
              />
              <span className="relative z-10">{label}</span>
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
});
