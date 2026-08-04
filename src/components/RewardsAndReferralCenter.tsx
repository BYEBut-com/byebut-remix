import { useState } from 'react';
import { Gift, Share2, Copy, Check, Award, Users, TreePine, Zap, ArrowUpRight, Sparkles, ShoppingBag, ExternalLink, ShieldCheck } from 'lucide-react';
import confetti from 'canvas-confetti';

interface RewardsAndReferralCenterProps {
  companyName?: string;
  employeeName?: string;
}

export default function RewardsAndReferralCenter({
  companyName = '',
  employeeName = ''
}: RewardsAndReferralCenterProps) {
  const [bbytBalance, setBbytBalance] = useState<number>(3450);
  const [treesPlanted, setTreesPlanted] = useState<number>(18);
  const [referralCount, setReferralCount] = useState<number>(7);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [redeemedNotice, setRedeemedNotice] = useState<string | null>(null);

  // TODO: Replace with dynamic referral code from backend API
  const referralCode = 'BYEBUT-DEMO-2026-ESG';
  const referralLink = `https://byebut.app/join?ref=${referralCode}`;

  const availableRewards = [
    {
      id: 'tree-bundle',
      title: 'Bosque Nativo LATAM (5 Árboles Plantados)',
      costBbyt: 500,
      category: 'Restauración Ecológica',
      partner: 'One Tree Planted & Reforestemos',
      icon: TreePine,
      color: 'emerald'
    },
    {
      id: 'solar-powerbank',
      title: 'Cargador Solar Portátil Plegable (Off-Grid)',
      costBbyt: 1200,
      category: 'Hardware Sostenible',
      partner: 'Anker EcoSeries',
      icon: Zap,
      color: 'amber'
    },
    {
      id: 'amazon-giftcard',
      title: 'Tarjeta de Regalo Verde $50 USD',
      costBbyt: 1000,
      category: 'Incentivo Directo',
      partner: 'Amazon Eco-Choice',
      icon: Gift,
      color: 'sky'
    },
    {
      id: 'co2-certificate',
      title: 'Certificado de Compensación 1 Tonelada CO₂',
      costBbyt: 800,
      category: 'Verra Carbon Credit',
      partner: 'Gold Standard Registry',
      icon: ShieldCheck,
      color: 'purple'
    }
  ];

  const handleCopyReferral = () => {
    navigator.clipboard.writeText(referralLink);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 3000);
  };

  const handleRedeemReward = (reward: typeof availableRewards[0]) => {
    if (bbytBalance < reward.costBbyt) {
      setRedeemedNotice(`Balance insuficiente. Requiere ${reward.costBbyt} $BBYT (Tiene ${bbytBalance}).`);
      return;
    }

    setBbytBalance(prev => prev - reward.costBbyt);
    if (reward.id === 'tree-bundle') {
      setTreesPlanted(prev => prev + 5);
    }

    setRedeemedNotice(`¡Recompensa Canjeada Exitosamente! ${reward.title}. Código enviado a su correo institucional.`);
    confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
    setTimeout(() => setRedeemedNotice(null), 5000);
  };

  return (
    <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="rewards-referral-center">
      {/* Demo Banner */}
      <div className="bg-amber-100 border border-amber-300 rounded-xl p-4 flex items-center gap-3">
        <Sparkles className="w-5 h-5 text-amber-600" />
        <div className="flex-1">
          <p className="text-sm font-bold text-amber-800">Demo de Recompensas - Datos de Ejemplo</p>
          <p className="text-xs text-amber-700">Este componente usa datos de ejemplo hardcoded. Balance de $BBYT y recompensas no son reales.</p>
        </div>
      </div>

      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-50 border border-amber-100 rounded-2xl text-amber-600">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-slate-900">
                Centro de Recompensas & Red de Referidos ESG
              </h3>
              <span className="text-[10px] font-mono font-bold bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full uppercase">
                Ambassador Tier: Gold
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Canjee tokens $BBYT ganados por desconexión consciente y expanda la red de sostenibilidad invitando a otras empresas.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-2xl text-xs font-mono">
          <span className="text-slate-500 font-bold">Usuario:</span>
          <span className="text-slate-900 font-bold">{employeeName}</span>
        </div>
      </div>

      {redeemedNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-bold font-mono flex items-center justify-between animate-fadeIn">
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            {redeemedNotice}
          </span>
        </div>
      )}

      {/* Top Cards: Balance & Referral Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs">
        <div className="p-5 bg-gradient-to-br from-emerald-900 to-slate-950 text-white rounded-2xl border border-emerald-800 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-[10px] text-emerald-300 font-bold uppercase">
            <span>Balance $BBYT Disponible:</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-400">{bbytBalance.toLocaleString()}</span>
            <span className="text-xs text-emerald-200 font-bold">$BBYT</span>
          </div>
          <span className="text-[10px] text-slate-300 font-sans block">Equivalente a ${(bbytBalance * 0.42).toFixed(2)} USD</span>
        </div>

        <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
          <div className="flex justify-between items-center text-[10px] text-slate-500 font-bold uppercase">
            <span>Árboles Plantados:</span>
            <TreePine className="w-4 h-4 text-emerald-600" />
          </div>
          <span className="text-2xl font-black text-slate-900">{treesPlanted} Árboles</span>
          <span className="text-[10px] text-emerald-600 font-bold font-sans block">Compensación Directa de Huella</span>
        </div>

        <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
          <div className="flex justify-between items-center text-[10px] text-slate-500 font-bold uppercase">
            <span>Red de Referidos Corporativos:</span>
            <Users className="w-4 h-4 text-sky-600" />
          </div>
          <span className="text-2xl font-black text-slate-900">{referralCount} Empresas Organizadas</span>
          <span className="text-[10px] text-sky-600 font-bold font-sans block">+1,500 $BBYT Ganados por Invitación</span>
        </div>
      </div>

      {/* Referral Link & Code Generator */}
      <div className="p-5 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-4 font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div>
            <h4 className="text-xs font-bold font-mono text-emerald-400 uppercase flex items-center gap-2">
              <Share2 className="w-4 h-4" />
              Programa de Invitaciones Descentralizado (Viral Referral System)
            </h4>
            <p className="text-xs text-slate-300">
              Invite a líderes de HR y ESG de otras empresas. Cuando se registren, su empresa recibe 500 $BBYT y 1 Tonelada CO₂ de bono.
            </p>
          </div>

          <span className="text-[10px] font-mono bg-emerald-950 text-emerald-400 border border-emerald-800 px-3 py-1 rounded-full font-bold">
            Coeficiente Viral R₀: 1.48
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex-1 w-full bg-slate-950 border border-slate-800 p-3 rounded-xl font-mono text-xs text-slate-300 truncate">
            {referralLink}
          </div>

          <button
            type="button"
            onClick={handleCopyReferral}
            className="w-full sm:w-auto px-5 py-3 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black font-mono text-xs rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
          >
            {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedCode ? '¡Enlace Copiado!' : 'Copiar Enlace de Invitación'}
          </button>
        </div>
      </div>

      {/* Rewards Catalog Store */}
      <div className="space-y-4">
        <div className="flex justify-between items-center font-mono text-xs">
          <h4 className="font-bold text-slate-900 uppercase font-display flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-amber-600" />
            Catálogo de Recompensas de Impacto Ecológico Directo
          </h4>
          <span className="text-slate-500 text-[10px]">Actualizado Diariamente</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {availableRewards.map((reward) => {
            const Icon = reward.icon;
            const canAfford = bbytBalance >= reward.costBbyt;

            return (
              <div
                key={reward.id}
                className="p-5 bg-slate-50 rounded-2xl border border-slate-200/80 hover:border-slate-300 transition-all space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700">
                      {reward.category}
                    </span>
                    <span className="text-xs font-mono font-black text-amber-600 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      {reward.costBbyt} $BBYT
                    </span>
                  </div>

                  <div className="flex items-start gap-3 pt-1">
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 shrink-0">
                      <Icon className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div>
                      <h5 className="font-bold font-display text-sm text-slate-900">{reward.title}</h5>
                      <p className="text-xs text-slate-500 font-sans">Proveedor: {reward.partner}</p>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleRedeemReward(reward)}
                  disabled={!canAfford}
                  className={`w-full py-2.5 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    canAfford
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Gift className="w-3.5 h-3.5" />
                  {canAfford ? 'Canjear Recompensa' : 'Saldo Insuficiente'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
