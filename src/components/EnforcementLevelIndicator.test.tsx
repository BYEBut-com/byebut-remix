/**
 * Test component for EnforcementLevelIndicator
 * This is a simple test to verify the component renders correctly
 */

import { useState } from 'react';
import EnforcementLevelIndicator, { type EnforcementLevel } from './EnforcementLevelIndicator';

export default function EnforcementLevelIndicatorTest() {
  const [level, setLevel] = useState<EnforcementLevel>('moderate_signal');

  return (
    <div className="p-8 bg-slate-900 min-h-screen">
      <h1 className="text-2xl font-bold text-white mb-6">Enforcement Level Indicator Test</h1>
      
      <div className="space-y-4">
        <div>
          <p className="text-slate-400 text-sm mb-2">Current Level: {level}</p>
          <EnforcementLevelIndicator
            currentLevel={level}
            onLevelChange={setLevel}
            readOnly={false}
            size="md"
          />
        </div>

        <div className="pt-8 border-t border-slate-700">
          <p className="text-slate-400 text-sm mb-4">All Levels (Read-only):</p>
          <div className="grid grid-cols-2 gap-4">
            <EnforcementLevelIndicator
              currentLevel="monitoring"
              readOnly={true}
              size="sm"
            />
            <EnforcementLevelIndicator
              currentLevel="soft_signal"
              readOnly={true}
              size="sm"
            />
            <EnforcementLevelIndicator
              currentLevel="moderate_signal"
              readOnly={true}
              size="sm"
            />
            <EnforcementLevelIndicator
              currentLevel="full_enforcement"
              readOnly={true}
              size="sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}