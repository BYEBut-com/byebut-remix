import React from 'react';
import Logo, { Isotipo, AppIcon } from './Logo';

/**
 * Logo Component Usage Examples
 * 
 * This file demonstrates the three main variants of the Logo component:
 * - variant="full" (isotipo + wordmark)
 * - variant="icon" (isotipo only)
 * - variant="app-icon" (squircle app icon)
 */

export const LogoExamples: React.FC = () => {
  return (
    <div className="flex flex-col gap-8 p-8 bg-slate-50 dark:bg-slate-900 rounded-lg">
      <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
        Logo Component Examples
      </h2>

      {/* Example 1: Full Logo (isotipo + wordmark) */}
      <div className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300">
          Full Logo (isotipo + wordmark)
        </h3>
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex flex-col items-center gap-2">
            <Logo variant="full" size="sm" />
            <span className="text-xs text-slate-500">sm</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="full" size="md" />
            <span className="text-xs text-slate-500">md</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="full" size="lg" />
            <span className="text-xs text-slate-500">lg</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="full" size="xl" />
            <span className="text-xs text-slate-500">xl</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="full" size={80} />
            <span className="text-xs text-slate-500">80px</span>
          </div>
        </div>
      </div>

      {/* Example 2: Icon Only (isotipo) */}
      <div className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300">
          Icon Only (isotipo)
        </h3>
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex flex-col items-center gap-2">
            <Logo variant="icon" size="sm" />
            <span className="text-xs text-slate-500">sm</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="icon" size="md" />
            <span className="text-xs text-slate-500">md</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="icon" size="lg" />
            <span className="text-xs text-slate-500">lg</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="icon" size="xl" />
            <span className="text-xs text-slate-500">xl</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Isotipo size={48} />
            <span className="text-xs text-slate-500">Isotipo 48px</span>
          </div>
        </div>
      </div>

      {/* Example 3: App Icon (squircle) */}
      <div className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300">
          App Icon (squircle)
        </h3>
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex flex-col items-center gap-2">
            <Logo variant="app-icon" size="sm" />
            <span className="text-xs text-slate-500">sm</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="app-icon" size="md" />
            <span className="text-xs text-slate-500">md</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="app-icon" size="lg" />
            <span className="text-xs text-slate-500">lg</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="app-icon" size="xl" />
            <span className="text-xs text-slate-500">xl</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <AppIcon size={64} />
            <span className="text-xs text-slate-500">AppIcon 64px</span>
          </div>
        </div>
      </div>

      {/* Example 4: Theme Variants */}
      <div className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300">
          Theme Variants
        </h3>
        <div className="flex items-center gap-4 flex-wrap bg-slate-200 dark:bg-slate-800 p-4 rounded-lg">
          <div className="flex flex-col items-center gap-2">
            <Logo variant="full" size="md" theme="default" />
            <span className="text-xs text-slate-500">default</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="full" size="md" theme="white" />
            <span className="text-xs text-slate-500">white</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <Logo variant="full" size="md" theme="mono" />
            <span className="text-xs text-slate-500">mono</span>
          </div>
        </div>
      </div>

      {/* Example 5: Clickable Logo */}
      <div className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300">
          Clickable Logo
        </h3>
        <Logo
          variant="full"
          size="lg"
          onClick={() => console.log('Logo clicked!')}
          className="cursor-pointer hover:opacity-80 transition-opacity"
          ariaLabel="ByeBut - Click to go home"
        />
      </div>
    </div>
  );
};

export default LogoExamples;
