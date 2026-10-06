'use client';

import { useState, useEffect } from 'react';
import { X, Sparkles, Zap, Shield, Users, Clock, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui';

interface UpsellModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: {
    id: string;
    name: string;
    message: string;
    ctaText: string;
    offerType: 'discount' | 'trial_extension' | 'feature_unlock' | 'bundle';
    offerValue: number;
    dismissible: boolean;
    targetPlan: string;
  };
  onAction?: () => void;
  onDismiss?: () => void;
}

export default function UpsellModal({
  isOpen,
  onClose,
  campaign,
  onAction,
  onDismiss,
}: UpsellModalProps) {
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsAnimating(true);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const getOfferIcon = () => {
    switch (campaign.offerType) {
      case 'discount':
        return <Sparkles className="w-6 h-6" />;
      case 'trial_extension':
        return <Clock className="w-6 h-6" />;
      case 'feature_unlock':
        return <Zap className="w-6 h-6" />;
      case 'bundle':
        return <Users className="w-6 h-6" />;
      default:
        return <Sparkles className="w-6 h-6" />;
    }
  };

  const getOfferBadge = () => {
    switch (campaign.offerType) {
      case 'discount':
        return `${campaign.offerValue}% OFF`;
      case 'trial_extension':
        return `${campaign.offerValue} DÍAS GRATIS`;
      case 'feature_unlock':
        return 'PREMIUM';
      case 'bundle':
        return 'BUNDLE';
      default:
        return 'OFERTA';
    }
  };

  const getPlanColor = () => {
    switch (campaign.targetPlan) {
      case 'family':
        return 'from-emerald-500 to-teal-400';
      case 'enterprise':
        return 'from-blue-500 to-cyan-500';
      case 'government':
        return 'from-purple-500 to-indigo-500';
      case 'hospital':
        return 'from-amber-500 to-orange-500';
      default:
        return 'from-slate-500 to-slate-400';
    }
  };

  const handleAction = () => {
    onAction?.();
    onClose();
  };

  const handleDismiss = () => {
    onDismiss?.();
    if (campaign.dismissible) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div
        className={`w-full max-w-lg bg-white dark:bg-slate-800 rounded-2xl shadow-2xl transform transition-all duration-300 ${
          isAnimating ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        }`}
      >
        {/* Header */}
        <div className={`relative p-6 bg-gradient-to-r ${getPlanColor()} rounded-t-2xl`}>
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
          >
            <X className="w-5 h-5 text-white" />
          </button>

          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-white/20 rounded-lg">{getOfferIcon()}</div>
            <div>
              <div className="inline-block px-3 py-1 bg-white/20 rounded-full text-xs font-bold text-white mb-1">
                {getOfferBadge()}
              </div>
              <h3 className="text-xl font-bold text-white">{campaign.name}</h3>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          <p className="text-slate-700 dark:text-slate-300 mb-6 text-lg">{campaign.message}</p>

          {/* Features */}
          <div className="space-y-3 mb-6">
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-500 mt-0.5 flex-shrink-0" />
              <span className="text-slate-600 dark:text-slate-400">
                Funciones avanzadas de monitoreo
              </span>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-500 mt-0.5 flex-shrink-0" />
              <span className="text-slate-600 dark:text-slate-400">Control parental ilimitado</span>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-500 mt-0.5 flex-shrink-0" />
              <span className="text-slate-600 dark:text-slate-400">Soporte prioritario 24/7</span>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-500 mt-0.5 flex-shrink-0" />
              <span className="text-slate-600 dark:text-slate-400">
                Reportes detallados y analytics
              </span>
            </div>
          </div>

          {/* Price */}
          <div className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-4 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Plan {campaign.targetPlan.charAt(0).toUpperCase() + campaign.targetPlan.slice(1)}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                  {campaign.offerType === 'discount' ? (
                    <>
                      <span className="line-through text-slate-400 text-lg mr-2">$10</span>
                      <span>${(10 * (1 - campaign.offerValue / 100)).toFixed(2)}</span>
                      <span className="text-sm font-normal text-slate-500">/mes</span>
                    </>
                  ) : (
                    <>
                      <span>$10</span>
                      <span className="text-sm font-normal text-slate-500">/mes</span>
                    </>
                  )}
                </p>
              </div>
              {campaign.offerType === 'trial_extension' && (
                <div className="text-right">
                  <p className="text-sm text-slate-500 dark:text-slate-400">Prueba gratis</p>
                  <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    {campaign.offerValue} días
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-3">
            <Button
              onClick={handleAction}
              className={`w-full bg-gradient-to-r ${getPlanColor()} hover:opacity-90 text-white font-bold py-3`}
            >
              {campaign.ctaText}
            </Button>

            {campaign.dismissible && (
              <Button
                onClick={handleDismiss}
                variant="ghost"
                className="w-full text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                Quizás más tarde
              </Button>
            )}
          </div>

          {/* Trust indicators */}
          <div className="flex items-center justify-center gap-6 mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Shield className="w-4 h-4" />
              <span>Cancela cuando quieras</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Zap className="w-4 h-4" />
              <span>Activación instantánea</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
