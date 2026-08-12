'use client';

import { useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { Users, Copy, Check, Gift, Share2, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui';
import Link from 'next/link';

export default function ReferralsPage() {
  const { isAuthenticated, user } = useAuthStore();
  const [copied, setCopied] = useState(false);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-600 mb-4">Debes iniciar sesión para acceder a referidos</p>
          <Link href="/auth" className="text-emerald-600 hover:underline">Ir a autenticación</Link>
        </div>
      </div>
    );
  }

  const referralCode = user?.id?.slice(0, 8) || 'ABC12345';
  const referralLink = `https://byebut.com?ref=${referralCode}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const stats = [
    { label: 'Referidos totales', value: '0', icon: Users },
    { label: 'Referidos activos', value: '0', icon: TrendingUp },
    { label: 'Créditos ganados', value: '$0', icon: Gift },
  ];

  const tiers = [
    { name: 'Bronce', referrals: 5, reward: '$5 de crédito' },
    { name: 'Plata', referrals: 10, reward: '$15 de crédito' },
    { name: 'Oro', referrals: 25, reward: '$50 de crédito' },
    { name: 'Platino', referrals: 50, reward: '$100 de crédito + 1 mes gratis' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Programa de Referidos</h1>
          <p className="text-slate-600">Invita a amigos y gana créditos para tu suscripción</p>
        </div>

        {/* Stats Cards */}
        <div className="gridmd:grid-cols-3 gap-4 mb-8">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center gap-3 mb-2">
                <stat.icon className="w-5 h-5 text-blue-600" />
                <p className="text-sm text-slate-600">{stat.label}</p>
              </div>
              <p className="text-2xl font-bold text-slate-900">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Referral Link */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <div className="flex items-center gap-3 mb-4">
            <Share2 className="w-5 h-5 text-slate-600" />
            <h2 className="text-xl font-semibold text-slate-900">Tu enlace de referido</h2>
          </div>
          
          <div className="flex gap-3">
            <input
              type="text"
              value={referralLink}
              readOnly
              className="flex-1 px-4 py-3 bg-slate-50 border border-slate-300 rounded-lg text-slate-700"
            />
            <Button onClick={handleCopyLink}>
              {copied ? (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-2" />
                  Copiar
                </>
              )}
            </Button>
          </div>
          
          <p className="text-sm text-slate-500 mt-3">
            Comparte este enlace con tus amigos. Cuando se registren, recibirás créditos.
          </p>
        </div>

        {/* How it Works */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <h2 className="text-xl font-semibold text-slate-900 mb-4">¿Cómo funciona?</h2>
          
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                1
              </div>
              <div>
                <p className="font-medium text-slate-900">Comparte tu enlace</p>
                <p className="text-sm text-slate-600">Envía tu enlace único a amigos y familia</p>
              </div>
            </div>
            
            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                2
              </div>
              <div>
                <p className="font-medium text-slate-900">Se registran</p>
                <p className="text-sm text-slate-600">Tus amigos se registran usando tu enlace</p>
              </div>
            </div>
            
            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                3
              </div>
              <div>
                <p className="font-medium text-slate-900">Ganas créditos</p>
                <p className="text-sm text-slate-600">Recibes $1 de crédito por cada referido activo</p>
              </div>
            </div>
          </div>
        </div>

        {/* Reward Tiers */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <div className="flex items-center gap-3 mb-4">
            <Gift className="w-5 h-5 text-slate-600" />
            <h2 className="text-xl font-semibold text-slate-900">Niveles de recompensa</h2>
          </div>
          
          <div className="space-y-3">
            {tiers.map((tier) => (
              <div
                key={tier.name}
                className="flex items-center justify-between p-4 border border-slate-200 rounded-lg"
              >
                <div>
                  <p className="font-semibold text-slate-900">{tier.name}</p>
                  <p className="text-sm text-slate-600">{tier.referrals} referidos</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-emerald-600">{tier.reward}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Referrals */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-xl font-semibold text-slate-900 mb-4">Referidos recientes</h2>
          <div className="text-center py-8">
            <Users className="w-12 h-12 text-slate-400 mx-auto mb-4" />
            <p className="text-slate-500">Aún no tienes referidos</p>
            <p className="text-sm text-slate-400 mt-2">Comparte tu enlace para empezar a ganar créditos</p>
          </div>
        </div>
      </div>
    </div>
  );
}
