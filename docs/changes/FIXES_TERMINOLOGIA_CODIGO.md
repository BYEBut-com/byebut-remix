# FIXES DE CÓDIGO: Removiendo Terminología Técnica

**Propósito**: Cambios de código específicos listos para implementar  
**Prioridad**: 🔴 CRÍTICA (8 issues) + 🟠 ALTA (7 issues)  

---

## 🔴 FIXES CRÍTICOS (Implementar hoy)

### FIX #1: InstallWizard.tsx - Botones de descarga

**Archivo**: `src/components/InstallWizard.tsx`  
**Líneas a cambiar**: ~385-410

#### Antes (INCORRECTO):
```typescript
case 'windows':
  return {
    label: 'Windows',
    icon: Monitor,
    primaryBtn: 'Descargar agente Rust (.exe)',
    primaryUrl: info.windows_url,
    secondaryBtn: 'Instalador MSI (empresas)',
    secondaryUrl: info.windows_msi_url,
    ext: '.exe',
    // ...
    
case 'mac':
  return {
    label: 'macOS',
    icon: Apple,
    primaryBtn: 'Descargar para Mac (.dmg)',
    primaryUrl: info.mac_url,
    ext: '.dmg',
    
case 'linux':
  return {
    label: 'Linux',
    icon: Terminal,
    primaryBtn: 'Descargar AppImage',
    primaryUrl: info.linux_url,
    secondaryBtn: 'Descargar .deb (Ubuntu/Debian)',
    secondaryUrl: info.linux_deb_url,
    ext: '.AppImage',
```

#### Después (CORRECTO):
```typescript
case 'windows':
  return {
    label: 'Windows',
    icon: Monitor,
    primaryBtn: 'Descargar para Windows',  // ← Removido ".exe" y "Rust"
    primaryUrl: info.windows_url,
    secondaryBtn: 'Para administradores',  // ← Cambió de "MSI (empresas)"
    secondaryUrl: info.windows_msi_url,
    ext: '.exe',
    // ...
    
case 'mac':
  return {
    label: 'Mac',  // ← Cambió de "macOS" a "Mac"
    icon: Apple,
    primaryBtn: 'Descargar para Mac',  // ← Removido "(.dmg)"
    primaryUrl: info.mac_url,
    ext: '.dmg',
    
case 'linux':
  return {
    label: 'Linux',
    icon: Terminal,
    primaryBtn: 'Descargar para Linux',  // ← Removido "AppImage"
    primaryUrl: info.linux_url,
    secondaryBtn: 'Formato .deb (Debian/Ubuntu)',  // ← Menos técnico
    secondaryUrl: info.linux_deb_url,
    ext: '.AppImage',
```

---

### FIX #2: InstallWizard.tsx - Windows steps (Ed25519, UAC, Firewall)

**Archivo**: `src/components/InstallWizard.tsx`  
**Líneas a cambiar**: ~340-364

#### Antes (INCORRECTO):
```typescript
steps: [
  { 
    title: 'Descargá el agente', 
    detail: 'byebut-agent.exe (compilado en Rust — ~4 MB)', 
    icon: '📥' 
  },
  { 
    title: 'Ejecutá como Administrador', 
    detail: 'Clic derecho → "Ejecutar como administrador". Requiere UAC para crear reglas de firewall.', 
    icon: '🛡️' 
  },
  { 
    title: 'El agente se registra solo', 
    detail: 'Genera un par de claves Ed25519 y muestra el código de pairing de 6 dígitos.', 
    icon: '🔑' 
  },
  { 
    title: 'Copiá el código de pairing', 
    detail: 'Aparece en la terminal: ej. "AB3X7Z". Durá 15 minutos — usalo en el paso siguiente.', 
    icon: '📋' 
  },
  { 
    title: '¡Agente activo!', 
    detail: 'El agente queda corriendo en segundo plano. Enforce vía Windows Defender Firewall.', 
    icon: '✅' 
  },
],
```

#### Después (CORRECTO):
```typescript
steps: [
  { 
    title: 'Descargá el instalador', 
    detail: '~4 MB de tamaño. La descarga comienza automáticamente.', 
    icon: '📥' 
  },
  { 
    title: 'Ejecutá el archivo descargado', 
    detail: 'Clic derecho → "Ejecutar como administrador". Se abrirá el instalador automáticamente.', 
    icon: '🛡️' 
  },
  { 
    title: 'La app se prepara automáticamente', 
    detail: 'Genera un código de conexión de 6 dígitos que verás en la pantalla.', 
    icon: '🔑' 
  },
  { 
    title: 'Copia el código de conexión', 
    detail: 'Por ejemplo: "AB3X7Z". Este código es válido por 15 minutos.', 
    icon: '📋' 
  },
  { 
    title: '¡ByeBut está listo!', 
    detail: 'Se activa automáticamente. Se protege por tu firewall de Windows.', 
    icon: '✅' 
  },
],
```

