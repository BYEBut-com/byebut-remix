import { CheckCircle, Mail, Building2, User, ArrowRight, Clock, GraduationCap } from 'lucide-react';

interface CorporateThankYouProps {
  formData?: {
    name: string;
    email: string;
    company?: string;
    role?: string;
  };
  onBackToHome?: () => void;
  onAddMoreInfo?: () => void;
  /** Si viene del flujo de escuelas, personaliza el copy */
  segment?: 'corporate' | 'school';
}

export default function CorporateThankYou({ 
  formData, 
  onBackToHome, 
  onAddMoreInfo,
  segment = 'corporate',
}: CorporateThankYouProps) {
  const isSchool = segment === 'school';

  const contactEmail = isSchool ? 'escuelas@byebut.com' : 'corporativo@byebut.com';
  const specialistLabel = isSchool
    ? 'Un especialista de nuestro equipo educativo'
    : 'Un especialista de ByeBut';
  const institutionLabel = isSchool ? 'Institución' : 'Empresa';
  const nextSteps = isSchool
    ? [
        'Revisamos el tamaño y contexto de tu institución',
        'Te contactamos para entender mejor la situación',
        'Coordinamos una demo de 20 min con el equipo educativo',
      ]
    : [
        'Revisamos tu caso',
        'Te contactamos para entender mejor la necesidad',
        'Coordinamos una demo de 15 minutos si tiene sentido',
      ];
  return (
    <div className="bg-[#0a0a0a] min-h-screen font-sans text-white flex items-center justify-center p-6">
      <div className="max-w-lg w-full space-y-8">
        {/* Success Icon */}
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
            <CheckCircle className="w-10 h-10 text-emerald-400" />
          </div>
        </div>

        {/* Title */}
        <div className="text-center space-y-4">
          <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            Solicitud recibida
          </h1>
          <p className="text-slate-400 text-lg">
            {specialistLabel} se va a contactar con vos en las próximas 24 horas hábiles.
          </p>
          {isSchool && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-bold">
              <GraduationCap className="w-3.5 h-3.5" />
              Equipo de Soluciones Educativas
            </div>
          )}
        </div>

        {/* Summary Card */}
        {formData && (
          <div className="bg-slate-800/30 border border-slate-700 rounded-2xl p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">
              Resumen de tu solicitud
            </h2>
            
            {formData.company && (
              <div className="flex items-center gap-3">
                <Building2 className="w-5 h-5 text-slate-500 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">{institutionLabel}</p>
                  <p className="text-white font-medium">{formData.company}</p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <User className="w-5 h-5 text-slate-500 shrink-0" />
              <div>
                <p className="text-xs text-slate-500">Nombre</p>
                <p className="text-white font-medium">{formData.name}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Mail className="w-5 h-5 text-slate-500 shrink-0" />
              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="text-white font-medium">{formData.email}</p>
              </div>
            </div>

            {formData.role && (
              <div className="flex items-center gap-3">
                <Building2 className="w-5 h-5 text-slate-500 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Cargo</p>
                  <p className="text-white font-medium">{formData.role}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Next Steps */}
        <div className="bg-slate-800/30 border border-slate-700 rounded-2xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Próximos pasos
          </h2>
          
          <ul className="space-y-3">
            {nextSteps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-orange-500/20 border border-orange-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-xs font-bold text-orange-400">{idx + 1}</span>
                </div>
                <p className="text-sm text-slate-300">{step}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* CTAs */}
        <div className="space-y-3">
          <button
            onClick={onBackToHome}
            className="w-full px-6 py-4 bg-transparent border-2 border-slate-700 hover:border-slate-600 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            Volver al inicio
            <ArrowRight className="w-5 h-5" />
          </button>
          
          {onAddMoreInfo && (
            <button
              onClick={onAddMoreInfo}
              className="w-full px-6 py-3 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              Agregar más información
            </button>
          )}
        </div>

        {/* Trust Text */}
        <p className="text-center text-xs text-slate-500">
          Si tenés urgencia, podés contactarnos directamente en{' '}
          <a href={`mailto:${contactEmail}`} className="text-orange-400 hover:text-orange-300 transition-colors">
            {contactEmail}
          </a>
        </p>
      </div>
    </div>
  );
}
