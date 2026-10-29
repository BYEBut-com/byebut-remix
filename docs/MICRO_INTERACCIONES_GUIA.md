# Guía de Micro-Interacciones: ByeBut Familia & Empresas

## Resumen Ejecutivo

Las micro-interacciones son **cambios sutiles pero potentes** que hacen que la UX se sienta **responsiva, confiable y delightful**.

Implementadas en todos los landings (Familia, Empresas, Escuelas) siguiendo patrones de:

- **Feedback visual** (errores, éxito)
- **Animaciones suaves** (transiciones, entrances)
- **Accesibilidad** (prefers-reduced-motion)
- **Rendimiento** (60fps, GPU-acelerado)

---

## 1. CATEGORÍAS DE MICRO-INTERACCIONES

### A. BOTONES & CTAs

#### Shimmer Effect (Hover)

- **Qué**: Destello de luz que cruza el botón
- **Por qué**: Atrae atención, sugiere "interactividad"
- **Dónde**: Todos los botones primarios (CTA, "Probar Gratis", etc.)
- **Código**:

````css
@keyframes shimmer {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(100%);
  }
}

```text
#### Scale Effect (Hover + Active)

- **Qué**: El botón crece ligeramente en hover (1.03x), se encoge en click (0.95x)
- **Por qué**: Feedback físico, sugiere "presionabilidad"
- **Dónde**: Todos los botones
- **Código**: `hover:scale-[1.03] active:scale-95`

#### Shadow Intensification

- **Qué**: Sombra crece al hacer hover
- **Por qué**: Crea profundidad, sensación de "levantarse"
- **Código**: `shadow-xl shadow-teal-500/25 hover:shadow-teal-500/40`

---

### B. FORMULARIOS

#### Validación en Tiempo Real (Sin Spam de Errores)

- **Qué**: Errores solo aparecen después de que el usuario "abandona" el campo (onBlur)
- **Por qué**: No frustra al usuario mientras escribe
- **Implementación**: Campo `touched` en estado

```tsx
const [touched, setTouched] = useState<Record<string, boolean>>({});

// Mostrar error solo si: touched && error
{
  touched.email && errors.email && <p className="error">{errors.email}</p>;
}

```text
#### Success Indicators (Checkmark Verde)

- **Qué**: Checkmark de validación aparece cuando campo es válido
- **Por qué**: Feedback positivo, reducción de ansiedad
- **Animación**: `success-bounce` (0.5s)

```tsx
{
  !errors.email && form.email && <CheckCircle2 className="text-emerald-400" />;
}

```text
#### Error Shake Animation

- **Qué**: Campo se "sacude" ligeramente en error
- **Por qué**: Feedback emocional de "algo no está bien"
- **Código**:

```css
@keyframes shake {
  0%,
  100% {
    transform: translateX(0);
  }
  25% {
    transform: translateX(-5px);
  }
  75% {
    transform: translateX(5px);
  }
}