---

### FIX #3: InstallWizard.tsx - Linux steps (chmod, AppImage, systemd)

**Archivo**: `src/components/InstallWizard.tsx`  
**Líneas a cambiar**: ~407-414

#### Antes (INCORRECTO):
```typescript
steps: [
  { 
    title: 'Descargá el AppImage', 
    detail: 'Funciona en cualquier distribución de Linux', 
    icon: '📥' 
  },
  { 
    title: 'Dale permisos de ejecución', 
    detail: 'chmod +x ByeBut-*.AppImage (ya se hace automático)', 
    icon: '⚙️' 
  },
  { 
    title: 'Ejecutá el archivo', 
    detail: 'Hacé doble clic o ./ByeBut-*.AppImage en terminal', 
    icon: '▶️' 
  },
  { 
    title: 'La app se auto-configura', 
    detail: 'Se instala como servicio del sistema', 
    icon: '⚡' 
  },
  { 
    title: '¡Listo para conectar!', 
    detail: 'El agente corre en segundo plano', 
    icon: '✅' 
  },
],
```

#### Después (CORRECTO):
```typescript
steps: [
  { 
    title: 'Descargá el archivo de instalación', 
    detail: 'Compatible con todas las versiones de Linux', 
    icon: '📥' 
  },
  { 
    title: 'Abre el archivo descargado', 
    detail: 'Busca en Descargas, haz doble clic. Se abrirá automáticamente.', 
    icon: '⚙️' 
  },
  { 
    title: 'Sigue el instalador', 
    detail: 'Aparecerán las instrucciones en pantalla. Toma menos de 1 minuto.', 
    icon: '▶️' 
  },
  { 
    title: 'La app se prepara automáticamente', 
    detail: 'Se configura y activa sin que hagas nada más', 
    icon: '⚡' 
  },
  { 
    title: '¡ByeBut está listo!', 
    detail: 'Se activa automáticamente en segundo plano', 
    icon: '✅' 
  },
],
```

---

### FIX #4: ConnectivityAlerts.tsx - "Sidecar caído" y "Swarm"

**Archivo**: `src/components/dashboard/ConnectivityAlerts.tsx`  
**Líneas a cambiar**: ~29-42

#### Antes (INCORRECTO):
```typescript
{/* Sidecar Down Warning */}
{sidecarDown && (
  <div className="...">
    <WifiOff className="..." />
    <div className="...">
      <div className="...">
        <p className="text-red-200 font-bold text-sm">Swarm no disponible</p>
        <span className="...">
          Sidecar caído
        </span>
        {sidecarDownTimestamp && (
          <span className="...">
            {formatDowntime(sidecarDownTimestamp)}
          </span>
        )}
      </div>
      <p className="text-orange-300/80 text-xs mt-1.5">
        El sistema de inteligencia Swarm no está respondiendo. 
        Las funciones básicas de control parental siguen disponibles, 
        pero las decisiones automáticas y análisis avanzados están deshabilitados temporalmente.
      </p>
```

#### Después (CORRECTO):
```typescript
{/* System Connectivity Alert */}
{sidecarDown && (
  <div className="...">
    <WifiOff className="..." />
    <div className="...">
      <div className="...">
        <p className="text-red-200 font-bold text-sm">Sistema temporalmente no disponible</p>
        <span className="...">
          Conexión perdida
        </span>
        {sidecarDownTimestamp && (
          <span className="...">
            Hace {formatDowntime(sidecarDownTimestamp)}
          </span>
        )}
      </div>
      <p className="text-orange-300/80 text-xs mt-1.5">
        El análisis inteligente está en mantenimiento. 
        Los controles básicos de parental control siguen funcionando normalmente. 
        Volveremos pronto.
      </p>
```

---

### FIX #5: i18n.ts - Cambiar "Descargar agente Rust"

**Archivo**: `src/data/i18n.ts`  
**Búsqueda**: "Descargar agente Rust"

#### Antes (INCORRECTO):
```typescript
export const translations = {
  es: {
    landing: {
      downloadNow: 'Descargar ByeBut ahora — es gratis',
      // ... pero en InstallWizard dice "Descargar agente Rust (.exe)"
    }
  }
}
```

