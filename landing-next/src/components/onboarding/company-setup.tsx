'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { Building2, ArrowRight, CheckCircle } from 'lucide-react';
import { Button, Input, Label } from '@/components/ui';
import { useAuthStore } from '@/contexts/auth-store';
import { sanitizeInput } from '@/lib/security';

const companySetupSchema = z.object({
  companyName: z
    .string()
    .min(2, 'Nombre de empresa requerido')
    .max(100, 'Nombre demasiado largo')
    .transform((name) => sanitizeInput(name)),
  industry: z.string().optional(),
  companySize: z.enum(['1-10', '11-50', '51-200', '201-500', '500+']).optional(),
});

type CompanySetupFormData = z.infer<typeof companySetupSchema>;

interface CompanySetupProps {
  userType: 'enterprise' | 'government' | 'hospital';
  onComplete?: () => void;
}

export default function CompanySetup({ userType, onComplete }: CompanySetupProps) {
  const router = useRouter();
  const { user, updateUserProfile } = useAuthStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  const form = useForm<CompanySetupFormData>({
    resolver: zodResolver(companySetupSchema),
    defaultValues: {
      companyName: '',
      industry: '',
      companySize: '1-10',
    },
  });

  const onSubmit = async (data: CompanySetupFormData) => {
    setIsSubmitting(true);

    try {
      // Update user profile with company information
      await updateUserProfile({
        company_name: data.companyName,
        industry: data.industry,
        company_size: data.companySize,
        user_type: userType,
        onboarding_completed: true,
      });

      setIsCompleted(true);

      // Call completion callback
      onComplete?.();

      // Redirect to dashboard after short delay
      setTimeout(() => {
        router.push('/dashboard');
      }, 1500);
    } catch (error) {
      console.error('Error updating company setup:', error);
      setIsSubmitting(false);
    }
  };

  const userTypeLabels = {
    enterprise: 'Empresa',
    government: 'Gobierno',
    hospital: 'Hospital',
  };

  if (isCompleted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-4">
        <div className="w-full max-w-md">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-8 text-center">
            <div className="flex justify-center mb-6">
              <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/20 rounded-full flex items-center justify-center">
                <CheckCircle className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
              ¡Configuración completada!
            </h2>
            <p className="text-slate-600 dark:text-slate-400 mb-6">
              Tu cuenta de {userTypeLabels[userType]} está lista.
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-500">
              Redirigiendo al dashboard...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-4">
      <div className="w-full max-w-md">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/20 rounded-full flex items-center justify-center">
                <Building2 className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
              Configura tu {userTypeLabels[userType]}
            </h1>
            <p className="text-slate-600 dark:text-slate-400">
              Unos detalles más para personalizar tu experiencia
            </p>
          </div>

          {/* Form */}
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="companyName">
                Nombre de la{' '}
                {userType === 'enterprise'
                  ? 'empresa'
                  : userType === 'government'
                    ? 'institución'
                    : 'organización'}
              </Label>
              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                <Input
                  id="companyName"
                  type="text"
                  placeholder={
                    userType === 'enterprise'
                      ? 'Empresa S.A.'
                      : userType === 'government'
                        ? 'Ministerio de...'
                        : 'Hospital...'
                  }
                  className="pl-10"
                  {...form.register('companyName')}
                />
              </div>
              {form.formState.errors.companyName && (
                <p className="text-sm text-red-500">{form.formState.errors.companyName.message}</p>
              )}
            </div>

            {userType === 'enterprise' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="industry">Industria (opcional)</Label>
                  <Input
                    id="industry"
                    type="text"
                    placeholder="Tecnología, Salud, Educación, etc."
                    {...form.register('industry')}
                  />
                  {form.formState.errors.industry && (
                    <p className="text-sm text-red-500">{form.formState.errors.industry.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="companySize">Tamaño de la empresa (opcional)</Label>
                  <select
                    id="companySize"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white"
                    {...form.register('companySize')}
                  >
                    <option value="1-10">1-10 empleados</option>
                    <option value="11-50">11-50 empleados</option>
                    <option value="51-200">51-200 empleados</option>
                    <option value="201-500">201-500 empleados</option>
                    <option value="500+">500+ empleados</option>
                  </select>
                </div>
              </>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Procesando...' : 'Completar configuración'}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </form>

          {/* Skip option */}
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => {
                // Skip onboarding and go to dashboard
                router.push('/dashboard');
              }}
              className="text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Omitir por ahora
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
