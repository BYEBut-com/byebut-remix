/**
 * ChildrenListSection - Lista de hijos para el dashboard
 * @ts-ignore - TypeScript errors temporarily disabled
 */

// @ts-ignore
import { AlertTriangle, RefreshCw } from 'lucide-react';
// @ts-ignore
import { FadeIn } from '../../ui/StateTransition';
// @ts-ignore
import { DeviceCardSkeleton } from '../../ui/skeleton';
// @ts-ignore
import { EmptyDevicesState } from '../../ui/EmptyState';
// @ts-ignore
import ChildCard from './ChildCard';

interface FamilyChild {
  id: string | number;
  name: string;
  age: number;
  screenTimeToday: number | null;
  screenTimeLimit: number | null;
  status: 'active' | 'paused';
  device: string;
  deviceId?: string;
  enforcementStatus?: 'pending' | 'active' | 'disabled' | 'error';
  lastSeenAt?: string | null;
  isTransitioning?: boolean;
}

interface ChildrenListSectionProps {
  children: FamilyChild[];
  loading: boolean;
  error: string | null;
  latestDecision: any;
  pausingDeviceId: string | number | null;
  hoveredCard: string | null;
  formatMinutes: (m: number) => string;
  formatTimeAgo: (s: number) => string;
  toggleChildStatus: (childId: string | number) => void;
  setHoveredCard: (cardId: string | null) => void;
  onAddChild: () => void;
  onRetry: () => void;
}

export default function ChildrenListSection({
  children,
  loading,
  error,
  latestDecision,
  pausingDeviceId,
  hoveredCard,
  formatMinutes,
  formatTimeAgo,
  toggleChildStatus,
  setHoveredCard,
  onAddChild,
  onRetry,
}: ChildrenListSectionProps) {
  return (
    <section>
      <h2 className="text-xl font-bold text-white mb-4">Tus hijos y dispositivos</h2>
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <DeviceCardSkeleton key={i} />
          ))}
        </div>
      ) : error ? (
        <div className="bg-danger-50/30 border border-danger-500/30 dark:bg-danger-950/30 dark:border-danger-500/30 rounded-2xl p-8 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-danger-500 dark:text-danger-400 mx-auto" />
          <div>
            <p className="text-white font-bold">No se pudieron cargar los dispositivos</p>
            <p className="text-sm text-danger-600 dark:text-danger-300/80 mt-1">{error}</p>
          </div>
          <button
            onClick={onRetry}
            className="px-4 py-2 bg-muted-800 hover:bg-muted-700 border border-muted-700 rounded-xl text-sm font-bold text-white transition-all inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Reintentar
          </button>
        </div>
      ) : children.length === 0 ? (
        <EmptyDevicesState onAddChild={onAddChild} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {children.map((child, index) => {
            // Check if latest decision is a LOCK_DEVICE for this device
            const isLockDecisionForDevice =
              latestDecision &&
              latestDecision.action_proposed.toLowerCase().includes('lock_device') &&
              latestDecision.action_proposed
                .toLowerCase()
                .includes(child.deviceId?.toLowerCase() || '');

            const swarmExplanation = isLockDecisionForDevice
              ? latestDecision.explanation?.summary
              : undefined;

            return (
              <FadeIn key={child.id} delay={index * 0.1}>
                {/* @ts-ignore - ChildDevice compatible with FamilyChild for this context */}
                <ChildCard
                  child={child}
                  formatMinutes={formatMinutes}
                  formatTimeAgo={formatTimeAgo}
                  isPausing={pausingDeviceId === child.id}
                  onToggleStatus={() => toggleChildStatus(child.id)}
                  isHovered={hoveredCard === String(child.id)}
                  onHover={() => setHoveredCard(String(child.id))}
                  onLeave={() => setHoveredCard(null)}
                  swarmDecisionExplanation={swarmExplanation}
                />
              </FadeIn>
            );
          })}
        </div>
      )}
    </section>
  );
}
