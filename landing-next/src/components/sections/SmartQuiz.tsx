'use client';

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\SmartQuiz.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Check,
  Users,
  Building2,
  GraduationCap,
  Shield,
  Store,
  Briefcase,
  Leaf,
} from 'lucide-react';
import Link from 'next/link';
import { sanitizeInput } from '@/lib/security';
import { useLandingPredictor } from '@/hooks/useLandingPredictor';

// Constants
const QUIZ_MAX_TIME_SECONDS = 60;
const MAX_QUESTIONS = 5;

/**
 * SmartQuiz - Cuestionario breve que orienta al usuario a su mejor opción
 *
 * Objetivo: 3-5 preguntas que entienden tu situación y te guían a la solución perfecta
 * Lógica: Respuestas condicionales → Recomendación personalizada → Beneficios específicos para ti
 * Tiempo: <60 segundos para completar
 * Enfoque: 100% beneficios del usuario
 */

interface QuizOption {
  id: string;
  label: string;
  icon?: any;
  next?: string;
  color?: string;
  sanitizedLabel?: string;
}

interface QuizQuestion {
  id: string;
  question: string;
  options: QuizOption[];
}

const sanitizeQuizOptions = (questions: QuizQuestion[]): QuizQuestion[] => {
  return questions.map((question) => ({
    ...question,
    question: sanitizeInput(question.question),
    options: question.options.map((option) => ({
      ...option,
      label: sanitizeInput(option.label),
      sanitizedLabel: sanitizeInput(option.label),
    })),
  }));
};

const QUESTIONS: QuizQuestion[] = sanitizeQuizOptions([
  {
    id: 'user_type',
    question: '¿Qué describe mejor tu situación actual?',
    options: [
      {
        id: 'parent',
        label: 'Soy padre/madre preocupado por el tiempo de pantalla de mi familia',
        icon: Users,
        next: 'parent_concern',
        color: 'emerald',
      },
      {
        id: 'enterprise',
        label: 'Soy responsable de bienestar/ESG en una empresa',
        icon: Building2,
        next: 'enterprise_size',
        color: 'blue',
      },
      {
        id: 'education',
        label: 'Trabajo en educación (escuela, universidad, institución)',
        icon: GraduationCap,
        next: 'education_type',
        color: 'teal',
      },
      {
        id: 'other',
        label: 'Otra situación (casino, retail, healthcare, gobierno, office)',
        icon: Briefcase,
        next: 'other_industry',
        color: 'indigo',
      },
    ],
  },
  {
    id: 'parent_concern',
    question: '¿Cuál es tu mayor preocupación actual?',
    options: [
      {
        id: 'screen_time',
        label: 'Tiempo excesivo de pantallas (6+ horas diarios)',
        next: 'result',
      },
      { id: 'content', label: 'Contenido inapropiado o preocupante', next: 'result' },
      { id: 'conflicts', label: 'Conflictos familiares por límites de pantalla', next: 'result' },
      {
        id: 'wellbeing',
        label: 'Bienestar general y hábitos digitales saludables',
        next: 'result',
      },
    ],
  },
  {
    id: 'enterprise_size',
    question: '¿Cuál es el tamaño aproximado de tu organización?',
    options: [
      { id: 'small', label: '1-50 empleados', next: 'enterprise_concern' },
      { id: 'medium', label: '51-500 empleados', next: 'enterprise_concern' },
      { id: 'large', label: '501-5000 empleados', next: 'enterprise_concern' },
      { id: 'enterprise', label: '5000+ empleados', next: 'enterprise_concern' },
    ],
  },
  {
    id: 'enterprise_concern',
    question: '¿Cuál es tu prioridad principal?',
    options: [
      { id: 'burnout', label: 'Reducir burnout digital del equipo', next: 'result' },
      { id: 'esg', label: 'Reportes ESG y sostenibilidad', next: 'result' },
      { id: 'productivity', label: 'Mejorar productividad y eficiencia', next: 'result' },
      { id: 'compliance', label: 'Compliance regulatorio y auditorías', next: 'result' },
    ],
  },
  {
    id: 'education_type',
    question: '¿Qué tipo de institución educativa eres?',
    options: [
      { id: 'school', label: 'Escuela primaria/secundaria', next: 'education_concern' },
      { id: 'university', label: 'Universidad o institución superior', next: 'education_concern' },
      { id: 'training', label: 'Centro de formación o capacitación', next: 'education_concern' },
      { id: 'other', label: 'Otro tipo de institución educativa', next: 'education_concern' },
    ],
  },
  {
    id: 'education_concern',
    question: '¿Cuál es tu mayor desafío digital?',
    options: [
      { id: 'focus', label: 'Estudiantes distraídos en clase por dispositivos', next: 'result' },
      { id: 'parents', label: 'Padres quejosos por falta de control', next: 'result' },
      { id: 'wellbeing', label: 'Bienestar digital de estudiantes y docentes', next: 'result' },
      { id: 'reporting', label: 'Necesidad de reportes y métricas', next: 'result' },
    ],
  },
  {
    id: 'other_industry',
    question: '¿En qué industria trabajas?',
    options: [
      { id: 'healthcare', label: 'Healthcare / Hospital / Clínica', icon: Shield, next: 'result' },
      { id: 'retail', label: 'Retail / Comercio / Tiendas', icon: Store, next: 'result' },
      { id: 'government', label: 'Gobierno / Sector público', icon: Building2, next: 'result' },
      {
        id: 'office',
        label: 'Oficina / Productividad corporativa',
        icon: Briefcase,
        next: 'result',
      },
    ],
  },
]);

