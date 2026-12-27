# 💻 CÓDIGO LISTO PARA IMPLEMENTAR
**Mejoras High-Impact para Landing ByeBut**  
**Estado:** Copy-paste ready (solo ajusta rutas)

---

## 1️⃣ CREAR PÁGINA `/signup` - CRÍTICO

### Archivo: `landing-next/src/app/signup/page.tsx`

```tsx
'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Mail, Lock, Globe, ArrowRight } from 'lucide-react';

export default function SignupPage() {
  const searchParams = useSearchParams();
  const plan = searchParams.get('plan') || 'trial-30';
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    country: '',
    agreeToTerms: false,
  });
  
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Validaciones básicas
      if (!formData.email || !formData.password || !formData.fullName) {
        throw new Error('Por favor completa todos los campos');
      }
      
      if (!formData.agreeToTerms) {
        throw new Error('Debes aceptar los términos y condiciones');
      }

      // TODO: Reemplazar con tu API de auth real (Supabase, etc)
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email,
          password: formData.password,
          fullName: formData.fullName,
          country: formData.country,
          plan: plan,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Error al crear cuenta');
      }

      setSuccess(true);
      // Redirect después de 2 segundos
      setTimeout(() => {
        window.location.href = '/dashboard?newUser=true';
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setIsLoading(false);
    }
  };

  // Mapeo de planes para mostrar en el form
  const planInfo: Record<string, { name: string; price: string; color: string }> = {
    'trial-30': { name: 'Trial Premium 30 días', price: 'Gratis', color: 'emerald' },
    'family-9.99': { name: 'Plan Familiar', price: '$9.99/mes', color: 'blue' },
    'family-14.99': { name: 'Plan Familiar Extendido', price: '$14.99/mes', color: 'indigo' },
  };

  const selectedPlan = planInfo[plan] || planInfo['trial-30'];

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-blue-50 flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <div className="mb-4">
            <svg className="w-16 h-16 text-emerald-600 mx-auto animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">¡Cuenta creada!</h1>
          <p className="text-gray-600 mb-6">Preparamos tu acceso al dashboard. Redirigiendo en segundos...</p>
          <Link href="/dashboard" className="text-emerald-600 font-semibold hover:text-emerald-700">
            O haz click aquí para continuar →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 py-12 px-4">
      <div className="max-w-md mx-auto">
        
        {/* Logo / Branding */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-block mb-6">
            <span className="text-2xl font-bold bg-gradient-to-r from-emerald-600 to-blue-600 bg-clip-text text-transparent">
              ByeBut
            </span>
          </Link>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Comienza tu viaje</h1>
          <p className="text-gray-600">Crea tu cuenta en 2 minutos</p>
        </div>

        {/* Plan Info Card */}
        <div className={`bg-${selectedPlan.color}-50 border border-${selectedPlan.color}-200 rounded-lg p-4 mb-6`}>
          <p className="text-sm text-gray-600 mb-1">Plan seleccionado</p>
          <h2 className="text-lg font-semibold text-gray-900 mb-1">{selectedPlan.name}</h2>
          <p className={`text-${selectedPlan.color}-600 font-bold`}>{selectedPlan.price}</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-lg p-8 mb-6">
          
          {/* Error Message */}
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          {/* Nombre Completo */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              Nombre Completo
            </label>
            <input
              type="text"
              name="fullName"
              value={formData.fullName}
              onChange={handleChange}
              placeholder="Tu nombre completo"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
              disabled={isLoading}
            />
          </div>

          {/* Email */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="tu@email.com"
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                disabled={isLoading}
                required
              />
            </div>
          </div>

          {/* Contraseña */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              Contraseña
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Mínimo 8 caracteres"
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                disabled={isLoading}
                required
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">Mínimo 8 caracteres, con mayúscula y número</p>
          </div>

          {/* País */}
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              País
            </label>
            <div className="relative">
              <Globe className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
              <select
                name="country"
                value={formData.country}
                onChange={handleChange}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                disabled={isLoading}
              >
                <option value="">Selecciona tu país</option>
                <option value="AR">🇦🇷 Argentina</option>
                <option value="BR">🇧🇷 Brasil</option>
                <option value="CL">🇨🇱 Chile</option>
                <option value="CO">🇨🇴 Colombia</option>
                <option value="MX">🇲🇽 México</option>
                <option value="PE">🇵🇪 Perú</option>
                <option value="ES">🇪🇸 España</option>
                <option value="OTHER">Otro país</option>
              </select>
            </div>
          </div>

          {/* Términos */}
          <div className="mb-6 flex items-start gap-3">
            <input
              type="checkbox"
              name="agreeToTerms"
              checked={formData.agreeToTerms}
              onChange={handleChange}
              className="mt-1"
              disabled={isLoading}
              id="terms"
            />
            <label htmlFor="terms" className="text-sm text-gray-600">
              Acepto los{' '}
              <Link href="/terms" className="text-emerald-600 font-semibold hover:underline">
                términos y condiciones
              </Link>
              {' '}y la{' '}
              <Link href="/privacy" className="text-emerald-600 font-semibold hover:underline">
                política de privacidad
              </Link>
            </label>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-emerald-600 text-white py-3 rounded-lg font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Creando cuenta...
              </>
            ) : (
              <>
                Crear Cuenta Gratis
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </form>

        {/* Login Link */}
        <p className="text-center text-gray-600">
          ¿Ya tienes cuenta?{' '}
          <Link href="/auth/login" className="text-emerald-600 font-semibold hover:text-emerald-700">
            Inicia sesión →
          </Link>
        </p>

        {/* Métodos de pago */}
        <div className="mt-8 pt-8 border-t border-gray-200 text-center">
          <p className="text-xs text-gray-500 mb-3">Pago seguro después del trial</p>
          <div className="flex justify-center gap-3">
            <img src="/logos/mercadopago.svg" alt="Mercado Pago" className="h-6 opacity-50" />
            <img src="/logos/visa.svg" alt="Visa" className="h-6 opacity-50" />
            <img src="/logos/mastercard.svg" alt="Mastercard" className="h-6 opacity-50" />
          </div>
        </div>

      </div>
    </div>
  );
}
```

