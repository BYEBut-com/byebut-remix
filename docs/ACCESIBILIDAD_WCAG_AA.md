# Guía de Accesibilidad WCAG 2.1 AA: ByeBut Familia, Empresas & Escuelas

## Resumen Ejecutivo

**Objetivo**: Cumplir con WCAG 2.1 Level AA para que ByeBut sea accesible para **todos**, sin excepciones.

**Impacto**:

- 🏥 Personas con discapacidades visuales (ciegas, baja visión, daltonismo)
- 👂 Personas con discapacidades auditivas
- ♿ Personas con movilidad limitada (sin mouse, solo teclado)
- 🧠 Personas con discapacidades cognitivas (TDAH, dislexia, autismo)
- 📱 Usuarios en conexiones lentas o dispositivos antiguos

**Estándar**: [WCAG 2.1](<[https://www.w3.org/WAI/WCAG21/quickref/](https://www.w3.org/WAI/WCAG21/quickref/)>) Level AA (el gold standard accesible)

---

## 1. PRINCIPIOS DE WCAG 2.1

### P - **Perceptible**

- Contenido debe ser **visible/audible** para todos
- Contraste de color suficiente (4.5:1 para texto)
- Imágenes tienen alt text
- Videos tienen captions

### O - **Operable**

- Navegable con **teclado completo**
- Suficiente tiempo para interactuar (no content que desaparece)
- Sin trampas de keyboard (focus no atrapado)
- Clear focus indicators

### U - **Understandable**

- Lenguaje claro y simple
- Etiquetas claras en formularios
- Instrucciones visibles
- Mensajes de error específicos

### R - **Robust**

- Compatible con **lectores de pantalla** (NVDA, JAWS, VoiceOver)
- HTML semántico válido
- ARIA correctamente implementado

---

## 2. IMPLEMENTACIÓN POR COMPONENTE

### A. BOTONES

#### ✅ Correcto

````tsx
<button
  onClick={handleClick}
  className="px-8 py-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-all"
  aria-label="Probar gratis - acceso sin tarjeta de crédito"
>
  Probar Gratis
</button>

```text
#### ❌ Incorrecto

```tsx
<div onClick={handleClick} className="px-8 py-4 bg-blue-600 text-white cursor-pointer">
  Probar Gratis
</div>

```text
#### Checklist

- [ ] Usar `<button>` o `<a>`, no `<div>` con onClick
- [ ] Etiqueta clara visible
- [ ] `aria-label` si la etiqueta es solo icono
- [ ] `:focus` state visible (ring de color de al menos 2px)
- [ ] Contraste mínimo 4.5:1 (texto vs. fondo)
- [ ] Tamaño mínimo 44×44px (touch target)

---

### B. FORMULARIOS


```tsx
<form>
  <div className="mb-4">
    <label htmlFor="email" className="block text-sm font-bold text-gray-700 mb-2">
      Email *
      <span aria-label="requerido" className="text-red-600">
        *
      </span>
    </label>
    <input
      id="email" // CRÍTICO: id debe coincidir con htmlFor
      type="email"
      required
      aria-required="true"
      aria-invalid={errors.email ? 'true' : 'false'}
      aria-describedby={errors.email ? 'email-error' : undefined}
      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
      onChange={handleChange}
      onBlur={handleBlur}
    />
    {errors.email && (
      <span id="email-error" className="text-red-600 text-sm mt-1 block">
        {errors.email}
      </span>
    )}
  </div>
</form>

```text

```tsx
<input type="email" placeholder="Email" />;
{
  errors.email && <span>Error: {errors.email}</span>;
}

```text

- [ ] `<label htmlFor="id">` → `<input id="id" />`
- [ ] `aria-required="true"` en campos obligatorios
- [ ] `aria-invalid="true"` cuando hay error
- [ ] `aria-describedby="error-id"` vincula input a error message
- [ ] Error messages son `<span id="error-id">`, no solo text
- [ ] Focus state visible (ring o borde destacado)
- [ ] Suficiente espacio entre elementos (min 8px)

---

### C. LISTAS Y NAVEGACIÓN


```tsx
<nav aria-label="Navegación principal">
  <ul className="flex gap-4">
    <li>
      <a href="/family" className="focus:ring-2 focus:ring-blue-500 rounded px-2 py-1">
        Para Familias
      </a>
    </li>
    <li>
      <a href="/corporate" className="focus:ring-2 focus:ring-blue-500 rounded px-2 py-1">
        Para Empresas
      </a>
    </li>
  </ul>
</nav>

```text

```tsx
<div className="flex gap-4">
  <span onClick={() => navigate('/family')}>Para Familias</span>
  <span onClick={() => navigate('/corporate')}>Para Empresas</span>
</div>

```text

- [ ] Usar `<nav>`, `<ul>`, `<li>`, `<a>` (HTML semántico)
- [ ] `aria-label="..."` en `<nav>` si hay múltiples
- [ ] Links tienen `:focus` visible
- [ ] Links claramente identificables (no confundir con texto)

---

### D. MODALES Y DIÁLOGOS


```tsx
<div
  role="dialog"
  aria-modal="true"
  aria-labelledby="modal-title"
  aria-describedby="modal-description"
  className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
>
  <div className="bg-white rounded-lg p-6 max-w-lg w-full mx-4">
    <h2 id="modal-title" className="text-xl font-bold mb-2">
      ¿Estás seguro?
    </h2>
    <p id="modal-description" className="text-gray-600 mb-6">
      Esta acción no se puede deshacer.
    </p>
    <div className="flex gap-4">
      <button onClick={onCancel} className="px-4 py-2 bg-gray-200 rounded">
        Cancelar
      </button>
      <button
        onClick={onConfirm}
        className="px-4 py-2 bg-red-600 text-white rounded focus:ring-2 focus:ring-red-500"
      >
        Eliminar
      </button>
    </div>
  </div>
</div>

```text

- [ ] `role="dialog"` o `<dialog>`
- [ ] `aria-modal="true"`
- [ ] `aria-labelledby="modal-title"`
- [ ] `aria-describedby="modal-description"`
- [ ] Focus atrapado dentro del modal (Tab no sale)
- [ ] ESC cierra el modal
- [ ] Fondo semi-transparente no interfiere

---

### E. IMÁGENES Y ICONOS


```tsx
{
  /* Imagen informativa */
}
<img src="/family-happy.jpg" alt="Familia sonriendo alrededor de la mesa con dispositivos" />;

{
  /* Icono que es parte de botón */
}
<button aria-label="Cerrar menú">
  <X className="w-6 h-6" aria-hidden="true" />
</button>;

{
  /* Icono puramente decorativo */
}
<Heart className="w-5 h-5 text-red-500" aria-hidden="true" />;

```text

```tsx
<img src="/family.jpg" />
<button><X className="w-6 h-6" /></button>
<img src="/icon.svg" alt="icon" />

```text

- [ ] `alt=""` para imágenes decorativas
- [ ] `alt="descripción clara"` para imágenes informativas
- [ ] `aria-hidden="true"` para iconos decorativos
- [ ] Alt text describe contenido, no "imagen de..."
- [ ] SVG icons tienen `role="img"` si son informativos

---

### F. HEADINGS (H1, H2, H3...)


```tsx
<h1>Bienestar Digital para Familias</h1>
<section>
  <h2>Los Problemas que Enfrentas</h2>
  <article>
    <h3>Conflicto Diario Garantizado</h3>
  </article>
</section>

```text

```tsx
<h1>Bienestar Digital</h1>
<h3>Los Problemas</h3> {/* Saltó H2 */}
<h2>Conflicto Diario</h2>

```text

- [ ] Solo 1 `<h1>` por página
- [ ] Estructura jerárquica (H1 → H2 → H3, sin saltos)
- [ ] Headings describen sección, no son decorativos
- [ ] No usar heading sizes (font-size) en divs

---

### G. COLORES Y CONTRASTE

#### Ratios Requeridos (WCAG 2.1 AA)

```Text normal:        4.5:1 (mínimo)
Large text (18pt+): 3:1 (mínimo)
UI Components:      3:1 (mínimo)

```text
#### ✅ Correcto (Tailwind examples)

```✓ text-slate-900 on bg-white        = 16.3:1 (excelente)
✓ text-white on bg-blue-600          = 4.54:1 (cumple)
✓ text-slate-600 on bg-slate-100     = 8.7:1 (excelente)

```text

```✗ text-slate-500 on bg-white         = 2.8:1 (no cumple)
✗ text-slate-400 on bg-slate-900     = 2.5:1 (no cumple)

```text
#### Tool para Verificar

- [WebAIM Contrast Checker]([https://webaim.org/resources/contrastchecker/](https://webaim.org/resources/contrastchecker/))
- [Accessible Colors]([https://accessible-colors.com/](https://accessible-colors.com/))


- [ ] Verificar todos los text/background combos
- [ ] Links tienen suficiente contraste vs. texto regular
- [ ] Información NO se transmite solo por color (ej: "error en rojo")
- [ ] Usar colores + iconos/símbolos

---

## 3. KEYBOARD NAVIGATION

### ✅ Requerimientos

```TAB        → Avanza al siguiente elemento interactivo
SHIFT+TAB  → Retrocede al elemento anterior
ENTER      → Activa botones y links
SPACE      → Marca checkboxes, activa buttons
ESC        → Cierra modals, menus
ARROW KEYS → Navega dentro de select, tabs, sliders

```text
### ✅ Implementación

```tsx
// Focus visible
<button
  className="focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded"
>
  Haz clic
</button>

// Focus order (natural HTML order, o usar tabIndex si es necesario)
<input type="email" />      {/* tab order 1 */}
<input type="password" />   {/* tab order 2 */}
<button>Enviar</button>     {/* tab order 3 */}

// Modal focus trap
useEffect(() => {
  const focusable = modal.querySelectorAll(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  modal.addEventListener('keydown', handleKeyDown);
  return () => modal.removeEventListener('keydown', handleKeyDown);
}, [modal]);

```text

- [ ] TAB avanza por todos los elementos interactivos
- [ ] Focus order tiene sentido (visual → lógico)
- [ ] No hay focus trap accidental (ej: modal atrapando focus)
- [ ] Focus indicator es visible (min 2px, contraste 3:1)
- [ ] ESC cierra modals/menus
- [ ] No hay skiplinks o son accesibles

---

## 4. SCREEN READER TESTING

### Cómo Probar

```Windows:  NVDA (gratis) o JAWS ($$$)
macOS:    VoiceOver (integrado, Cmd+F5)
iOS:      VoiceOver (Settings > Accessibility > VoiceOver)
Android:  TalkBack (Settings > Accessibility > TalkBack)

```text
### ✅ Qué Debe Leer un Screen Reader

```Page Title      → "Bienestar Digital para Familias - ByeBut"
H1              → "Heading level 1: Bienestar Digital para Familias"
Button          → "Button: Probar Gratis"
Form Field      → "Edit Text: Email, required"
Error Message   → "Alert: Email inválido"
Link            → "Link: Leer artículo sobre bienestar digital"

```text

- [ ] Probar con NVDA/VoiceOver por 10 minutos
- [ ] Toda información importante es leída
- [ ] No se repite información innecesariamente
- [ ] Imágenes tienen alt text significativo
- [ ] Headings ayudan a navegar documento

---

## 5. GUÍA RÁPIDA DE ARIA ROLES & ATTRIBUTES

### Roles Comunes

```tsx
<nav>              {/* Navigation */}
<article>          {/* Main content */}
<aside>            {/* Sidebar/complementary */}
<form>             {/* Form */}
<section>          {/* Generic section */}
<header>           {/* Page header */}
<footer>           {/* Page footer */}
<main>             {/* Main content (solo 1 por página) */}

```text
### ARIA Attributes

```tsx
aria-label="..."           {/* Label para elemento */}
aria-labelledby="id"       {/* Vincula elemento a otro que lo labela */}
aria-describedby="id"      {/* Descripción adicional */}
aria-hidden="true"         {/* Oculta para screen readers */}
aria-expanded="true"       {/* Expandible está abierto/cerrado */}
aria-current="page"        {/* Link actual */}
aria-disabled="true"       {/* Elemento deshabilitado */}
aria-required="true"       {/* Campo obligatorio */}
aria-invalid="true"        {/* Campo con error */}
aria-live="polite"         {/* Regiones que actualizan */}
role="alertdialog"         {/* Diálogo de alerta crítica */}

```text
---

## 6. CHECKLIST FINAL (WCAG 2.1 AA)

### Perceivable

- [ ] Contraste texto/fondo: 4.5:1 mínimo
- [ ] Large text (18pt+): 3:1 mínimo
- [ ] Imágenes tienen alt text
- [ ] Videos tienen captions
- [ ] Información no se comunica solo por color

### Operable

- [ ] Navegable completamente por teclado
- [ ] Focus order tiene sentido
- [ ] Focus indicator es visible
- [ ] No hay trampas de keyboard
- [ ] Links y botones son >44×44px
- [ ] No hay content que parpadea >3 veces/seg

### Understandable

- [ ] Lenguaje claro (8º grado nivel lectura)
- [ ] Formularios tienen labels asociadas
- [ ] Mensajes de error específicos
- [ ] Instrucciones claras
- [ ] Headings estructurados

### Robust

- [ ] HTML válido (W3C validator)
- [ ] ARIA correctamente implementado
- [ ] Compatible con lectores de pantalla
- [ ] Responsive en todos los tamaños
- [ ] Funciona sin JavaScript (progressive enhancement)

---

## 7. TESTING TOOLS

### Automated

- [axe DevTools]([https://www.deque.com/axe/devtools/](https://www.deque.com/axe/devtools/)) (Chrome/Firefox extension)
- [WAVE]([https://wave.webaim.org/](https://wave.webaim.org/)) (Web accessibility evaluation tool)
- [Lighthouse]([https://developers.google.com/web/tools/lighthouse](https://developers.google.com/web/tools/lighthouse)) (Chrome DevTools)
- [W3C Validator]([https://validator.w3.org/](https://validator.w3.org/))

### Manual

- Keyboard navigation (TAB, ENTER, ESC)
- Screen reader testing (NVDA, VoiceOver)
- Color contrast checker
- Zoom to 200% (mobile viewport)

### Continuous

```bash
# Install in CI/CD

npm install --save-dev @axe-core/react

# Run in tests

describe('Accessibility', () => {
  it('should not have accessibility violations', async () => {
    const { container } = render(<MyComponent />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});

```text
---

## 8. RECURSOS

- [WCAG 2.1 Quick Reference]([https://www.w3.org/WAI/WCAG21/quickref/](https://www.w3.org/WAI/WCAG21/quickref/))
- [MDN Accessibility]([https://developer.mozilla.org/en-US/docs/Web/Accessibility](https://developer.mozilla.org/en-US/docs/Web/Accessibility))
- [WebAIM]([https://webaim.org/](https://webaim.org/))
- [A11y Checklist]([https://www.a11yproject.com/checklist/](https://www.a11yproject.com/checklist/))
- [Deque University]([https://dequeuniversity.com/](https://dequeuniversity.com/))

---

## RESUMEN

Accesibilidad NO es una feature, es un **derecho fundamental**.

Implementar WCAG 2.1 AA significa que ByeBut es usable por:

- ✓ Personas ciegas (screen readers)
- ✓ Personas sordas (captions, alt text)
- ✓ Personas con movilidad limitada (keyboard navigation)
- ✓ Personas con discapacidades cognitivas (lenguaje claro)
- ✓ Todos, en conexiones lentas o dispositivos antiguos

**Meta**: 0 accessibility violations en todos los landings (Family, Corporate, School).
````
