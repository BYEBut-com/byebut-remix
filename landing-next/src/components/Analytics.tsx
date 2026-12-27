'use client';

/**
 * Componente de Analytics para ByeBut Landing
 * Configura GA4, GTM y Microsoft Clarity
 *
 * NOTA: Agregar los IDs reales en variables de entorno:
 * - NEXT_PUBLIC_GA4_ID
 * - NEXT_PUBLIC_GTM_ID
 * - NEXT_PUBLIC_CLARITY_ID
 */

import { useEffect } from 'react';

export function Analytics() {
  useEffect(() => {
    const ga4Id = process.env.NEXT_PUBLIC_GA4_ID;
    const gtmId = process.env.NEXT_PUBLIC_GTM_ID;

    // Consent Mode v2 region-scoped (patrón Looka):
    // - Default global: granted → LatAm/UY/US sin fricción.
    // - Default regional EEA+UK+CH: denied hasta que un CMP/banner llame
    //   gtag('consent','update'). El default regional pisa al global en
    //   esas jurisdicciones. Sin CMP, tráfico EEA queda cookieless.
    // TODO(banner): implementar CMP + consent update para EEA/UK/CH.
    if (ga4Id || gtmId) {
      const consentScript = document.createElement('script');
      consentScript.setAttribute('data-consent-default', 'v2');
      consentScript.innerHTML = `
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('consent', 'default', {
          ad_personalization: 'granted',
          ad_storage: 'granted',
          ad_user_data: 'granted',
          analytics_storage: 'granted',
          functionality_storage: 'granted',
          personalization_storage: 'granted',
          security_storage: 'granted',
          wait_for_update: 500
        });
        gtag('consent', 'default', {
          ad_personalization: 'denied',
          ad_storage: 'denied',
          ad_user_data: 'denied',
          analytics_storage: 'denied',
          functionality_storage: 'denied',
          personalization_storage: 'denied',
          security_storage: 'granted',
          region: ['EEA', 'UK', 'CH'],
          wait_for_update: 500
        });
      `;
      document.head.appendChild(consentScript);
    }

    // Google Analytics 4
    if (ga4Id) {
      // GA4 script
      const script1 = document.createElement('script');
      script1.async = true;
      script1.src = `https://www.googletagmanager.com/gtag/js?id=${ga4Id}`;
      document.head.appendChild(script1);

      const script2 = document.createElement('script');
      script2.innerHTML = `
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('config', '${ga4Id}');
      `;
      document.head.appendChild(script2);
    }

    // Google Tag Manager
    if (gtmId) {
      const gtmScript = document.createElement('script');
      gtmScript.innerHTML = `
        (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
        new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
        j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
        'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
        })(window,document,'script','dataLayer','${gtmId}');
      `;
      document.head.appendChild(gtmScript);

      // GTM noscript
      const gtmNoscript = document.createElement('noscript');
      gtmNoscript.innerHTML = `
        <iframe src="https://www.googletagmanager.com/ns.html?id=${gtmId}"
        height="0" width="0" style="display:none;visibility:hidden"></iframe>
      `;
      document.body.appendChild(gtmNoscript);
    }

    // Microsoft Clarity
    const clarityId = process.env.NEXT_PUBLIC_CLARITY_ID;
    if (clarityId) {
      const clarityScript = document.createElement('script');
      clarityScript.type = 'text/javascript';
      clarityScript.innerHTML = `
        (function(c,l,a,r,i,t,y){
            c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
            t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
            y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
        })(window, document, "clarity", "script", "${clarityId}");
      `;
      document.head.appendChild(clarityScript);
    }
  }, []);

  return null;
}

/**
 * Hook para trackear eventos personalizados
 */
export function useAnalytics() {
  const trackEvent = (eventName: string, parameters?: Record<string, any>) => {
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', eventName, parameters);
    }
  };

  const trackPageView = (pagePath: string, pageTitle?: string) => {
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'page_view', {
        page_path: pagePath,
        page_title: pageTitle,
      });
    }
  };

  const trackConversion = (conversionLabel: string, value?: number) => {
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'conversion', {
        send_to: conversionLabel,
        value: value,
      });
    }
  };

  return { trackEvent, trackPageView, trackConversion };
}