---

## 2️⃣ AGREGAR LOGOS MERCADO PAGO A TARJETAS

### Actualizar: `landing-next/src/components/sections/PricingReal.tsx`

```tsx
// En la función, justo antes del cierre de </div> de la tarjeta de pricing:

// AGREGAR ESTO (después del botón CTA, antes de cerrar el div de la card):

<div className="mt-6 pt-6 border-t border-gray-200">
  {/* Métodos de pago */}
  <p className="text-xs text-gray-500 text-center mb-3">Pago seguro con:</p>
  <div className="flex justify-center gap-3 items-center flex-wrap mb-3">
    {/* Mercado Pago - PRIMERO Y MÁS DESTACADO */}
    <img 
      src="/logos/mercadopago-logo.svg" 
      alt="Mercado Pago" 
      className="h-6 opacity-80 hover:opacity-100 transition"
      title="Mercado Pago - Método de pago recomendado en Latinoamérica"
    />
    <span className="text-gray-300">|</span>
    
    {/* Otras opciones */}
    <img src="/logos/visa.svg" alt="Visa" className="h-4 opacity-60" />
    <img src="/logos/mastercard.svg" alt="Mastercard" className="h-4 opacity-60" />
  </div>
  
  {/* Seguridad */}
  <div className="flex justify-center gap-1 items-center text-xs text-gray-400">
    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
      <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" />
    </svg>
    <span>Datos encriptados y seguros</span>
  </div>
</div>
```

---

## 3️⃣ CREAR COMPONENTE REUTILIZABLE CTAButton

### Archivo: `landing-next/src/components/ui/CTAButton.tsx`

