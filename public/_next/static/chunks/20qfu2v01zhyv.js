(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push([
  'object' == typeof document ? document.currentScript : void 0,
  57955,
  (e, t, r) => {
    'use strict';
    (e.i(69518), Object.defineProperty(r, '__esModule', { value: !0 }));
    var a = {
      default: function () {
        return b;
      },
      useLinkStatus: function () {
        return v;
      },
    };
    for (var s in a) Object.defineProperty(r, s, { enumerable: !0, get: a[s] });
    let l = e.r(72722),
      n = e.r(2520),
      o = l._(e.r(8004)),
      i = e.r(99983),
      c = e.r(94762),
      d = e.r(28001),
      u = e.r(40265),
      x = e.r(68124),
      m = e.r(47212),
      p = e.r(70871),
      h = e.r(33555),
      f = e.r(59005);
    function b(t) {
      var r;
      let a,
        s,
        l,
        [b, v] = (0, o.useOptimistic)(p.IDLE_LINK_STATUS),
        j = (0, o.useRef)(null),
        {
          href: y,
          as: N,
          children: w,
          prefetch: S = null,
          passHref: P,
          replace: k,
          shallow: C,
          scroll: E,
          onClick: L,
          onMouseEnter: B,
          onTouchStart: O,
          legacyBehavior: R = !1,
          onNavigate: _,
          transitionTypes: F,
          ref: T,
          unstable_dynamicOnHover: $,
          ...z
        } = t;
      ((a = w),
        R &&
          ('string' == typeof a || 'number' == typeof a) &&
          (a = (0, n.jsx)('a', { children: a })));
      let A = o.default.useContext(c.AppRouterContext),
        M = !1 !== S,
        q = !1 === S ? 'none' : !0 === S ? 'full' : 'auto',
        I =
          'none' !== q
            ? 'auto' === q
              ? f.FetchStrategy.PPR
              : f.FetchStrategy.Full
            : f.FetchStrategy.PPR,
        U = 'string' == typeof (r = N || y) ? r : (0, i.formatUrl)(r);
      if (R) {
        if (a?.$$typeof === Symbol.for('react.lazy'))
          throw Object.defineProperty(
            Error(
              "`<Link legacyBehavior>` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's `<a>` tag."
            ),
            '__NEXT_ERROR_CODE',
            { value: 'E863', enumerable: !1, configurable: !0 }
          );
        s = o.default.Children.only(a);
      }
      let D = R ? s && 'object' == typeof s && s.ref : T,
        Q,
        K = o.default.useCallback(
          (e) => (
            null !== A && (j.current = (0, p.mountLinkInstance)(e, U, A, I, M, v, Q)),
            () => {
              (j.current && ((0, p.unmountLinkForCurrentNavigation)(j.current), (j.current = null)),
                (0, p.unmountPrefetchableInstance)(e));
            }
          ),
          [M, U, A, I, v, Q]
        ),
        W = {
          ref: (0, d.useMergedRef)(K, D),
          onClick(t) {
            (R || 'function' != typeof L || L(t),
              R && s.props && 'function' == typeof s.props.onClick && s.props.onClick(t),
              !A ||
                t.defaultPrevented ||
                (function (t, r, a, s, l, n, i, c = 'none') {
                  if ('u' > typeof window) {
                    let d,
                      { nodeName: u } = t.currentTarget;
                    if (
                      ('A' === u.toUpperCase() &&
                        (((d = t.currentTarget.getAttribute('target')) && '_self' !== d) ||
                          t.metaKey ||
                          t.ctrlKey ||
                          t.shiftKey ||
                          t.altKey ||
                          (t.nativeEvent && 2 === t.nativeEvent.which))) ||
                      t.currentTarget.hasAttribute('download')
                    )
                      return;
                    if (!(0, h.isLocalURL)(r)) {
                      s && (t.preventDefault(), location.replace(r));
                      return;
                    }
                    if ((t.preventDefault(), n)) {
                      let e = !1;
                      if (
                        (n({
                          preventDefault: () => {
                            e = !0;
                          },
                        }),
                        e)
                      )
                        return;
                    }
                    let { dispatchNavigateAction: x } = e.r(42728);
                    o.default.startTransition(() => {
                      x(
                        r,
                        s ? 'replace' : 'push',
                        !1 === l ? m.ScrollBehavior.NoScroll : m.ScrollBehavior.Default,
                        a.current,
                        i,
                        c
                      );
                    });
                  }
                })(t, U, j, k, E, _, F, q));
          },
          onMouseEnter(e) {
            (R || 'function' != typeof B || B(e),
              R && s.props && 'function' == typeof s.props.onMouseEnter && s.props.onMouseEnter(e),
              A && M && (0, p.onNavigationIntent)(e.currentTarget, !0 === $));
          },
          onTouchStart: function (e) {
            (R || 'function' != typeof O || O(e),
              R && s.props && 'function' == typeof s.props.onTouchStart && s.props.onTouchStart(e),
              A && M && (0, p.onNavigationIntent)(e.currentTarget, !0 === $));
          },
        };
      return (
        (0, u.isAbsoluteUrl)(U)
          ? (W.href = U)
          : (R && !P && ('a' !== s.type || 'href' in s.props)) || (W.href = (0, x.addBasePath)(U)),
        (l = R ? o.default.cloneElement(s, W) : (0, n.jsx)('a', { ...z, ...W, children: a })),
        (0, n.jsx)(g.Provider, { value: b, children: l })
      );
    }
    let g = (0, o.createContext)(p.IDLE_LINK_STATUS),
      v = () => (0, o.useContext)(g);
    ('function' == typeof r.default || ('object' == typeof r.default && null !== r.default)) &&
      void 0 === r.default.__esModule &&
      (Object.defineProperty(r.default, '__esModule', { value: !0 }),
      Object.assign(r.default, r),
      (t.exports = r.default));
  },
  28001,
  (e, t, r) => {
    'use strict';
    (Object.defineProperty(r, '__esModule', { value: !0 }),
      Object.defineProperty(r, 'useMergedRef', {
        enumerable: !0,
        get: function () {
          return s;
        },
      }));
    let a = e.r(8004);
    function s(e, t) {
      let r = (0, a.useRef)(null),
        s = (0, a.useRef)(null);
      return (0, a.useCallback)(
        (a) => {
          if (null === a) {
            let e = r.current;
            e && ((r.current = null), e());
            let t = s.current;
            t && ((s.current = null), t());
          } else (e && (r.current = l(e, a)), t && (s.current = l(t, a)));
        },
        [e, t]
      );
    }
    function l(e, t) {
      if ('function' != typeof e)
        return (
          (e.current = t),
          () => {
            e.current = null;
          }
        );
      {
        let r = e(t);
        return 'function' == typeof r ? r : () => e(null);
      }
    }
    ('function' == typeof r.default || ('object' == typeof r.default && null !== r.default)) &&
      void 0 === r.default.__esModule &&
      (Object.defineProperty(r.default, '__esModule', { value: !0 }),
      Object.assign(r.default, r),
      (t.exports = r.default));
  },
  40265,
  (e, t, r) => {
    'use strict';
    (e.i(69518), Object.defineProperty(r, '__esModule', { value: !0 }));
    var a = {
      DecodeError: function () {
        return b;
      },
      MiddlewareNotFoundError: function () {
        return y;
      },
      MissingStaticPage: function () {
        return j;
      },
      NormalizeError: function () {
        return g;
      },
      PageNotFoundError: function () {
        return v;
      },
      SP: function () {
        return h;
      },
      ST: function () {
        return f;
      },
      WEB_VITALS: function () {
        return l;
      },
      execOnce: function () {
        return n;
      },
      getDisplayName: function () {
        return u;
      },
      getLocationOrigin: function () {
        return c;
      },
      getURL: function () {
        return d;
      },
      isAbsoluteUrl: function () {
        return i;
      },
      isResSent: function () {
        return x;
      },
      loadGetInitialProps: function () {
        return p;
      },
      normalizeRepeatedSlashes: function () {
        return m;
      },
      stringifyError: function () {
        return N;
      },
    };
    for (var s in a) Object.defineProperty(r, s, { enumerable: !0, get: a[s] });
    let l = ['CLS', 'FCP', 'FID', 'INP', 'LCP', 'TTFB'];
    function n(e) {
      let t,
        r = !1;
      return (...a) => (r || ((r = !0), (t = e(...a))), t);
    }
    let o = /^[a-zA-Z][a-zA-Z\d+\-.]*?:/,
      i = (e) => {
        let t = e.charCodeAt(0);
        return !!((t >= 65 && t <= 90) || (t >= 97 && t <= 122)) && o.test(e);
      };
    function c() {
      let { protocol: e, hostname: t, port: r } = window.location;
      return `${e}//${t}${r ? ':' + r : ''}`;
    }
    function d() {
      let { href: e } = window.location,
        t = c();
      return e.substring(t.length);
    }
    function u(e) {
      return 'string' == typeof e ? e : e.displayName || e.name || 'Unknown';
    }
    function x(e) {
      return e.finished || e.headersSent;
    }
    function m(e) {
      let t = e.split('?');
      return (
        t[0].replace(/\\/g, '/').replace(/\/\/+/g, '/') + (t[1] ? `?${t.slice(1).join('?')}` : '')
      );
    }
    async function p(e, t) {
      let r = t.res || (t.ctx && t.ctx.res);
      if (!e.getInitialProps)
        return t.ctx && t.Component ? { pageProps: await p(t.Component, t.ctx) } : {};
      let a = await e.getInitialProps(t);
      if (r && x(r)) return a;
      if (!a)
        throw Object.defineProperty(
          Error(
            `"${u(e)}.getInitialProps()" should resolve to an object. But found "${a}" instead.`
          ),
          '__NEXT_ERROR_CODE',
          { value: 'E1025', enumerable: !1, configurable: !0 }
        );
      return a;
    }
    let h = 'u' > typeof performance,
      f =
        h &&
        ['mark', 'measure', 'getEntriesByName'].every((e) => 'function' == typeof performance[e]);
    class b extends Error {}
    class g extends Error {}
    class v extends Error {
      constructor(e) {
        (super(),
          (this.code = 'ENOENT'),
          (this.name = 'PageNotFoundError'),
          (this.message = `Cannot find module for page: ${e}`));
      }
    }
    class j extends Error {
      constructor(e, t) {
        (super(), (this.message = `Failed to load static file for page: ${e} ${t}`));
      }
    }
    class y extends Error {
      constructor() {
        (super(), (this.code = 'ENOENT'), (this.message = 'Cannot find the middleware module'));
      }
    }
    function N(e) {
      return JSON.stringify({ message: e.message, stack: e.stack });
    }
  },
  33555,
  (e, t, r) => {
    'use strict';
    (Object.defineProperty(r, '__esModule', { value: !0 }),
      Object.defineProperty(r, 'isLocalURL', {
        enumerable: !0,
        get: function () {
          return l;
        },
      }));
    let a = e.r(40265),
      s = e.r(17177);
    function l(e) {
      if (!(0, a.isAbsoluteUrl)(e)) return !0;
      try {
        let t = (0, a.getLocationOrigin)(),
          r = new URL(e, t);
        return r.origin === t && (0, s.hasBasePath)(r.pathname);
      } catch (e) {
        return !1;
      }
    }
  },
  20082,
  (e, t, r) => {
    'use strict';
    Object.defineProperty(r, '__esModule', { value: !0 });
    var a = {
      assign: function () {
        return i;
      },
      searchParamsToUrlQuery: function () {
        return l;
      },
      urlQueryToSearchParams: function () {
        return o;
      },
    };
    for (var s in a) Object.defineProperty(r, s, { enumerable: !0, get: a[s] });
    function l(e) {
      let t = {};
      for (let [r, a] of e.entries()) {
        let e = t[r];
        void 0 === e ? (t[r] = a) : Array.isArray(e) ? e.push(a) : (t[r] = [e, a]);
      }
      return t;
    }
    function n(e) {
      return 'string' == typeof e
        ? e
        : ('number' != typeof e || isNaN(e)) && 'boolean' != typeof e
          ? ''
          : String(e);
    }
    function o(e) {
      let t = new URLSearchParams();
      for (let [r, a] of Object.entries(e))
        if (Array.isArray(a)) for (let e of a) t.append(r, n(e));
        else t.set(r, n(a));
      return t;
    }
    function i(e, ...t) {
      for (let r of t) {
        for (let t of r.keys()) e.delete(t);
        for (let [t, a] of r.entries()) e.append(t, a);
      }
      return e;
    }
  },
  99983,
  (e, t, r) => {
    'use strict';
    (e.i(69518), Object.defineProperty(r, '__esModule', { value: !0 }));
    var a = {
      formatUrl: function () {
        return o;
      },
      formatWithValidation: function () {
        return c;
      },
      urlObjectKeys: function () {
        return i;
      },
    };
    for (var s in a) Object.defineProperty(r, s, { enumerable: !0, get: a[s] });
    let l = e.r(72722)._(e.r(20082)),
      n = /https?|ftp|gopher|file/;
    function o(e) {
      let { auth: t, hostname: r } = e,
        a = e.protocol || '',
        s = e.pathname || '',
        o = e.hash || '',
        i = e.query || '',
        c = !1;
      ((t = t ? encodeURIComponent(t).replace(/%3A/i, ':') + '@' : ''),
        e.host
          ? (c = t + e.host)
          : r && ((c = t + (~r.indexOf(':') ? `[${r}]` : r)), e.port && (c += ':' + e.port)),
        i && 'object' == typeof i && (i = String(l.urlQueryToSearchParams(i))));
      let d = e.search || (i && `?${i}`) || '';
      return (
        a && !a.endsWith(':') && (a += ':'),
        e.slashes || ((!a || n.test(a)) && !1 !== c)
          ? ((c = '//' + (c || '')), s && '/' !== s[0] && (s = '/' + s))
          : c || (c = ''),
        o && '#' !== o[0] && (o = '#' + o),
        d && '?' !== d[0] && (d = '?' + d),
        (s = s.replace(/[?#]/g, encodeURIComponent)),
        (d = d.replace('#', '%23')),
        `${a}${c}${s}${d}${o}`
      );
    }
    let i = [
      'auth',
      'hash',
      'host',
      'hostname',
      'href',
      'path',
      'pathname',
      'port',
      'protocol',
      'query',
      'search',
      'slashes',
    ];
    function c(e) {
      return o(e);
    }
  },
  23718,
  (e) => {
    'use strict';
    var t = e.i(2520),
      r = e.i(8004),
      a = e.i(68668);
    let s = [
      {
        q: '¿Qué significa exactamente "Local-First"?',
        a: (0, t.jsxs)(t.Fragment, {
          children: [
            'Significa que el procesamiento y almacenamiento de la actividad digital de tus hijos se ejecuta',
            ' ',
            (0, t.jsx)('strong', { children: 'directamente en sus dispositivos' }),
            '. No creamos perfiles en la nube ni almacenamos datos en nuestros servidores. La sincronización se realiza mediante cifrado de extremo a extremo, actuando nosotros únicamente como intermediarios ciegos.',
          ],
        }),
      },
      {
        q: '¿Cómo se diferencia de Qustodio o Google Family Link?',
        a: (0, t.jsxs)(t.Fragment, {
          children: [
            'La diferencia radica en la ',
            (0, t.jsx)('strong', { children: 'privacidad de la arquitectura' }),
            '. Las apps tradicionales recopilan toda la navegación, búsquedas y geolocalizaciones en servidores centrales corporativos. ByeBut almacena y procesa todo a nivel de dispositivo local, lo que previene filtraciones y garantiza que ninguna empresa comercialice con la vida de tus hijos.',
          ],
        }),
      },
      {
        q: '¿ByeBut puede leer o interceptar mis chats privados?',
        a: (0, t.jsxs)(t.Fragment, {
          children: [
            (0, t.jsxs)('p', {
              children: [
                (0, t.jsx)('strong', { children: 'No, en absoluto.' }),
                ' Nuestra arquitectura está diseñada para bloquear la lectura centralizada:',
              ],
            }),
            (0, t.jsxs)('ul', {
              className: 'list-disc ml-5 mt-2 space-y-1.5 text-xs text-slate-500',
              children: [
                (0, t.jsx)('li', {
                  children:
                    'El tráfico viaja encriptado de dispositivo a dispositivo con claves que solo vos controlás.',
                }),
                (0, t.jsx)('li', {
                  children:
                    'Nuestros servidores no guardan contraseñas ni claves de desencriptación.',
                }),
                (0, t.jsx)('li', {
                  children:
                    'El código fuente del relay ciego será completamente auditable y de código abierto a partir de Q4 2026.',
                }),
              ],
            }),
          ],
        }),
      },
      {
        q: '¿Cuáles datos sí son enviados a ByeBut?',
        a: (0, t.jsx)(t.Fragment, {
          children:
            'Únicamente tu correo electrónico (para la gestión de la cuenta), metadatos básicos de autenticación/conexión y reportes de fallos técnicos anónimos a través de Sentry para mantener la estabilidad del sistema. Ningún dato de uso o actividad menor sale de los dispositivos.',
        }),
      },
      {
        q: '¿Es compatible con todos los sistemas operativos?',
        a: (0, t.jsxs)(t.Fragment, {
          children: [
            (0, t.jsx)('p', { children: 'Nuestro roadmap de despliegue se divide en fases:' }),
            (0, t.jsxs)('p', {
              className: 'mt-2 text-xs',
              children: [
                (0, t.jsx)('strong', { children: '• Fase 1 (MVP actual):' }),
                ' Soporte completo para Android + Consola Web de control parental.',
              ],
            }),
            (0, t.jsxs)('p', {
              className: 'text-xs',
              children: [
                (0, t.jsx)('strong', { children: '• Fase 2 (Q1 2027):' }),
                ' Soporte para iOS (con limitaciones por políticas de Apple).',
              ],
            }),
            (0, t.jsxs)('p', {
              className: 'text-xs',
              children: [
                (0, t.jsx)('strong', { children: '• Fase 3 (Q2 2027):' }),
                ' Soporte para ordenadores de escritorio Windows y macOS.',
              ],
            }),
          ],
        }),
      },
      {
        q: '¿Por qué es de pago?',
        a: (0, t.jsxs)(t.Fragment, {
          children: [
            (0, t.jsx)('strong', {
              children: 'Porque si no pagás por el producto, el producto sos vos.',
            }),
            ' Cobramos una suscripción justa y transparente para mantener un modelo de negocio sostenible sin necesidad de monetizar, perfilar o vender la actividad e intimidad de los menores a terceros.',
          ],
        }),
      },
    ];
    e.s([
      'FAQ',
      0,
      function () {
        let [e, l] = (0, r.useState)(0);
        return (0, t.jsxs)('section', {
          id: 'faq',
          className: 'py-24 bg-white relative overflow-hidden',
          children: [
            (0, t.jsx)('div', {
              className:
                'absolute top-[20%] right-[-10%] w-[350px] h-[350px] bg-blue-500/5 rounded-full blur-[90px]',
            }),
            (0, t.jsxs)('div', {
              className: 'max-w-4xl mx-auto px-5 relative z-10',
              children: [
                (0, t.jsx)('div', {
                  className: 'text-center max-w-2xl mx-auto mb-16',
                  children: (0, t.jsxs)(a.ScrollReveal, {
                    direction: 'up',
                    children: [
                      (0, t.jsx)('span', {
                        className:
                          'text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md',
                        children: 'Centro de Respuestas',
                      }),
                      (0, t.jsx)('h2', {
                        className: 'text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4',
                        children: 'Preguntas Frecuentes',
                      }),
                      (0, t.jsx)('p', {
                        className: 'text-lg text-slate-500',
                        children:
                          'Despejá tus dudas sobre el funcionamiento técnico, la seguridad y la filosofía de privacidad de ByeBut.',
                      }),
                    ],
                  }),
                }),
                (0, t.jsx)('div', {
                  className: 'space-y-4',
                  children: s.map(({ q: r, a: s }, n) => {
                    let o = e === n;
                    return (0, t.jsx)(
                      a.ScrollReveal,
                      {
                        direction: 'up',
                        delay: 80 * n,
                        children: (0, t.jsxs)('div', {
                          className: `border rounded-2xl transition-all duration-300 ${o ? 'border-blue-500/35 bg-blue-50/15 shadow-md shadow-blue-500/5' : 'border-slate-100 bg-white hover:border-slate-200'}`,
                          children: [
                            (0, t.jsxs)('button', {
                              onClick: () => l(e === n ? null : n),
                              'aria-expanded': o,
                              className:
                                'w-full flex justify-between items-center p-6 text-left border-none bg-transparent cursor-pointer font-bold text-slate-800 text-base sm:text-lg focus:outline-none select-none',
                              children: [
                                (0, t.jsx)('span', { children: r }),
                                (0, t.jsx)('span', {
                                  className: `ml-4 w-7 h-7 rounded-full bg-slate-50 flex items-center justify-center text-xs text-slate-500 border border-slate-100 transition-all duration-300 ${o ? 'rotate-180 bg-blue-600 text-white border-blue-600' : ''}`,
                                  'aria-hidden': 'true',
                                  children: '▼',
                                }),
                              ],
                            }),
                            (0, t.jsx)('div', {
                              className: `transition-all duration-300 overflow-hidden ${o ? 'max-h-[500px] border-t border-slate-100' : 'max-h-0'}`,
                              children: (0, t.jsx)('div', {
                                className:
                                  'p-6 text-slate-500 text-sm sm:text-base leading-relaxed bg-white/70',
                                children: s,
                              }),
                            }),
                          ],
                        }),
                      },
                      r
                    );
                  }),
                }),
              ],
            }),
          ],
        });
      },
    ]);
  },
  58856,
  (e) => {
    'use strict';
    var t = e.i(2520),
      r = e.i(57955);
    let a = [
        { label: 'Funcionalidades', href: '#features' },
        { label: 'Precios', href: '#pricing' },
        { label: 'Seguridad E2E', href: '/security' },
        { label: 'Roadmap Q4', href: '/roadmap' },
      ],
      s = [
        { label: 'Sobre Nosotros', href: '/about' },
        { label: 'Prensa', href: '/press' },
        { label: 'Blog', href: '/blog' },
        { label: 'Contacto', href: '/contact' },
      ],
      l = [
        { label: 'Privacidad Local-First', href: '/privacy' },
        { label: 'Términos de Servicio', href: '/terms' },
        { label: 'Código Abierto', href: '/open-source' },
      ];
    e.s([
      'Footer',
      0,
      function () {
        return (0, t.jsxs)('footer', {
          className: 'bg-slate-950 text-white pt-20 pb-10 overflow-hidden relative',
          children: [
            (0, t.jsx)('div', {
              className:
                'absolute bottom-0 right-0 w-[300px] h-[300px] bg-blue-500/5 rounded-full blur-[80px]',
            }),
            (0, t.jsxs)('div', {
              className: 'max-w-6xl mx-auto px-5 relative z-10',
              children: [
                (0, t.jsxs)('div', {
                  className: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 pb-16',
                  children: [
                    (0, t.jsxs)('div', {
                      className: 'lg:col-span-4',
                      children: [
                        (0, t.jsxs)(r.default, {
                          href: '/',
                          className:
                            'flex items-center gap-2.5 text-2xl font-black tracking-tight text-white no-underline mb-6 group inline-block',
                          'aria-label': 'ByeBut - Inicio',
                          children: [
                            (0, t.jsx)('div', {
                              className:
                                'relative flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-600 to-violet-600 shadow-md group-hover:scale-105 transition-transform duration-300',
                              children: (0, t.jsxs)('svg', {
                                viewBox: '0 0 100 100',
                                xmlns: 'http://www.w3.org/2000/svg',
                                className: 'w-4.5 h-4.5 text-white stroke-white',
                                'aria-hidden': 'true',
                                children: [
                                  (0, t.jsx)('circle', {
                                    cx: '50',
                                    cy: '50',
                                    r: '42',
                                    fill: 'none',
                                    strokeWidth: '8',
                                  }),
                                  (0, t.jsx)('path', {
                                    d: 'M35 50 L45 60 L68 37',
                                    strokeWidth: '8',
                                    fill: 'none',
                                    strokeLinecap: 'round',
                                    strokeLinejoin: 'round',
                                  }),
                                ],
                              }),
                            }),
                            (0, t.jsx)('span', {
                              className:
                                'bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent',
                              children: 'ByeBut',
                            }),
                          ],
                        }),
                        (0, t.jsx)('p', {
                          className: 'text-slate-400 text-sm leading-relaxed mb-6',
                          children:
                            'La plataforma de bienestar digital diseñada bajo arquitectura Local-First. Todo el control, cero datos en la nube.',
                        }),
                        (0, t.jsxs)('div', {
                          className: 'flex gap-4',
                          children: [
                            (0, t.jsx)('a', {
                              href: 'https://x.com/byebut',
                              className:
                                'w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center justify-center text-slate-450 hover:text-white transition-colors',
                              'aria-label': 'Síguenos en X / Twitter',
                              children: (0, t.jsx)('svg', {
                                viewBox: '0 0 24 24',
                                fill: 'currentColor',
                                className: 'w-4 h-4',
                                children: (0, t.jsx)('path', {
                                  d: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
                                }),
                              }),
                            }),
                            (0, t.jsx)('a', {
                              href: 'https://github.com/byebut',
                              className:
                                'w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center justify-center text-slate-450 hover:text-white transition-colors',
                              'aria-label': 'Repositorio de GitHub',
                              children: (0, t.jsx)('svg', {
                                viewBox: '0 0 24 24',
                                fill: 'currentColor',
                                className: 'w-4 h-4',
                                children: (0, t.jsx)('path', {
                                  d: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
                                }),
                              }),
                            }),
                          ],
                        }),
                      ],
                    }),
                    (0, t.jsxs)('div', {
                      className: 'lg:col-span-2 md:col-span-1',
                      children: [
                        (0, t.jsx)('h4', {
                          className:
                            'text-sm font-extrabold text-white tracking-wider uppercase mb-5',
                          children: 'Producto',
                        }),
                        (0, t.jsx)('ul', {
                          className: 'space-y-3 p-0 list-none m-0',
                          children: a.map(({ label: e, href: a }) =>
                            (0, t.jsx)(
                              'li',
                              {
                                children: (0, t.jsx)(r.default, {
                                  href: a,
                                  className:
                                    'text-slate-400 text-sm no-underline hover:text-white transition-colors',
                                  children: e,
                                }),
                              },
                              e
                            )
                          ),
                        }),
                      ],
                    }),
                    (0, t.jsxs)('div', {
                      className: 'lg:col-span-2 md:col-span-1',
                      children: [
                        (0, t.jsx)('h4', {
                          className:
                            'text-sm font-extrabold text-white tracking-wider uppercase mb-5',
                          children: 'Compañía',
                        }),
                        (0, t.jsx)('ul', {
                          className: 'space-y-3 p-0 list-none m-0',
                          children: s.map(({ label: e, href: a }) =>
                            (0, t.jsx)(
                              'li',
                              {
                                children: (0, t.jsx)(r.default, {
                                  href: a,
                                  className:
                                    'text-slate-400 text-sm no-underline hover:text-white transition-colors',
                                  children: e,
                                }),
                              },
                              e
                            )
                          ),
                        }),
                      ],
                    }),
                    (0, t.jsxs)('div', {
                      className: 'lg:col-span-2 md:col-span-1',
                      children: [
                        (0, t.jsx)('h4', {
                          className:
                            'text-sm font-extrabold text-white tracking-wider uppercase mb-5',
                          children: 'Legales',
                        }),
                        (0, t.jsx)('ul', {
                          className: 'space-y-3 p-0 list-none m-0',
                          children: l.map(({ label: e, href: a }) =>
                            (0, t.jsx)(
                              'li',
                              {
                                children: (0, t.jsx)(r.default, {
                                  href: a,
                                  className:
                                    'text-slate-400 text-sm no-underline hover:text-white transition-colors',
                                  children: e,
                                }),
                              },
                              e
                            )
                          ),
                        }),
                      ],
                    }),
                    (0, t.jsxs)('div', {
                      className: 'lg:col-span-2 md:col-span-1',
                      children: [
                        (0, t.jsx)('h4', {
                          className:
                            'text-sm font-extrabold text-white tracking-wider uppercase mb-5',
                          children: 'Novedades',
                        }),
                        (0, t.jsx)('p', {
                          className: 'text-xs text-slate-450 leading-relaxed mb-4',
                          children:
                            'Suscribite para enterarte de actualizaciones y del lanzamiento en iOS.',
                        }),
                        (0, t.jsxs)('form', {
                          className: 'flex flex-col gap-2',
                          onSubmit: (e) => e.preventDefault(),
                          children: [
                            (0, t.jsx)('input', {
                              type: 'email',
                              placeholder: 'tu@email.com',
                              required: !0,
                              className:
                                'px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-350 text-xs focus:outline-none focus:border-slate-700 placeholder-slate-600 transition-colors w-full',
                            }),
                            (0, t.jsx)('button', {
                              type: 'submit',
                              className:
                                'px-3.5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer border-none transition-colors w-full text-center',
                              children: 'Suscribirme',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                (0, t.jsxs)('div', {
                  className:
                    'border-t border-slate-900 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-500',
                  children: [
                    (0, t.jsxs)('p', {
                      children: [
                        '© ',
                        new Date().getFullYear(),
                        ' ByeBut Remix. Todos los derechos reservados.',
                      ],
                    }),
                    (0, t.jsxs)('div', {
                      className: 'flex items-center gap-1.5 text-slate-600',
                      children: [
                        (0, t.jsx)('span', { children: 'Hecho con' }),
                        (0, t.jsx)('span', { className: 'text-red-500', children: '❤️' }),
                        (0, t.jsx)('span', { children: 'para el futuro familiar.' }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        });
      },
    ]);
  },
  10645,
  (e) => {
    'use strict';
    var t = e.i(2520),
      r = e.i(8004),
      a = e.i(57955),
      s = e.i(9746);
    e.s([
      'Header',
      0,
      function () {
        let [e, l] = (0, r.useState)(!1);
        return (0, t.jsxs)('header', {
          className:
            'bg-white/85 backdrop-blur-xl sticky top-0 z-50 border-b border-gray-100/80 transition-all duration-300',
          children: [
            (0, t.jsxs)('div', {
              className: 'max-w-6xl mx-auto px-5 py-4 flex justify-between items-center',
              children: [
                (0, t.jsxs)(a.default, {
                  href: '/',
                  className:
                    'flex items-center gap-2.5 text-2xl font-black tracking-tight text-slate-900 no-underline group',
                  'aria-label': 'ByeBut - Inicio',
                  children: [
                    (0, t.jsx)('div', {
                      className:
                        'relative flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-violet-600 shadow-md group-hover:scale-105 transition-transform duration-300',
                      children: (0, t.jsxs)('svg', {
                        viewBox: '0 0 100 100',
                        xmlns: 'http://www.w3.org/2000/svg',
                        className: 'w-5.5 h-5.5 text-white stroke-white',
                        'aria-hidden': 'true',
                        children: [
                          (0, t.jsx)('circle', {
                            cx: '50',
                            cy: '50',
                            r: '42',
                            fill: 'none',
                            strokeWidth: '8',
                          }),
                          (0, t.jsx)('path', {
                            d: 'M35 50 L45 60 L68 37',
                            strokeWidth: '8',
                            fill: 'none',
                            strokeLinecap: 'round',
                            strokeLinejoin: 'round',
                          }),
                        ],
                      }),
                    }),
                    (0, t.jsx)('span', {
                      className:
                        'bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent',
                      children: 'ByeBut',
                    }),
                  ],
                }),
                (0, t.jsxs)('nav', {
                  className: 'hidden md:flex gap-8 items-center',
                  'aria-label': 'Navegación principal',
                  children: [
                    (0, t.jsx)('a', {
                      href: '#problema',
                      className:
                        'text-slate-600 font-medium no-underline text-sm hover:text-blue-600 transition-colors',
                      children: 'Problema',
                    }),
                    (0, t.jsx)('a', {
                      href: '#solucion',
                      className:
                        'text-slate-600 font-medium no-underline text-sm hover:text-blue-600 transition-colors',
                      children: 'Solución',
                    }),
                    (0, t.jsx)('a', {
                      href: '#features',
                      className:
                        'text-slate-600 font-medium no-underline text-sm hover:text-blue-600 transition-colors',
                      children: 'Beneficios',
                    }),
                    (0, t.jsx)('a', {
                      href: '#pricing',
                      className:
                        'text-slate-600 font-medium no-underline text-sm hover:text-blue-600 transition-colors',
                      children: 'Precios',
                    }),
                    (0, t.jsx)('a', {
                      href: '#faq',
                      className:
                        'text-slate-600 font-medium no-underline text-sm hover:text-blue-600 transition-colors',
                      children: 'FAQ',
                    }),
                    (0, t.jsx)(s.Button, {
                      size: 'sm',
                      variant: 'glow',
                      children: 'Empezar gratis',
                    }),
                  ],
                }),
                (0, t.jsxs)('button', {
                  onClick: () => l(!e),
                  className:
                    'md:hidden flex flex-col justify-center items-center w-8 h-8 rounded-lg hover:bg-slate-100 transition-colors border-none bg-transparent cursor-pointer',
                  'aria-label': 'Abrir menú',
                  'aria-expanded': e,
                  children: [
                    (0, t.jsx)('span', {
                      className: `block w-5 h-0.5 bg-slate-800 transition-transform duration-300 ${e ? 'rotate-45 translate-y-1' : '-translate-y-1'}`,
                    }),
                    (0, t.jsx)('span', {
                      className: `block w-5 h-0.5 bg-slate-800 transition-opacity duration-300 ${e ? 'opacity-0' : 'opacity-100'}`,
                    }),
                    (0, t.jsx)('span', {
                      className: `block w-5 h-0.5 bg-slate-800 transition-transform duration-300 ${e ? '-rotate-45 -translate-y-1' : 'translate-y-1'}`,
                    }),
                  ],
                }),
              ],
            }),
            e &&
              (0, t.jsxs)('nav', {
                className:
                  'md:hidden absolute top-full left-0 w-full bg-white/95 backdrop-blur-xl border-b border-gray-200 py-6 px-5 flex flex-col gap-4 shadow-lg animate-fade-in',
                'aria-label': 'Navegación móvil',
                children: [
                  (0, t.jsx)('a', {
                    href: '#problema',
                    onClick: () => l(!1),
                    className:
                      'text-slate-700 font-semibold no-underline text-base py-2 border-b border-slate-50 hover:text-blue-600 transition-colors',
                    children: 'Problema',
                  }),
                  (0, t.jsx)('a', {
                    href: '#solucion',
                    onClick: () => l(!1),
                    className:
                      'text-slate-700 font-semibold no-underline text-base py-2 border-b border-slate-50 hover:text-blue-600 transition-colors',
                    children: 'Solución',
                  }),
                  (0, t.jsx)('a', {
                    href: '#features',
                    onClick: () => l(!1),
                    className:
                      'text-slate-700 font-semibold no-underline text-base py-2 border-b border-slate-50 hover:text-blue-600 transition-colors',
                    children: 'Beneficios',
                  }),
                  (0, t.jsx)('a', {
                    href: '#pricing',
                    onClick: () => l(!1),
                    className:
                      'text-slate-700 font-semibold no-underline text-base py-2 border-b border-slate-50 hover:text-blue-600 transition-colors',
                    children: 'Precios',
                  }),
                  (0, t.jsx)('a', {
                    href: '#faq',
                    onClick: () => l(!1),
                    className:
                      'text-slate-700 font-semibold no-underline text-base py-2 border-b border-slate-50 hover:text-blue-600 transition-colors',
                    children: 'FAQ',
                  }),
                  (0, t.jsx)(s.Button, {
                    size: 'md',
                    variant: 'glow',
                    className: 'w-full mt-2',
                    onClick: () => l(!1),
                    children: 'Empezar gratis',
                  }),
                ],
              }),
          ],
        });
      },
    ]);
  },
  18355,
  (e) => {
    'use strict';
    var t = e.i(2520),
      r = e.i(8004),
      a = e.i(9746),
      s = e.i(68668);
    let l = [
        '1 dispositivo móvil',
        'Almacenamiento 100% local',
        'Límites de tiempo básicos',
        'Reportes locales simples',
        'Sin conexión a internet requerida',
      ],
      n = [
        'Hasta 5 dispositivos activos',
        'Sincronización E2E (cifrada)',
        'Curfew dinámico flexible',
        'Monitoreo de hábitos inteligente',
        'Seguimiento de huella CO₂',
        'Soporte prioritario por email',
        '30 días de prueba sin cargo',
      ],
      o = [
        'Despliegue on-premise flexible',
        'Dashboards agregados anónimos',
        'Integración SSO / SAML',
        'Capacitación & Onboarding',
        'Acuerdo de SLA personalizado',
        'Soporte técnico 24/7',
        'Análisis avanzado de cohortes',
      ];
    e.s([
      'Pricing',
      0,
      function () {
        let [e, i] = (0, r.useState)(!1);
        return (0, t.jsxs)('section', {
          id: 'pricing',
          className: 'py-24 bg-slate-50 relative overflow-hidden',
          children: [
            (0, t.jsx)('div', {
              className:
                'absolute top-[30%] left-[5%] w-[350px] h-[350px] bg-blue-500/5 rounded-full blur-[90px]',
            }),
            (0, t.jsx)('div', {
              className:
                'absolute bottom-[20%] right-[5%] w-[400px] h-[400px] bg-violet-500/5 rounded-full blur-[110px]',
            }),
            (0, t.jsxs)('div', {
              className: 'max-w-6xl mx-auto px-5 relative z-10',
              children: [
                (0, t.jsx)('div', {
                  className: 'text-center max-w-2xl mx-auto mb-12',
                  children: (0, t.jsxs)(s.ScrollReveal, {
                    direction: 'up',
                    children: [
                      (0, t.jsx)('span', {
                        className:
                          'text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md',
                        children: 'Planes Flexibles',
                      }),
                      (0, t.jsx)('h2', {
                        className: 'text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4',
                        children: 'Transparente. Sin vender tus datos.',
                      }),
                      (0, t.jsxs)('p', {
                        className: 'text-lg text-slate-500',
                        children: [
                          'Cobramos un precio justo para ',
                          (0, t.jsx)('strong', {
                            className: 'text-slate-800 font-semibold',
                            children: 'no tener que monetizar tu información',
                          }),
                          '.',
                        ],
                      }),
                    ],
                  }),
                }),
                (0, t.jsxs)(s.ScrollReveal, {
                  direction: 'up',
                  delay: 150,
                  className: 'flex justify-center items-center gap-4 mb-16',
                  children: [
                    (0, t.jsx)('span', {
                      className: `text-sm font-bold ${!e ? 'text-slate-800' : 'text-slate-400'} transition-colors`,
                      children: 'Pago Mensual',
                    }),
                    (0, t.jsx)('button', {
                      onClick: () => i(!e),
                      className:
                        'w-14 h-8 bg-blue-600 rounded-full p-1 cursor-pointer transition-all duration-300 relative border-none',
                      'aria-label': 'Alternar facturación anual',
                      'aria-pressed': e,
                      children: (0, t.jsx)('div', {
                        className: `w-6 h-6 bg-white rounded-full transition-transform duration-300 shadow-md ${e ? 'translate-x-6' : 'translate-x-0'}`,
                      }),
                    }),
                    (0, t.jsxs)('span', {
                      className: `text-sm font-bold flex items-center gap-2 ${e ? 'text-slate-800' : 'text-slate-400'} transition-colors`,
                      children: [
                        'Pago Anual',
                        (0, t.jsx)('span', {
                          className:
                            'px-2 py-0.5 text-3xs font-extrabold text-emerald-600 bg-emerald-100/75 rounded-full uppercase tracking-wider',
                          children: 'Ahorrá 15%',
                        }),
                      ],
                    }),
                  ],
                }),
                (0, t.jsxs)('div', {
                  className:
                    'grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch max-w-5xl mx-auto',
                  children: [
                    (0, t.jsx)(s.ScrollReveal, {
                      direction: 'up',
                      delay: 200,
                      className: 'h-full',
                      children: (0, t.jsxs)('div', {
                        className:
                          'bg-white border border-slate-100 rounded-2xl p-8 flex flex-col justify-between h-full hover:shadow-lg transition-all duration-300 hover:border-slate-200',
                        children: [
                          (0, t.jsxs)('div', {
                            children: [
                              (0, t.jsx)('h3', {
                                className: 'text-lg font-extrabold text-slate-800 mb-2',
                                children: 'MVP Free',
                              }),
                              (0, t.jsx)('p', {
                                className: 'text-xs text-slate-400 mb-6',
                                children: 'Para explorar el monitoreo Local-First básico',
                              }),
                              (0, t.jsxs)('div', {
                                className: 'text-3xl font-black text-slate-850 mb-1',
                                children: [
                                  '$0',
                                  (0, t.jsx)('span', {
                                    className: 'text-sm text-slate-400 font-normal',
                                    children: '/siempre',
                                  }),
                                ],
                              }),
                              (0, t.jsx)('p', {
                                className: 'text-2xs text-slate-400 mb-8',
                                children: 'Uso individual local offline',
                              }),
                              (0, t.jsx)('ul', {
                                className: 'space-y-3 mb-8',
                                children: l.map((e) =>
                                  (0, t.jsxs)(
                                    'li',
                                    {
                                      className: 'text-xs text-slate-500 flex items-start gap-2.5',
                                      children: [
                                        (0, t.jsx)('span', {
                                          className: 'text-emerald-500 font-bold select-none',
                                          children: '✓',
                                        }),
                                        e,
                                      ],
                                    },
                                    e
                                  )
                                ),
                              }),
                            ],
                          }),
                          (0, t.jsx)(a.Button, {
                            variant: 'secondary',
                            className: 'w-full',
                            children: 'Empezar gratis',
                          }),
                        ],
                      }),
                    }),
                    (0, t.jsx)(s.ScrollReveal, {
                      direction: 'up',
                      delay: 100,
                      className: 'h-full relative scale-102 lg:scale-105 z-10',
                      children: (0, t.jsxs)('div', {
                        className:
                          'animated-border rounded-2xl h-full shadow-[0_20px_50px_rgba(59,130,246,0.15)] flex flex-col justify-between p-8 relative overflow-hidden',
                        children: [
                          (0, t.jsx)('span', {
                            className:
                              'absolute top-4 right-4 px-2.5 py-0.5 rounded-full text-3xs font-extrabold text-blue-600 bg-blue-50 border border-blue-200 uppercase tracking-wider z-20',
                            children: 'Popular',
                          }),
                          (0, t.jsxs)('div', {
                            className: 'relative z-10',
                            children: [
                              (0, t.jsx)('h3', {
                                className: 'text-lg font-extrabold text-slate-800 mb-2',
                                children: 'Premium Familiar',
                              }),
                              (0, t.jsx)('p', {
                                className: 'text-xs text-slate-400 mb-6',
                                children: 'Sincronización multi-dispositivo cifrada E2E',
                              }),
                              (0, t.jsxs)('div', {
                                className:
                                  'text-4xl font-black text-blue-600 mb-1 flex items-baseline gap-1',
                                children: [
                                  '$',
                                  e ? '5.90' : '7.00',
                                  (0, t.jsx)('span', {
                                    className: 'text-sm text-slate-400 font-normal',
                                    children: '/mes',
                                  }),
                                ],
                              }),
                              (0, t.jsx)('p', {
                                className: 'text-2xs text-slate-400 mb-8',
                                children: e
                                  ? 'Facturado anualmente ($70/año)'
                                  : 'Facturación de renovación mensual',
                              }),
                              (0, t.jsx)('ul', {
                                className: 'space-y-3 mb-8',
                                children: n.map((e) =>
                                  (0, t.jsxs)(
                                    'li',
                                    {
                                      className:
                                        'text-xs text-slate-600 font-medium flex items-start gap-2.5',
                                      children: [
                                        (0, t.jsx)('span', {
                                          className: 'text-emerald-500 font-bold select-none',
                                          children: '✓',
                                        }),
                                        e,
                                      ],
                                    },
                                    e
                                  )
                                ),
                              }),
                            ],
                          }),
                          (0, t.jsx)('div', {
                            className: 'relative z-10',
                            children: (0, t.jsx)(a.Button, {
                              variant: 'glow',
                              className: 'w-full',
                              children: 'Prueba Gratis (30 días)',
                            }),
                          }),
                        ],
                      }),
                    }),
                    (0, t.jsx)(s.ScrollReveal, {
                      direction: 'up',
                      delay: 300,
                      className: 'h-full',
                      children: (0, t.jsxs)('div', {
                        className:
                          'bg-white border border-slate-100 rounded-2xl p-8 flex flex-col justify-between h-full hover:shadow-lg transition-all duration-300 hover:border-slate-200',
                        children: [
                          (0, t.jsxs)('div', {
                            children: [
                              (0, t.jsx)('h3', {
                                className: 'text-lg font-extrabold text-slate-800 mb-2',
                                children: 'Institucional',
                              }),
                              (0, t.jsx)('p', {
                                className: 'text-xs text-slate-400 mb-6',
                                children: 'Para instituciones educativas y empresas',
                              }),
                              (0, t.jsx)('div', {
                                className: 'text-2xl font-black text-slate-450 mb-1 mt-1.5',
                                children: 'Consultar',
                              }),
                              (0, t.jsx)('p', {
                                className: 'text-2xs text-slate-400 mb-8',
                                children: 'Tarifas personalizadas por volumen',
                              }),
                              (0, t.jsx)('ul', {
                                className: 'space-y-3 mb-8',
                                children: o.map((e) =>
                                  (0, t.jsxs)(
                                    'li',
                                    {
                                      className: 'text-xs text-slate-500 flex items-start gap-2.5',
                                      children: [
                                        (0, t.jsx)('span', {
                                          className: 'text-emerald-500 font-bold select-none',
                                          children: '✓',
                                        }),
                                        e,
                                      ],
                                    },
                                    e
                                  )
                                ),
                              }),
                            ],
                          }),
                          (0, t.jsx)('button', {
                            disabled: !0,
                            'aria-disabled': 'true',
                            className:
                              'w-full py-3 rounded-lg border border-slate-200 text-slate-400 font-bold text-sm bg-slate-50/50 cursor-not-allowed select-none transition-colors',
                            children: 'Disponible Q1 2027',
                          }),
                        ],
                      }),
                    }),
                  ],
                }),
              ],
            }),
          ],
        });
      },
    ]);
  },
  9746,
  (e) => {
    'use strict';
    var t = e.i(2520);
    e.s([
      'Button',
      0,
      function ({ variant: e = 'primary', size: r = 'md', className: a = '', children: s, ...l }) {
        return (0, t.jsx)('button', {
          className: `inline-flex items-center justify-center font-semibold rounded-lg transition-all duration-300 cursor-pointer border-none text-center select-none active:scale-95 ${{ primary: 'bg-blue-600 text-white hover:bg-blue-500 hover:-translate-y-0.5 shadow-md hover:shadow-lg hover:shadow-blue-200/50 dark:hover:shadow-blue-900/30', secondary: 'bg-white text-blue-600 border-2 border-blue-600 hover:bg-blue-50 hover:-translate-y-0.5', 'secondary-dark': 'bg-slate-800 text-white border border-slate-700 hover:bg-slate-700 hover:-translate-y-0.5', glow: 'bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:from-blue-500 hover:to-violet-500 hover:-translate-y-0.5 shadow-lg shadow-blue-500/25 hover:shadow-xl hover:shadow-blue-500/40 glow-pulse' }[e]} ${{ sm: 'px-4 py-2 text-sm', md: 'px-6 py-3 text-base', lg: 'px-8 py-4 text-lg' }[r]} ${a}`,
          ...l,
          children: s,
        });
      },
    ]);
  },
  68668,
  (e) => {
    'use strict';
    var t = e.i(2520),
      r = e.i(8004);
    e.s([
      'ScrollReveal',
      0,
      function ({
        children: e,
        direction: a = 'up',
        delay: s = 0,
        threshold: l = 0.15,
        className: n = '',
      }) {
        let o = (0, r.useRef)(null);
        return (
          (0, r.useEffect)(() => {
            let e = o.current;
            if (!e) return;
            let t = new IntersectionObserver(
              ([r]) => {
                r.isIntersecting &&
                  (setTimeout(() => {
                    e.classList.add('revealed');
                  }, s),
                  t.unobserve(e));
              },
              { threshold: l, rootMargin: '0px 0px -50px 0px' }
            );
            return (t.observe(e), () => t.disconnect());
          }, [s, l]),
          (0, t.jsx)('div', {
            ref: o,
            className: `scroll-reveal ${{ up: 'reveal-up', left: 'reveal-left', right: 'reveal-right', scale: 'reveal-scale' }[a]} ${n}`,
            style: { transitionDelay: `${s}ms` },
            children: e,
          })
        );
      },
    ]);
  },
]);