#### Después (CORRECTO):
```typescript
// Agregar a i18n.ts si no existen:
export const translations = {
  es: {
    install: {
      downloadForWindows: 'Descargar para Windows',
      downloadForMac: 'Descargar para Mac',
      downloadForLinux: 'Descargar para Linux',
      connectionCode: 'Código de conexión',
      appReady: 'ByeBut está listo',
    },
    alerts: {
      systemUnavailable: 'Sistema temporalmente no disponible',
      connectionLost: 'Conexión perdida',
      basicControlsActive: 'Los controles básicos siguen funcionando normalmente.',
    }
  }
}
```

---

## 🟠 FIXES ALTOS (Esta semana)

### FIX #6: OnboardingWizard.tsx - "Pacto familiar" → "Desafío familiar"

**Archivo**: `src/components/OnboardingWizard.tsx`  
**Línea a cambiar**: Step 2 (id: 2)

#### Antes:
```typescript
{
  id: 2,
  title: 'Crea tu Primer Pacto',
  description: 'Establece un desafío que toda la familia pueda completar juntos.',
  // ...
}
```

#### Después:
```typescript
{
  id: 2,
  title: 'Crea tu primer desafío familiar',
  description: 'Por ejemplo: "Cena sin teléfonos". Todos lo intentan juntos y ganan recompensas.',
  // ...
}
```

**Cambio en variables y comentarios también**:
- Buscar `const pacto` → cambiar a `const desafio`
- Buscar `familyPact` → cambiar a `familyChallenge`

---

### FIX #7: SchoolLanding.tsx - "Jurisdicción" más simple

**Archivo**: `src/components/SchoolLanding.tsx`  

#### Antes:
```typescript
privacyPoint1: 'ByeBut se instala en tu infraestructura. Vos controlás todo, nosotros proveemos el software.',
privacyPoint2: 'Cumplimiento real con GDPR, LGPD, COPPA y leyes locales de protección de datos de menores.',
privacyPoint3: 'Si hay una auditoría externa, podés mostrar exactamente dónde están los datos y quién tiene acceso.',
privacyPoint4: 'A diferencia de Qustodio o Bark, nosotros no podemos ver la actividad de tus alumnos aunque quisiéramos.',
privacyCta: 'Leer la arquitectura técnica completa',
```

#### Después:
```typescript
privacyPoint1: 'ByeBut se instala en los servidores de tu escuela. Tú tienes total control de los datos.',
privacyPoint2: 'Cumplimos con todas las leyes de protección de menores (GDPR, LGPD, COPPA y leyes locales).',
privacyPoint3: 'En cualquier auditoría, podés mostrar exactamente dónde están los datos y quién tiene acceso.',
privacyPoint4: 'A diferencia de otras apps, nunca vemos la actividad de tus alumnos. Ni siquiera podríamos si quisiéramos.',
privacyCta: 'Leer más sobre privacidad',  // ← Removido "arquitectura técnica"
```

---

### FIX #8: InstallWizard.tsx - "Código de pairing" → "Código de conexión"

**Archivo**: `src/components/InstallWizard.tsx`  
**Buscar y reemplazar globalmente**:

```typescript
// Buscar: "código de pairing"
// Reemplazar por: "código de conexión"

// Buscar: "registration code"
// Reemplazar por: "connection code"

// Buscar: "pairing code"
// Reemplazar por: "connection code"

// También cambiar en labels:
// "Código de registro del dispositivo" 
// → "Código de conexión"
```

**Línea específica a cambiar**:
```typescript
// Antes:
<label htmlFor="device-registration-code" className="text-sm font-bold text-slate-300">
  Código de registro del dispositivo
</label>

// Después:
<label htmlFor="device-registration-code" className="text-sm font-bold text-slate-300">
  Código de conexión
</label>
```

---

### FIX #9: Landing Pages - Unificar CTAs

**Archivos afectados**:
- `src/components/DualSegmentLanding.tsx`
- `src/components/FamilyLanding.tsx`
- `src/components/CorporateLanding.tsx`
- `src/components/SchoolLanding.tsx`

**Establecer estos 3 CTAs únicos**:

```typescript
// CTA 1: Para usuarios que quieren probar (familias)
"Probar gratis ahora"  ← Sin tarjeta, sin registro si es posible

// CTA 2: Para descargar instalador (todos)
"Descargar"  ← Simple, universal

// CTA 3: Para empresas/escuelas (B2B)
"Solicitar demo"  ← Claro, profesional
```