```text
#### Focus Glow

- **Qué**: Input obtiene "aura" azul al focuser
- **Por qué**: Claridad visual de qué campo está activo
- **Código**: `focus:ring-1 focus:ring-blue-500/30`

---

### C. TESTIMONIOS & CARDS

#### Slide-In Animation

- **Qué**: Cards aparecen deslizándose desde arriba/lateral
- **Por qué**: Menos "abrupto" que aparecer instantáneamente
- **Duración**: 0.3-0.5s
- **Código**: Usar en `animate-fadeIn` de Tailwind

#### Card Lift on Hover

- **Qué**: Card se eleva 4px en hover
- **Por qué**: Sugiere interactividad, "se puede clickear"
- **Código**: `hover:shadow-xl hover:shadow-blue-500/10`

#### Gradual Star Reveal

- **Qué**: Estrellas de rating "brillan" una por una
- **Por qué**: Atrae atención, es más memorable
- **Implementación**: Usar `stagger` delay en cada star

---

### D. MODALES & SUCCESS MESSAGES

#### Success Checkmark Bounce

- **Qué**: Checkmark "salta" en el centro de un círculo
- **Por qué**: Celebración clara del éxito
- **Animación**:

```css
@keyframes success-bounce {
  0% {
    transform: scale(0.5);
    opacity: 0;
  }
  50% {
    transform: scale(1.1);
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

```text
#### Modal Scale-Up

- **Qué**: Modal crece desde 0.95x a 1x
- **Por qué**: Más suave que aparecer a escala completa
- **Duración**: 0.2-0.3s

#### Toast Slide-In (Bottom)

- **Qué**: Notificaciones suben desde la parte inferior
- **Por qué**: No interrumpen contenido superior
- **Código**:

```css
@keyframes toast-slide-in {
  from {
    transform: translateY(100px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

```text
---

### E. LOADING STATES

#### Skeleton Shimmer

- **Qué**: Placeholders "brillan" mientras cargan
- **Por qué**: Reduce percepción de tiempo de carga
- **Código**: `skeleton-loading` class

#### Spinner Rotation

- **Qué**: Icono gira continuamente
- **Por qué**: Indica "algo está pasando"
- **Duración**: 1s linear infinite

---

## 2. PRINCIPIOS DE IMPLEMENTACIÓN

### A. TIMING (Velocidad)

```Fast (150ms):        Hover, focus states
Normal (300ms):      Card transitions, fade-ins
Slow (500ms):        Success animations, modal opens

```text
**Regla**: Más rápido para acciones del usuario, más lento para confirmaciones.

### B. EASING (Curva de Animación)

```ease-out:   Para salidas (botón presionado)
ease-in-out: Para transiciones suaves
cubic-bezier(0.34, 1.56, 0.64, 1): Para "bounce" (divertido)

```text
### C. ACCESIBILIDAD: `prefers-reduced-motion`

```css
@media (prefers-reduced-motion: reduce) {

  * {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}

```text
**Esto respeta** cuando el usuario tiene "Reducir Movimiento" activado en SO.

---

## 3. IMPLEMENTACIÓN CHECKLIST

###
- [ ] **Hover State**: ¿Cambia algo visuall cuando pasar mouse?
- [ ] **Active State**: ¿Se ve diferente al presionar?
- [ ] **Focus State**: ¿Accesible via teclado con indicador?
- [ ] **Error State**: ¿Feedback claro de error?
- [ ] **Success State**: ¿Confirmación positiva?
- [ ] **Loading State**: ¿Se ve que algo está pasando?
- [ ] **Timing**: ¿Es la velocidad apropiada (150-500ms)?
- [ ] **Accessibility**: ¿Respeta `prefers-reduced-motion`?

---

## 4. EJEMPLOS POR LANDING

### FamilyLanding.tsx

```tsx
// Hero CTA Button
<button
  onClick={onTryFamily}
  className="
    group flex items-center justify-center gap-3 px-8 py-4
    bg-gradient-to-r from-teal-500 to-emerald-500
    hover:from-teal-600 hover:to-emerald-600
    hover:scale-[1.03]     // Hover scale
    active:scale-95        // Active press
    shadow-teal-500/25
    hover:shadow-teal-500/40 // Shadow intensify
    transition-all duration-200 cursor-pointer
    border border-teal-400/30 relative overflow-hidden
  "
>
  {/* Shimmer effect */}
  <div
    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent
    -translate-x-full group-hover:translate-x-full
    transition-transform duration-700"
  />
  <PlayCircle className="w-5 h-5" />
  Probar Gratis Ahora
  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
</button>

```text
### CorporateContactForm.tsx

```tsx
// Form Input with Real-time Validation
<input
  type="email"
  value={form.email}
  onChange={(e) => setForm({ ...form, email: e.target.value })}
  onBlur={() => handleBlur('email')} // Solo mostrar error al abandonar
  className={`
    ${field}
    ${touched.email && errors.email ? errorClass : ''}
    ${touched.email && !errors.email && form.email ? successClass : ''}
  `}
/>;
{
  touched.email && errors.email && (
    <AlertCircle className="absolute right-3 top-3.5 w-4 h-4 text-red-400" />
  );
}
{
  touched.email && !errors.email && form.email && (
    <CheckCircle2 className="absolute right-3 top-3.5 w-4 h-4 text-emerald-400" />
  );
}

```text
### FamilyTestimonials.tsx

```tsx
// Testimonial Cards with Stagger Animation
{
  testimonials.map((testimonial, idx) => (
    <div
      key={testimonial.name}
      className="rounded-2xl p-7 ... hover:border-teal-500/50 transition-all"
      style={{
        animation: `slide-up 0.5s ease-out ${idx * 0.1}s both`,
      }}
    >
      {/* Card content */}
    </div>
  ));
}

```text
---

## 5. GUÍA DE PERFORMANCE

### DO ✅

- Usar CSS animations (más rápido que JS)
- GPU-accelerated properties: `transform`, `opacity`
- Mantener 60 FPS (16.67ms por frame)
- Usar `will-change` para animaciones que se repiten

### DON'T ❌

- Animar `width`, `height`, `left`, `top` (causa layout thrashing)
- Animaciones de más de 1s sin razón clara
- Más de 3 animaciones simultáneas en viewport
- Animaciones que no respetan `prefers-reduced-motion`

---

## 6. TESTING MICRO-INTERACCIONES

### Manual Testing Checklist

```[ ] ¿El botón se escala al hover? ✓ (1.03x)
[ ] ¿La sombra intensifica? ✓ (shadow-xl)
[ ] ¿Shimmer cruza en 700ms? ✓ (smooth)
[ ] ¿El error aparece solo después de onBlur? ✓
[ ] ¿Success checkmark aparece en 500ms? ✓
[ ] ¿Modal abre en 300ms? ✓
[ ] ¿Respeta prefers-reduced-motion? ✓

```text
### Automated Testing (Cypress)

```javascript
cy.get('button').trigger('mouseenter').should('have.class', 'scale-[1.03]');

cy.get('input[type="email"]')
  .type('invalid')
  .trigger('blur')
  .parent()
  .should('have.class', 'border-red-500');

```text
---

## 7. MEJORA CONTINUA

### Métricas a Monitorear

- **Interaction to Paint (INP)**: Latencia de respuesta <200ms
- **Animation FPS**: Mantener 60 FPS (0 dropped frames)
- **User Satisfaction**: Post-submit "¿Fue fácil?" (thumbs up/down)

### A/B Testing Ideas

1. **Button Timing**: ¿250ms vs 500ms shimmer más atractivo?
2. **Error Messages**: ¿Inline vs toast notification?
3. **Success Animation**: ¿Bounce vs slide?
4. **Loading Skeleton**: ¿Shimmer vs dots?

---

## RESUMEN

Las micro-interacciones en ByeBut **no son decoración**, son **comunicación clara** de:

- ✅ "Tu entrada fue válida"
- ❌ "Algo está mal"
- ⏳ "Espera, algo está pasando"
- ✨ "¡Lo hiciste!"

Cada animación, cada feedback, está diseñado para **reducir fricción** y **aumentar confianza** en el usuario.
````
