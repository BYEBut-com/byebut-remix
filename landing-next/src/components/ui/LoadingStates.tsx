import { Loader2, Sparkles, Shield, CheckCircle, AlertCircle } from 'lucide-react';

interface LoadingStateProps {
  variant: 'auth' | 'onboarding' | 'device' | 'payment' | 'general';
  message?: string;
  progress?: number;
  size?: 'sm' | 'md' | 'lg';
}

export function LoadingState({ variant, message, progress, size = 'md' }: LoadingStateProps) {
  const sizeClasses = {
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
  };

  const iconSize = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
  };

  const variantConfig = {
    auth: {
      icon: Shield,
      color: 'text-[#10B981]',
      bg: 'bg-[#10B981]/10',
      border: 'border-[#10B981]/20',
    },
    onboarding: {
      icon: Sparkles,
      color: 'text-[#C9A227]',
      bg: 'bg-[#C9A227]/10',
      border: 'border-[#C9A227]/20',
    },
    device: {
      icon: CheckCircle,
      color: 'text-blue-500',
      bg: 'bg-blue-500/10',
      border: 'border-blue-500/20',
    },
    payment: {
      icon: Sparkles,
      color: 'text-purple-500',
      bg: 'bg-purple-500/10',
      border: 'border-purple-500/20',
    },
    general: {
      icon: Loader2,
      color: 'text-white',
      bg: 'bg-white/10',
      border: 'border-white/20',
    },
  };

  const config = variantConfig[variant];
  const Icon = config.icon;

  return (
    <div className="flex flex-col items-center justify-center gap-4 p-6">
      <div className={`relative ${sizeClasses[size]}`}>
        <div className={`absolute inset-0 rounded-full ${config.bg} animate-pulse`} />
        <Icon className={`absolute inset-0 m-auto ${iconSize[size]} ${config.color} animate-spin`} />
      </div>
      
      {message && (
        <p className={`text-sm ${config.color} font-medium text-center animate-pulse`}>
          {message}
        </p>
      )}
      
      {progress !== undefined && (
        <div className="w-full max-w-xs">
          <div className="flex justify-between text-xs text-white/60 mb-1">
            <span>Progreso</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
            <div 
              className={`h-full ${config.color.replace('text-', 'bg-')} transition-all duration-300`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

interface SuccessStateProps {
  message: string;
  subMessage?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function SuccessState({ message, subMessage, action }: SuccessStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="w-16 h-16 rounded-full bg-[#10B981]/20 flex items-center justify-center animate-scale-in">
        <CheckCircle className="w-8 h-8 text-[#10B981] animate-fade-in" />
      </div>
      
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-white">{message}</h3>
        {subMessage && (
          <p className="text-sm text-white/60">{subMessage}</p>
        )}
      </div>
      
      {action && (
        <button
          onClick={action.onClick}
          className="px-6 py-2 bg-[#10B981] hover:bg-[#238636] text-white rounded-lg font-medium transition-colors"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  subMessage?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  onRetry?: () => void;
}

export function ErrorState({ message, subMessage, action, onRetry }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="w-16 h-16 rounded-full bg-rose-500/20 flex items-center justify-center animate-scale-in">
        <AlertCircle className="w-8 h-8 text-rose-500 animate-fade-in" />
      </div>
      
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-white">{message}</h3>
        {subMessage && (
          <p className="text-sm text-white/60">{subMessage}</p>
        )}
      </div>
      
      <div className="flex gap-3">
        {onRetry && (
          <button
            onClick={onRetry}
            className="px-6 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg font-medium transition-colors"
          >
            Reintentar
          </button>
        )}
        {action && (
          <button
            onClick={action.onClick}
            className="px-6 py-2 bg-[#10B981] hover:bg-[#238636] text-white rounded-lg font-medium transition-colors"
          >
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}