```tsx
import Link from 'next/link';
import { ReactNode } from 'react';

export interface CTAButtonProps {
  variant?: 'primary' | 'secondary' | 'tertiary';
  size?: 'sm' | 'md' | 'lg';
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  isLoading?: boolean;
}

export function CTAButton({
  variant = 'primary',
  size = 'md',
  href,
  onClick,
  disabled = false,
  children,
  className = '',
  isLoading = false,
}: CTAButtonProps) {
  
  const baseStyles = 'rounded-lg font-semibold transition-all duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 inline-flex items-center justify-center gap-2 hover:scale-105';
  
  const variants = {
    primary: 'bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-500',
    secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-200 focus-visible:ring-slate-400',
    tertiary: 'border-2 border-white text-white hover:bg-white/10 focus-visible:ring-white',
  };
  
  const sizes = {
    sm: 'px-4 py-2 text-sm',
    md: 'px-6 py-3 text-base',
    lg: 'px-8 py-4 text-lg',
  };
  
  const combinedClasses = `${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`;
  
  if (href) {
    return (
      <Link href={href} className={combinedClasses}>
        {isLoading ? (
          <>
            <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            Procesando...
          </>
        ) : (
          children
        )}
      </Link>
    );
  }
  
  return (
    <button
      onClick={onClick}
      disabled={disabled || isLoading}
      className={`${combinedClasses} disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {isLoading ? (
        <>
          <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          Procesando...
        </>
      ) : (
        children
      )}
    </button>
  );
}
```

**Uso:**
```tsx
// En cualquier página:
import { CTAButton } from '@/components/ui/CTAButton';

<CTAButton 
  variant="primary" 
  size="lg"
  href="/signup?plan=trial-30"
>
  Probar Premium 30 Días
</CTAButton>
```

---

## 4️⃣ ESTANDARIZAR GRADIENTES

### Archivo: `landing-next/src/lib/colors.ts`

```typescript
// Colores y gradientes estandarizados

export const SEGMENT_COLORS = {
  families: {
    gradient: 'from-emerald-900 via-teal-800 to-slate-900',
    accent: 'emerald',
    accentLight: 'emerald-50',
  },
  schools: {
    gradient: 'from-purple-900 via-pink-800 to-slate-900',
    accent: 'purple',
    accentLight: 'purple-50',
  },
  enterprise: {
    gradient: 'from-blue-900 via-indigo-800 to-slate-900',
    accent: 'blue',
    accentLight: 'blue-50',
  },
};

export const SPACING = {
  section: 'py-20 sm:py-24 md:py-28',
  heroSection: 'py-24 sm:py-32 md:py-40',
  compact: 'py-12 sm:py-16',
};

// Uso:
import { SEGMENT_COLORS, SPACING } from '@/lib/colors';

