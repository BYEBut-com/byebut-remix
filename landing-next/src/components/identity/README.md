# Identity Module (extraído de exists.global)

Componentes UI de identidad soberana extraídos del prototipo `exists.global`
hacia ByeBut Remix. **Solo se portó la capa de presentación y los engines de
demostración** — nada de esto es criptografía de producción.

## Estructura

```
identity/
  core/                  Engines demo (crypto, DID, VC, ZK, zkTLS, WebAuthn,
                         recovery, trust, storage) — port verbatim de exists.global
  context/               IdentityContext + IdentityProvider + useIdentity
  components/
    IdentityPreview.tsx          Tarjeta de identidad 3D con tilt
    ZkVaultPlayground.tsx         Playground de pruebas ZK + credenciales VC
    AdvancedArchitectureSuite.tsx 4 tabs: passkeys, zkTLS, recovery, trust score
    VerificationSection.tsx      Resolución/validación de DIDs
    KeyManagementSection.tsx     Diálogo de gestión de clave privada
    ScrollAnimation.tsx          Animación on-scroll (IntersectionObserver)
    ui/                          Primitivas locales del módulo
      Button.tsx  Card.tsx       Port verbatim (usan tokens semánticos)
      Dialog.tsx                 Adapter → @/components/ui/dialog (Radix)
      Input.tsx                  Adapter → @/components/ui/input
      Toast.tsx                  Toast local (fix: handleDismiss + variante destructive)
      Tooltip.tsx                Tooltip hover local
```

## Uso

```tsx
import {
  IdentityProvider, ToastProvider, Toaster,
  IdentityPreview, ZkVaultPlayground, AdvancedArchitectureSuite,
  VerificationSection, KeyManagementSection,
} from '@/components/identity';

<IdentityProvider>
  <ToastProvider>
    <IdentityPreview />
    <ZkVaultPlayground />
    <VerificationSection />
    <AdvancedArchitectureSuite />
    <KeyManagementSection />
    <Toaster />
  </ToastProvider>
</IdentityProvider>
```

- `identity-scope` (definida en `src/styles/identity.css`) fija los tokens
  shadcn a valores oscuros dentro de cada sección, sin importar el tema activo.
- Las animaciones `animate-enter*`, `animate-fadeIn` y `perspective-1000`
  también viven en `src/styles/identity.css` (importado desde `globals.css`).

## ⚠️ Caveats importantes

- **`core/` es simulación**: las "pruebas ZK", zkTLS, WebAuthn y firmas son
  demos locales (SHA-256/HMAC), no criptografía real. No afirmar en UI que son
  verificaciones reales sin un backend que las respalde.
- La clave privada se guarda en `localStorage` (texto plano) — solo para demo.
- No se portaron: `WalletConnectDialog` (ByeBut usa RainbowKit),
  `BackgroundEffects` (existe `HeroQuantumCanvas`/`FloatingParticles`),
  `CookieBanner`/`AnalyticsManager`/`OnboardingTour` (ByeBut tiene los suyos),
  `App.tsx` shell, FAQ y ProtocolSpecs (contenido genérico).
- El `Toast` local existe porque `@/hooks/use-toast` de ByeBut es un stub que
  no renderiza UI.
