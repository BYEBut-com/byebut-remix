import React from 'react';
import Link from 'next/link';
import { Home, Code, Cloud, User } from 'lucide-react';
import { usePathname } from 'next/navigation';

const navItems = [
  { icon: Home, label: 'Home', href: '/' },
  { icon: Code, label: 'IDE', href: '/ide' },
  { icon: Cloud, label: 'Climate', href: '/climate' },
  { icon: User, label: 'Profile', href: '/profile' },
];

/**
 * Bottom Navigation Bar para mobile
 * Thumb-friendly touch targets (44x44px minimum)
 * Auto-hidden en desktop (md:hidden)
 * 
 * @example
 * ```tsx
 * // En layout.tsx
 * <body>
 *   {children}
 *   <BottomNav />
 * </body>
 * ```
 */
export const BottomNav: React.FC = () => {
  const pathname = usePathname();
  
  return (
    <nav 
      className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 md:hidden z-50"
      role="navigation"
      aria-label="Mobile navigation"
    >
      <div className="flex justify-around items-center h-16">
        {navItems.map(({ icon: Icon, label, href }) => {
          const isActive = pathname === href;
          
          return (
            <Link
              key={href}
              href={href}
              className={`
                flex flex-col items-center justify-center flex-1 h-full
                transition-colors duration-200
                ${isActive 
                  ? 'text-blue-600 dark:text-blue-400' 
                  : 'text-gray-600 dark:text-gray-400'
                }
                active:bg-gray-100 dark:active:bg-gray-800
                mobile-touch-target
              `}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={24} aria-hidden="true" />
              <span className="text-xs mt-1">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