const RECOMMENDATIONS = {
  parent: {
    title: 'ByeBut Familias',
    description: 'Control parental inteligente que recupera tiempo de calidad en familia',
    benefits: [
      'Reducción promedio de 2.5 horas diarias de pantalla',
      'Contenido filtering automático por edad',
      'Reportes semanales de hábitos digitales',
      'Gamificación positiva para niños',
    ],
    route: '/families',
    cta: 'Probar gratis 7 días',
    icon: Users,
    color: 'from-emerald-500 to-teal-600',
  },
  enterprise: {
    title: 'ByeBut Enterprise',
    description: 'Bienestar corporativo + ESG Reporting + Carbon Footprint',
    benefits: [
      'Reducción de burnout digital (medible)',
      'Reportes ESG automatizados para stakeholders',
      'Huella de carbono reducida y certificada',
      'Integración con Slack/Teams/Oktas',
    ],
    route: '/enterprise',
    cta: 'Schedule demo 30 min',
    icon: Building2,
    color: 'from-blue-500 to-cyan-600',
  },
  education: {
    title: 'ByeBut Educación',
    description: 'Aulas productivas con bienestar estudiantil y reportes automáticos',
    benefits: [
      'Mejora del 23% en foco de clase',
      'Reportes automáticos para padres',
      'Integración con Google Classroom/Teams',
      'Métricas de bienestar estudiantil',
    ],
    route: '/schools',
    cta: 'Iniciar piloto 60 días',
    icon: GraduationCap,
    color: 'from-blue-500 to-indigo-600',
  },
  healthcare: {
    title: 'ByeBut Healthcare',
    description: 'Burnout detection y bienestar médico con HIPAA compliance',
    benefits: [
      'Detección temprana de fatiga digital',
      'Mejora en calidad de atención al paciente',
      'HIPAA compliance garantizado',
      'Dashboard de bienestar del equipo',
    ],
    route: '/healthcare',
    cta: 'Solicitar demo healthcare',
    icon: Shield,
    color: 'from-teal-500 to-emerald-600',
  },
  retail: {
    title: 'ByeBut Retail',
    description: 'Eficiencia operativa y bienestar comercial',
    benefits: [
      'Reducción de turnover (costo ahorrado)',
      'Scheduling optimizado por demanda',
      'Aumento de productividad (medible)',
      'Bienestar del equipo mejorado',
    ],
    route: '/retail',
    cta: 'Solicitar demo retail',
    icon: Store,
    color: 'from-green-500 to-emerald-600',
  },
  government: {
    title: 'ByeBut Gobierno',
    description: 'Compliance digital y bienestar público a escala',
    benefits: [
      'Escalabilidad a 100k+ usuarios',
      'Compliance y audit trails',
      'Costo por usuario reducido',
      'Impacto medible en bienestar público',
    ],
    route: '/government',
    cta: 'Solicitar propuesta gobierno',
    icon: Building2,
    color: 'from-sky-500 to-blue-600',
  },
  office: {
    title: 'Productividad Office',
    description: 'Prevención de burnout y productividad para equipos office',
    benefits: [
      'Detección de sobrecarga digital',
      'Recomendaciones proactivas',
      'Productividad aumentada (medible)',
      'Retención de talento mejorada',
    ],
    route: '/office',
    cta: 'Solicitar demo office',
    icon: Briefcase,
    color: 'from-indigo-500 to-blue-600',
  },
};