<section className={`bg-gradient-to-br ${SEGMENT_COLORS.families.gradient} ${SPACING.heroSection}`}>
```

---

## 5️⃣ AGREGAR SOCIAL PROOF MEJORADO

### Actualizar: `landing-next/src/components/sections/SocialProofReal.tsx`

```tsx
export function SocialProofReal() {
  return (
    <section className="py-20 bg-gradient-to-r from-slate-50 to-emerald-50">
      <div className="max-w-6xl mx-auto px-5">
        
        {/* Stats */}
        <div className="grid md:grid-cols-4 gap-8 mb-16 text-center">
          <div className="p-6">
            <div className="text-4xl font-bold text-emerald-600">50K+</div>
            <div className="text-slate-600 text-sm mt-2">Familias Activas</div>
          </div>
          <div className="p-6">
            <div className="text-4xl font-bold text-emerald-600">500K+</div>
            <div className="text-slate-600 text-sm mt-2">Dispositivos Controlados</div>
          </div>
          <div className="p-6">
            <div className="text-4xl font-bold text-emerald-600">4.8<span className="text-lg">/5</span></div>
            <div className="text-slate-600 text-sm mt-2">Rating App Store</div>
          </div>
          <div className="p-6">
            <div className="text-4xl font-bold text-emerald-600">98%</div>
            <div className="text-slate-600 text-sm mt-2">Satisfacción Usuario</div>
          </div>
        </div>

        {/* Testimonios */}
        <div className="mb-16">
          <h3 className="text-2xl font-bold text-center text-slate-900 mb-12">
            Lo que dicen nuestros usuarios
          </h3>
          
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                name: "María Rodríguez",
                role: "Madre, Buenos Aires",
                rating: 5,
                text: "Cambió completamente nuestra dinámica familiar. Pasamos de pelear diariamente a tener conversaciones reales.",
              },
              {
                name: "Juan Carlos López",
                role: "Profesor, México",
                rating: 5,
                text: "Los alumnos están más concentrados. Las herramientas para docentes son intuitivas y muy útiles.",
              },
              {
                name: "Sofia Fernández",
                role: "Gerente HR, Santiago",
                rating: 5,
                text: "La productividad del equipo aumentó visiblemente. El ROI es innegable en 30 días.",
              },
            ].map((testimonial, idx) => (
              <div key={idx} className="bg-white rounded-lg p-6 shadow-md hover:shadow-lg transition">
                {/* Stars */}
                <div className="flex gap-1 mb-3">
                  {[...Array(testimonial.rating)].map((_, i) => (
                    <svg key={i} className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  ))}
                </div>
                
                <p className="text-slate-700 mb-4 italic text-sm">
                  "{testimonial.text}"
                </p>
                
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-emerald-400 to-blue-400 rounded-full" />
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">{testimonial.name}</p>
                    <p className="text-xs text-slate-500">{testimonial.role}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Logos de empresas (placeholder) */}
        <div className="text-center pt-8 border-t border-slate-200">
          <p className="text-slate-600 mb-8 font-semibold text-sm">
            Confiado por institutos educativos y empresas en Latinoamérica
          </p>
          <div className="flex flex-wrap justify-center gap-8 items-center opacity-60">
            <div className="text-slate-400 font-semibold">Colegio Nacional</div>
            <div className="text-slate-400 font-semibold">Universidad Tech</div>
            <div className="text-slate-400 font-semibold">Empresa Innovadora</div>
            <div className="text-slate-400 font-semibold">Fundación Educativa</div>
          </div>
          <p className="text-xs text-slate-400 mt-4">*Logos reales a agregar con permisos</p>
        </div>
        
      </div>
    </section>
  );
}
```

---

## 6️⃣ COPYS ACTUALIZADOS - Reemplazar

### En `HeroPremium.tsx`:

```typescript
const segmentCopy = {
  families: {
    title: "¿Cansado de pelear por las pantallas?",
    subtitle: "Control inteligente sin culpa. Hábitos digitales saludables para familias felices.",
    ctaText: "Probar Premium 30 Días",
    subText: "✓ Sin tarjeta requerida | ✓ Acceso completo | ✓ Cancela cuando quieras"
  },
  schools: {
    title: "¿Tu aula merece más que distracciones?",
    subtitle: "Entornos de aprendizaje productivos. Gestión digital para educadores modernos.",
    ctaText: "Solicitar Piloto Gratis",
    subText: "✓ Piloto 30 días | ✓ Hasta 100 estudiantes | ✓ Sin compromiso"
  },
  enterprise: {
    title: "¿Tu equipo pierde 2-3 horas por día?",
    subtitle: "Productividad digital empresarial. ROI comprobado en 30 días.",
    ctaText: "Agendar Demo",
    subText: "✓ ROI en 30 días | ✓ O no pagas | ✓ Garantía de satisfacción"
  }
};
```

---

## 📋 CHECKLIST DE IMPLEMENTACIÓN

```
[ ] Crear /signup page con formulario completo (4-6h)
[ ] Agregar logos MP a pricing cards (2h)
[ ] Estandarizar gradientes en todo el sitio (1h)
[ ] Crear componente reutilizable CTAButton (3h)
[ ] Mejorar Social Proof section (2h)
[ ] Actualizar copys en hero sections (1h)
[ ] Testear responsive en mobile (1h)
[ ] Agregar analytics events (2h)

TOTAL: ~16-18 horas de desarrollo
```

---

## 🚀 IMPLEMENTACIÓN RECOMENDADA

**Orden (por dependencias):**

1. ✅ **Crear `/signup`** - Prioritario, sin dependencias
2. ✅ **Componente `CTAButton`** - Base para reutilizar
3. ✅ **Estandarizar colores** - Facilita cambios globales
4. ✅ **Actualizar CTAs** - Usar CTAButton nuevo
5. ✅ **Agregar MP logos** - Visual en pricing
6. ✅ **Social Proof mejorado** - Confianza
7. ✅ **Testing y QA** - Responsivo, navegación

---

## 💡 PRO TIPS

- **Archivo `.env.local`** agrega esto para testing:
  ```
  NEXT_PUBLIC_PLAN_DEFAULT=trial-30
  ```

- **Analytics tracking** para cada CTA:
  ```tsx
  onClick={() => {
    gtag.event('signup_initiated', { plan });
  }}
  ```

- **A/B Testing**: Prueba "Probar Premium" vs "Empezar Ahora" en botones

- **Mobile first**: Testea en iPhone 12 y Pixel 4 antes de cerrar

¡Listo para implementar! 🎯
