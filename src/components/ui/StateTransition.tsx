import { motion, AnimatePresence } from 'motion/react';

interface StateTransitionProps {
  state: 'loading' | 'loaded' | 'error';
  children: React.ReactNode;
}

export function StateTransition({ state, children }: StateTransitionProps) {
  return (
    <AnimatePresence mode="wait">
      {state === 'loading' && (
        <motion.div
          key="loading"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {children}
        </motion.div>
      )}
      {state === 'loaded' && (
        <motion.div
          key="loaded"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        >
          {children}
        </motion.div>
      )}
      {state === 'error' && (
        <motion.div
          key="error"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.2 }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface LockStateTransitionProps {
  isLocked: boolean;
  children: (isLocked: boolean) => React.ReactNode;
}

export function LockStateTransition({ isLocked, children }: LockStateTransitionProps) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={isLocked ? 'locked' : 'unlocked'}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.05 }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
      >
        {children(isLocked)}
      </motion.div>
    </AnimatePresence>
  );
}

interface DecisionStateTransitionProps {
  state: 'pending' | 'approved' | 'rejected';
  children: (state: 'pending' | 'approved' | 'rejected') => React.ReactNode;
}

export function DecisionStateTransition({ state, children }: DecisionStateTransitionProps) {
  const stateColors = {
    pending: 'amber',
    approved: 'emerald',
    rejected: 'rose'
  };

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={state}
        initial={{ opacity: 0, x: state === 'approved' ? -20 : state === 'rejected' ? 20 : 0 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: state === 'approved' ? 20 : state === 'rejected' ? -20 : 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className={`border-l-4 ${
          state === 'pending' ? 'border-amber-500' :
          state === 'approved' ? 'border-emerald-500' :
          'border-rose-500'
        }`}
      >
        {children(state)}
      </motion.div>
    </AnimatePresence>
  );
}

// Component wrapper for fade-in animations
export function FadeIn({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

// Component wrapper for scale-in animations
export function ScaleIn({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

// Component wrapper for slide-in animations
export function SlideIn({ 
  children, 
  direction = 'left',
  delay = 0 
}: { 
  children: React.ReactNode; 
  direction?: 'left' | 'right' | 'up' | 'down';
  delay?: number;
}) {
  const directionMap = {
    left: { x: -30, y: 0 },
    right: { x: 30, y: 0 },
    up: { x: 0, y: 30 },
    down: { x: 0, y: -30 }
  };

  return (
    <motion.div
      initial={{ opacity: 0, ...directionMap[direction] }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.4, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}