export function SmartQuiz() {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showResult, setShowResult] = useState(false);
  const [recommendation, setRecommendation] = useState<any>(null);
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);

  // Landing predictor integration for dynamic recommendations
  const { personalize, isLoading: predictorLoading } = useLandingPredictor();

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const currentQuestion = QUESTIONS[currentQuestionIndex];

  const handleAnswer = useCallback(
    async (answerId: string) => {
      const newAnswers = { ...answers, [currentQuestion.id]: answerId };
      setAnswers(newAnswers);

      // Check if this is the last question or if we need to skip to result
      const nextQuestionId = currentQuestion.options.find((opt) => opt.id === answerId)?.next;

      if (nextQuestionId === 'result' || !nextQuestionId) {
        // Calculate recommendation
        const rec = calculateRecommendation(newAnswers);
        setRecommendation(rec);
        setShowResult(true);

        // Send quiz results to predictor for learning
        try {
          await personalize({
            segment: Object.keys(RECOMMENDATIONS).find((key) => newAnswers.user_type === key),
            current_section: 'quiz',
            scroll_depth: 100,
            time_on_page: 60,
          });
        } catch (err) {
          console.warn('[SmartQuiz] Predictor unavailable, using local recommendation:', err);
        }
      } else {
        // Find next question by ID
        const nextQuestionIndex = QUESTIONS.findIndex((q) => q.id === nextQuestionId);
        if (nextQuestionIndex !== -1) {
          setCurrentQuestionIndex(nextQuestionIndex);
        } else {
          // Fallback to result
          const rec = calculateRecommendation(newAnswers);
          setRecommendation(rec);
          setShowResult(true);
        }
      }
    },
    [answers, currentQuestion, personalize]
  );

  const calculateRecommendation = (userAnswers: Record<string, string>) => {
    const userType = userAnswers.user_type;

    // Logic for different paths
    if (userType === 'parent') {
      return RECOMMENDATIONS.parent;
    }

    if (userType === 'enterprise') {
      return RECOMMENDATIONS.enterprise;
    }

    if (userType === 'education') {
      return RECOMMENDATIONS.education;
    }

    if (userType === 'other') {
      const industry = userAnswers.other_industry;
      return RECOMMENDATIONS[industry as keyof typeof RECOMMENDATIONS] || RECOMMENDATIONS.office;
    }

    return RECOMMENDATIONS.parent; // Default
  };

  const resetQuiz = () => {
    setCurrentQuestionIndex(0);
    setAnswers({});
    setShowResult(false);
    setRecommendation(null);
  };

  const progress = ((currentQuestionIndex + 1) / QUESTIONS.length) * 100;

  if (!visible) return null;

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden bg-gradient-to-b from-[#0D1117] via-[#161B22] to-[#0D1117] py-20 sm:py-24"
    >
      {/* Glowing background */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute top-0 right-[10%] w-[500px] h-[500px] bg-[#10B981]/6 rounded-full blur-[150px]" />
        <div className="absolute bottom-0 left-[5%] w-[350px] h-[350px] bg-[#38BDF8]/5 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Live region for screen readers */}
        <div aria-live="polite" aria-atomic="true" className="sr-only" role="status">
          {showResult
            ? `Cuestionario completado. Recomendación: ${recommendation.title}. ${recommendation.description}`
            : `Pregunta ${currentQuestionIndex + 1} de ${QUESTIONS.length}: ${currentQuestion.question}`}
        </div>

        {!showResult ? (
          <div
            className={`transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
          >
            {/* Progress bar */}
            <div className="mb-8">
              <div className="flex justify-between items-center mb-2">
                <span className="text-white/60 text-sm">
                  Pregunta {currentQuestionIndex + 1} de {QUESTIONS.length}
                </span>
                <span className="text-[#10B981] text-sm font-semibold">
                  {Math.round(progress)}%
                </span>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#10B981] to-[#0d9488] transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            {/* Question */}
            <div
              className="bg-[#161B22] border border-white/10 rounded-2xl p-8 sm:p-10"
              role="group"
              aria-labelledby="quiz-question"
            >
              <h3
                id="quiz-question"
                className="text-2xl sm:text-3xl font-bold text-white mb-8 leading-tight"
              >
                {currentQuestion.question}
              </h3>

              {/* Options */}
              <div className="space-y-4" role="radiogroup" aria-label="Opciones de respuesta">
                {currentQuestion.options.map((option, index) => (
                  <button
                    key={option.id}
                    onClick={() => handleAnswer(option.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleAnswer(option.id);
                      }
                    }}
                    role="radio"
                    aria-checked={answers[currentQuestion.id] === option.id}
                    aria-label={`Opción: ${option.label}`}
                    tabIndex={0}
                    className={`w-full text-left p-6 rounded-xl border transition-all duration-200 hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-[#10B981]/50 ${
                      answers[currentQuestion.id] === option.id
                        ? 'ring-2 ring-[#10B981]/50 scale-[1.02]'
                        : index === 0
                          ? 'bg-[#10B981]/10 border-[#10B981]/30 hover:bg-[#10B981]/20'
                          : index === 1
                            ? 'bg-[#38BDF8]/10 border-[#38BDF8]/30 hover:bg-[#38BDF8]/20'
                            : index === 2
                              ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/30 hover:bg-[#2DD4BF]/20'
                              : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      {option.icon && (
                        <div
                          className={`p-2 rounded-lg bg-gradient-to-br ${option.color}`}
                          aria-hidden="true"
                        >
                          <option.icon className="w-5 h-5 text-white" />
                        </div>
                      )}
                      <div className="flex-1">
                        <span className="text-white font-medium text-lg">
                          {option.sanitizedLabel || option.label}
                        </span>
                      </div>
                      <ChevronRight className="w-5 h-5 text-white/30 mt-1" aria-hidden="true" />
                    </div>
                  </button>
                ))}
              </div>

              {/* Skip option */}
              <button
                onClick={resetQuiz}
                className="mt-6 text-white/40 text-sm hover:text-white/60 transition-colors"
                aria-label="Reiniciar cuestionario"
              >
                Reiniciar cuestionario
              </button>
            </div>
          </div>
        ) : (
          <div
            className={`transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
          >
            {/* Result */}
            <div className="bg-[#161B22] border border-white/10 rounded-2xl p-8 sm:p-10">
              <div className="text-center mb-8">
                <div
                  className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br ${recommendation.color} p-4 mb-6`}
                >
                  <recommendation.icon className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-3xl font-bold text-white mb-3">{recommendation.title}</h3>
                <p className="text-white/70 text-lg">{recommendation.description}</p>
              </div>

              {/* Benefits */}
              <div className="mb-8">
                <h4 className="text-white/60 text-sm font-semibold uppercase tracking-wider mb-4">
                  Beneficios clave para ti:
                </h4>
                <div className="space-y-3">
                  {recommendation.benefits.map((benefit: string, index: number) => (
                    <div key={index} className="flex items-start gap-3">
                      <div className="mt-1 w-5 h-5 rounded-full bg-[#10B981]/20 flex items-center justify-center flex-shrink-0">
                        <Check className="w-3 h-3 text-[#10B981]" />
                      </div>
                      <span className="text-white/80">{benefit}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* CTA */}
              <div className="flex flex-col sm:flex-row gap-4">
                <Link
                  href={recommendation.route}
                  className="flex-1 bg-[#10B981] hover:bg-[#0d9488] text-white px-8 py-4 rounded-xl font-semibold text-center transition-all duration-150"
                >
                  {recommendation.cta}
                  <ArrowRight className="inline-block w-4 h-4 ml-2" />
                </Link>
                <button
                  onClick={resetQuiz}
                  className="flex-1 border border-white/20 text-white/70 hover:text-white hover:bg-white/5 px-8 py-4 rounded-xl font-semibold text-center transition-all duration-150"
                >
                  Volver a intentar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
