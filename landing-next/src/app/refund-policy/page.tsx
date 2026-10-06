import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function RefundPolicyPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Política de Reembolso</h1>
          <p className="text-slate-600 leading-relaxed mb-8">Última actualización: Agosto 2026</p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Política General de Reembolso
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              En ByeBut, nos comprometemos a ofrecer una aplicación de control parental de alta
              calidad. Esta política describe las condiciones bajo las cuales ofrecemos reembolsos.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Período de Prueba</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Ofrecemos un período de prueba gratuito de 7 días para todos nuestros planes pagos.
              Durante este período, puedes cancelar en cualquier momento sin cargo.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Reembolsos dentro de los primeros 30 días
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Si no estás satisfecho con nuestro servicio dentro de los primeros 30 días después de
              la compra, ofrecemos un reembolso completo sin preguntas.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Condiciones para Reembolso
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Para solicitar un reembolso dentro de los primeros 30 días:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>El período de prueba de 7 días debe haber expirado</li>
              <li>
                No debes haber utilizado la aplicación extensivamente más allá del uso razonable de
                prueba
              </li>
              <li>La solicitud debe hacerse dentro de los 30 días posteriores a la compra</li>
              <li>No debe haber violaciones de nuestros términos de servicio</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Reembolsos después de 30 días
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Después de los primeros 30 días, no ofrecemos reembolsos prorrateados. Sin embargo,
              puedes cancelar tu suscripción en cualquier momento para evitar cargos futuros.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Proceso de Solicitud de Reembolso
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">Para solicitar un reembolso:</p>
            <ol className="list-decimal pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                Envía un correo electrónico a{' '}
                <a href="mailto:refund@byebut.com" className="text-blue-600 hover:underline">
                  refund@byebut.com
                </a>
              </li>
              <li>Incluye tu información de cuenta y razón del reembolso</li>
              <li>Procesaremos tu solicitud dentro de 5-7 días hábiles</li>
              <li>El reembolso se procesará a través del método de pago original</li>
            </ol>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Excepciones</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Nos reservamos el derecho de denegar reembolsos en casos de:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Abuso del período de prueba o reembolsos repetidos</li>
              <li>Violación de nuestros términos de servicio</li>
              <li>Uso de la aplicación para fines ilegales</li>
              <li>Fraude o actividad sospechosa en la cuenta</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Reembolsos de Mercado Pago
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Para pagos realizados a través de Mercado Pago, los reembolsos se procesan de acuerdo
              con las políticas de Mercado Pago. El tiempo de procesamiento puede variar según el
              método de pago utilizado.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Reembolsos de Stripe</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Para pagos realizados a través de Stripe, los reembolsos se procesan de acuerdo con
              las políticas de Stripe. El tiempo de procesamiento es típicamente 5-10 días hábiles
              dependiendo de tu banco.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Cancelación de Suscripción
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Puedes cancelar tu suscripción en cualquier momento desde tu configuración de cuenta.
              La cancelación evitará cargos futuros pero no otorga derecho a reembolso del período
              actual.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Cambios en esta Política
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Nos reservamos el derecho de modificar esta política de reembolso. Los cambios
              entrarán en vigor 30 días después de su publicación.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto</h2>
            <p className="text-slate-600 leading-relaxed">
              Para preguntas sobre reembolsos, contáctanos en{' '}
              <a href="mailto:refund@byebut.com" className="text-blue-600 hover:underline">
                refund@byebut.com
              </a>
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