**Buscar y reemplazar**:
- "Comenzar gratis" → "Probar gratis ahora"
- "Probar el simulador" → "Probar gratis ahora"
- "Comenzar" (en contexto de signup) → "Probar gratis ahora"
- "Descargar ByeBut" → "Descargar" (si es en botón)

---

### FIX #10: Pricing - Clarificar costo mensual

**Archivo**: `src/data/i18n.ts` y pricing components

#### Antes:
```typescript
plan2Period: '/mes (anual)',
```

#### Después:
```typescript
plan2Period: '$4.99 USD por mes',
plan2AnnualPrice: 'o $59.88/año (sin descuento)',
// Si hay descuento anual:
plan2AnnualPrice: 'o $53.90/año (ahorras 10%)',
```

---

### FIX #11: Dashboard - Unificar terminología de dispositivos

**Archivos**: `src/components/FamilyDashboard.tsx` + todos los dashboards

```typescript
// Buscar: "aparatos"
// Reemplazar por: "dispositivos"

// Ejemplo:
// Antes: "Hasta 2 aparatos"
// Después: "Hasta 2 dispositivos"

// Ejemplo 2:
// Antes: "dispositivos / aparatos"
// Después: "dispositivos"

// Para familias, agregar emoji:
// Antes: "2 dispositivos conectados"
// Después: "2 📱 conectados"
```

---

### FIX #12: Cambiar "macOS" → "Mac"

**Buscar globalmente**:
```
Buscar: "macOS"
Reemplazar por: "Mac"

Excepto en: 
- Documentación técnica (/docs)
- APIs internas
- Comentarios de código developer
```

**Lugares específicos**:
- `src/components/InstallWizard.tsx` (~línea 395)
- `src/data/i18n.ts` (labels, descriptions)
- `src/components/FamilyLanding.tsx` (si menciona)
- `src/components/CorporateLanding.tsx` (si menciona)

---

## 📋 CHECKLIST DE IMPLEMENTACIÓN

### Antes de hacer PR:
- [ ] Corrección FIX #1: Botones de descarga (InstallWizard)
- [ ] Corrección FIX #2: Windows steps (Ed25519, UAC)
- [ ] Corrección FIX #3: Linux steps (chmod)
- [ ] Corrección FIX #4: ConnectivityAlerts ("Sidecar", "Swarm")
- [ ] Corrección FIX #5: Actualizar i18n.ts
- [ ] Corrección FIX #6: Pacto → Desafío
- [ ] Corrección FIX #7: Jurisdicción → Tú controlas
- [ ] Corrección FIX #8: Código de pairing → Código de conexión
- [ ] Corrección FIX #9: Unificar CTAs
- [ ] Corrección FIX #10: Aclarar pricing
- [ ] Corrección FIX #11: Unificar dispositivos
- [ ] Corrección FIX #12: Cambiar macOS → Mac

### QA checks:
- [ ] Landing page: NO hay ".exe", ".dmg", ".AppImage"
- [ ] Landing page: NO hay "Rust", "Sidecar", "Swarm"
- [ ] Installation wizard: Pasos son simple y claro
- [ ] Dashboard alerts: Mensajes entienden los usuarios finales
- [ ] Pricing: Costo es claro ($X per mes)
- [ ] CTAs: Consistentes en toda la app
- [ ] i18n.ts: Sin "Pacto", SÍ "Desafío"

---

## 🧪 TESTING

### Test 1: Descarga Windows
1. Ir a landing
2. Clickear "Descargar"
3. Detectar Windows
4. ✅ Debe decir "Descargar para Windows" (NO "Rust" ni ".exe")
5. ✅ Pasos NO mencionan "Ed25519", "UAC", "Firewall"

### Test 2: Dashboard Alerts
1. Simular error de conexión
2. ✅ Alerta dice "Sistema temporalmente no disponible" (NO "Swarm")
3. ✅ Mensaje es claro en español simple

### Test 3: Onboarding
1. Usuario nuevo
2. ✅ Step 2 dice "Crea tu primer desafío familiar" (NO "Pacto")
3. ✅ Input de código dice "Código de conexión" (NO "pairing")

### Test 4: Pricing
1. Ir a pricing
2. ✅ Premium dice "$4.99 USD por mes" (claro el periodo)
3. ✅ Sin confusión entre mes/año

---

## 📝 NOTAS PARA DEVELOPERS

1. **NO revertir estos cambios después de merge** — estos son estándares de UX, no bugs
2. **Revisar otros archivos** que podrían tener la misma terminología
3. **Comunicar al equipo**: "Usuario final NO ve tecnología interna"
4. **Testing de A/B**: Considerar test con landing actual vs. new — probablemente aumenta conversión 10-20%

