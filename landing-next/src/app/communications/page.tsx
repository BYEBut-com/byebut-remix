import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';

export const dynamic = 'force-static';

export default function CommunicationsPolicyPage() {
  return (
    <main>
      <Header />
      <div className="min-h-screen bg-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <h1 className="text-4xl font-black text-slate-900 mb-6">Política de Comunicaciones</h1>
          <p className="text-slate-600 leading-relaxed mb-8">Última actualización: Agosto 2026</p>

          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Enfoque de Comunicaciones
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              ByeBut minimiza las comunicaciones externas según el modo de operación. En modo
              cloud-first, las notificaciones relevantes se envían según las preferencias del
              usuario. En modo on-prem, las comunicaciones se gestionan según la configuración de la
              infraestructura del cliente. El agente en el dispositivo aplica reglas localmente sin
              depender exclusivamente de conectividad.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Tipos de Comunicaciones</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Utilizamos los siguientes canales de comunicación:
            </p>

            <h3 className="text-xl font-bold text-slate-900 mt-6 mb-3">
              Notificaciones Locales (Prioridad)
            </h3>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Alertas de tiempo de pantalla</li>
              <li>Recordatorios de tareas y hábitos</li>
              <li>Notificaciones de estado del dispositivo</li>
              <li>Alertas de seguridad del sistema</li>
            </ul>
            <p className="text-slate-600 leading-relaxed mb-4">
              Estas notificaciones se procesan completamente en tu dispositivo y no requieren
              conexión a internet.
            </p>

            <h3 className="text-xl font-bold text-slate-900 mt-6 mb-3">
              Comunicaciones por Email (AWS SES)
            </h3>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Confirmación de cuenta y verificación</li>
              <li>Recuperación de contraseña</li>
              <li>Alertas de seguridad importantes</li>
              <li>Actualizaciones del servicio (solo si suscrito)</li>
              <li>Facturación y recibos (para planes pagos)</li>
            </ul>

            <h3 className="text-xl font-bold text-slate-900 mt-6 mb-3">
              Comunicaciones por SMS (Twilio)
            </h3>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Códigos de verificación 2FA (opcional)</li>
              <li>Alertas críticas de seguridad (solo si está habilitado)</li>
              <li>Confirmaciones importantes (opcional)</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Consentimiento y Preferencias
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Solo enviamos comunicaciones externas con tu consentimiento explícito:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Emails Transaccionales:</strong> Necesarios para el funcionamiento del
                servicio (no pueden desactivarse)
              </li>
              <li>
                <strong>Emails de Marketing:</strong> Solo si te suscribes explícitamente (puedes
                darte de baja en cualquier momento)
              </li>
              <li>
                <strong>SMS:</strong> Solo si habilitas la autenticación 2FA o alertas SMS (puedes
                desactivar en configuración)
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Gestión de Preferencias</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Puedes gestionar tus preferencias de comunicación desde:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>La configuración de tu cuenta en la aplicación</li>
              <li>El enlace "darse de baja" en cada email de marketing</li>
              <li>Respondiendo "STOP" a cualquier SMS (para desactivar SMS)</li>
              <li>
                Contactando a{' '}
                <a href="mailto:privacy@byebut.com" className="text-blue-600 hover:underline">
                  privacy@byebut.com
                </a>
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Política Anti-Spam</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Cumplimos con todas las leyes anti-spam aplicables, incluyendo:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>CAN-SPAM Act (EE.UU.):</strong> Incluimos información de remitente y opción
                de darse de baja
              </li>
              <li>
                <strong>GDPR (UE):</strong> Solo enviamos emails de marketing con consentimiento
                explícito
              </li>
              <li>
                <strong>Uruguay:</strong> La habilitación de comunicaciones comerciales queda sujeta
                a verificar la normativa local aplicable; no se afirma cumplimiento hasta completar
                esa revisión.
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Seguridad de Comunicaciones
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Todas las comunicaciones externas están protegidas:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Emails enviados a través de AWS SES con autenticación SPF/DKIM/DMARC</li>
              <li>SMS enviados a través de Twilio con encriptación</li>
              <li>Nunca solicitamos información sensible por email o SMS</li>
              <li>Los enlaces en comunicaciones verifican identidad del remitente</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Frecuencia de Comunicaciones
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Limitamos la frecuencia de comunicaciones para evitar molestias:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>Emails de Marketing:</strong> Máximo 1 por semana (solo si estás suscrito)
              </li>
              <li>
                <strong>Alertas de Seguridad:</strong> Solo cuando sea necesario
              </li>
              <li>
                <strong>SMS:</strong> Solo para códigos 2FA y alertas críticas que habilitaste
              </li>
              <li>
                <strong>Facturación:</strong> Mensual (para planes pagos)
              </li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Datos de Contacto</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Utilizamos las siguientes plataformas para comunicaciones:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>
                <strong>AWS SES:</strong> Para envío de emails transaccionales y de marketing
              </li>
              <li>
                <strong>Twilio:</strong> Para envío de SMS y verificaciones
              </li>
            </ul>
            <p className="text-slate-600 leading-relaxed mb-4">
              Estas plataformas procesan datos bajo nuestras instrucciones y cumplen con sus propias
              políticas de privacidad y seguridad.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Consentimiento para Marketing
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Solo enviamos comunicaciones de marketing si:
            </p>
            <ul className="list-disc pl-6 text-slate-600 space-y-2 mb-6">
              <li>Te has suscrito explícitamente a nuestro boletín</li>
              <li>Has marcado la casilla de consentimiento durante el registro</li>
              <li>No te has dado de baja de comunicaciones previamente</li>
            </ul>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">
              Cambios en esta Política
            </h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Podemos actualizar esta política de comunicaciones periódicamente. Notificaremos a los
              usuarios sobre cambios importantes a través de la aplicación o email.
            </p>

            <h2 className="text-2xl font-bold text-slate-900 mt-8 mb-4">Contacto</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              Para preguntas sobre comunicaciones o para darte de baja:
            </p>
            <p className="text-slate-600 leading-relaxed">
              Email:{' '}
              <a href="mailto:privacy@byebut.com" className="text-blue-600 hover:underline">
                privacy@byebut.com
              </a>
              <br />
              Para darte de baja de SMS: responde "STOP" a cualquier mensaje
              <br />
              Para darte de baja de emails: usa el enlace "darse de baja" en cada email
            </p>
          </div>
        </div>
      </div>
      <FooterPremium />
    </main>
  );
}
