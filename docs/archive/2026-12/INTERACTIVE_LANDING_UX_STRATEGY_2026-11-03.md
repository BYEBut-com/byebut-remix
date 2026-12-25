> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Plan Estratégico UI/UX Innovador - Landing Page Interactiva

**Fecha**: 2026-11-03
**Generado por**: ByeBut Excellence Orchestrator + LLM Analysis
**Referencias**: Pinky UI, Karl Koch, Purist, Plnty

---

## 1. ANÁLISIS DE HERRAMIENTAS DE DISEÑO 2026

### 1.1 Patrones de Micro-Interacciones Identificados

**De Pinky UI**:

- **Hover Expand Navigation**: Menús que expanden espacio para contexto mientras vecinos ceden espacio
- **Mega Menus**: Superficies contextuales abren al lado del trigger
- **Feedback Rail**: Confirmaciones se despliegan desde la navegación

**De Karl Koch (Unfurling Interfaces)**:

- **Regla**: Una superficie debe desplegarse desde el borde/control que la causó
- **Tipos**: Feedback rail, anchored menu, card detail
- **Aplicación**: Menús, paneles de acción, confirmaciones inline, detalles de cards

**De Purist Design Library**:

- **Morphing Nav**: Solo el item activo lleva su label, una pill se desliza entre items
- **Card Tilt**: Card se inclina hacia el pointer con glare
- **Menu Morph**: El botón se convierte en el menú que abre
- **Sliding Tabs**: El highlight se desliza a cualquier tab que picks
- **Text Swap**: Un glyph se disuelve en otro en el mismo slot

**De Plnty (Canvas Interactivo)**:

- **Hover Oval**: Cursor entra en un óvalo alrededor de letras, cambiando símbolos
- **Physics-based**: Cursor tiene física propia (inclinación con velocidad horizontal)
- **Sequential Animation**: Cada letra espera hasta 70ms antes de cambiar

---

## 2. PLAN DE IMPLEMENTACIÓN EN 3 FASES

### FASE 1: Header Innovador con Menús Desplegables (3 días)

**Objetivo**: Reemplazar header blanco con menús desplegables al hover

**Componentes**:

1. **UnfoldingHeader** - Header con menús que se despliegan desde el trigger
2. **MegaMenu** - Menú contextual con grid de opciones
3. **HoverExpandNav** - Navegación que expande al hover
4. **BlogMenu** - Menú dedicado para blog

**Implementación**:

```typescript
// UnfoldingHeader con framer-motion
import { motion, AnimatePresence } from 'framer-motion';

const UnfoldingHeader = () => {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  return (
    <header className="fixed top-0 w-full z-50 bg-gradient-to-r from-slate-900 to-slate-800">
      <nav className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <div className="text-2xl font-bold text-white">ByeBut</div>

          {/* Navigation with hover expand */}
          <div className="flex gap-1">
            {menuItems.map((item) => (
              <div
                key={item.id}
                onMouseEnter={() => setActiveMenu(item.id)}
                onMouseLeave={() => setActiveMenu(null)}
                className="relative"
              >
                <motion.button
                  className="px-4 py-2 text-white hover:text-emerald-400 transition-colors"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  {item.label}
                </motion.button>

                <AnimatePresence>
                  {activeMenu === item.id && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="absolute top-full left-0 mt-2 bg-slate-800 rounded-lg shadow-xl p-4 min-w-[300px]"
                    >
                      <MegaMenu items={item.submenu} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </div>
      </nav>
    </header>
  );
};
```

**Menús Desplegables**:

- **Productos**: Familias, Empresas, Escuelas, Gobierno, Healthcare
- **Blog**: Artículos, Casos de Uso, Innovación, ESG
- **Ecosistema**: Blockchain, Marketplace, NFT, CO2, Wellness
- **Recursos**: Documentación, API, Community, Support

---

### FASE 2: Micro-Interacciones Innovadoras (5 días)

**Objetivo**: Implementar micro-interacciones contextuales (hover, scroll, wheel, position)

**Componentes**:

1. **HoverCardTilt** - Cards que se inclinan hacia el pointer
2. **ScrollReveal** - Secciones que se revelan al scroll
3. **WheelPhysics** - Scroll con física suave
4. **CursorReactive** - Elementos que reaccionan a posición del cursor
5. **MorphingButton** - Botones que se transforman en menús

**Implementación - HoverCardTilt**:

```typescript
import { motion, useMotionValue, useTransform } from 'framer-motion';

const HoverCardTilt = ({ children }: { children: React.ReactNode }) => {
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotateX = useTransform(y, [-100, 100], [30, -30]);
  const rotateY = useTransform(x, [-100, 100], [-30, 30]);

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    x.set(e.clientX - rect.left - rect.width / 2);
    y.set(e.clientY - rect.top - rect.height / 2);
  };

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => { x.set(0); y.set(0); }}
      style={{
        rotateX,
        rotateY,
        transformStyle: 'preserve-3d',
      }}
      className="relative"
    >
      {children}
    </motion.div>
  );
};
```

**Implementación - ScrollReveal**:

```typescript
import { motion, useScroll, useTransform } from 'framer-motion';

const ScrollReveal = ({ children }: { children: React.ReactNode }) => {
  const { scrollYProgress } = useScroll();
  const opacity = useTransform(scrollYProgress, [0, 0.2], [0, 1]);
  const y = useTransform(scrollYProgress, [0, 0.2], [50, 0]);

  return (
    <motion.div
      style={{ opacity, y }}
      className="min-h-screen"
    >
      {children}
    </motion.div>
  );
};
```

**Implementación - MorphingButton**:

```typescript
const MorphingButton = ({ label, menu }: { label: string; menu: string[] }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <motion.button
      onClick={() => setIsOpen(!isOpen)}
      className="relative bg-emerald-500 text-white px-6 py-3 rounded-lg"
      layout
      transition={{ duration: 0.3, ease: 'easeInOut' }}
    >
      <AnimatePresence mode="wait">
        {!isOpen ? (
          <motion.span
            key="label"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {label}
          </motion.span>
        ) : (
          <motion.div
            key="menu"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="flex flex-col gap-2"
          >
            {menu.map((item) => (
              <button key={item} className="hover:bg-emerald-600 px-4 py-2 rounded">
                {item}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.button>
  );
};
```

---

### FASE 3: Interface Interactiva Ajustable (4 días)

**Objetivo**: Dashboard ajustable y adaptable con UX intuitiva

**Componentes**:

1. **AdaptiveGrid** - Grid que se ajusta al tamaño de pantalla
2. **FluidCards** - Cards que crecen al recibir contenido
3. **SlidingTabs** - Tabs con highlight deslizante
4. **InteractivePanels** - Paneles que se pueden reorganizar
5. **ThemeSwitcher** - Switch de tema con micro-interacción

**Implementación - SlidingTabs**:

```typescript
const SlidingTabs = ({ tabs }: { tabs: string[] }) => {
  const [activeTab, setActiveTab] = useState(0);
  const [tabRects, setTabRects] = useState<DOMRect[]>([]);

  useEffect(() => {
    const elements = document.querySelectorAll('[data-tab]');
    setTabRects(Array.from(elements).map(el => el.getBoundingClientRect()));
  }, [tabs]);

  return (
    <div className="relative">
      <motion.div
        className="absolute bottom-0 h-0.5 bg-emerald-500"
        initial={false}
        animate={{
          left: tabRects[activeTab]?.left || 0,
          width: tabRects[activeTab]?.width || 0,
        }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      />
      {tabs.map((tab, i) => (
        <button
          key={tab}
          data-tab
          onClick={() => setActiveTab(i)}
          className={`px-6 py-3 ${activeTab === i ? 'text-emerald-500' : 'text-slate-400'}`}
        >
          {tab}
        </button>
      ))}
    </div>
  );
};
```

**Implementación - FluidCards**:

```typescript
const FluidCard = ({ children }: { children: React.ReactNode }) => {
  const [contentSize, setContentSize] = useState({ width: 0, height: 0 });

  return (
    <motion.div
      layout
      animate={{
        width: contentSize.width || 'auto',
        height: contentSize.height || 'auto',
      }}
      transition={{ duration: 0.4, ease: 'easeInOut' }}
      className="bg-slate-800 rounded-lg p-6"
    >
      <motion.div
        onLayout={(e) => setContentSize(e.nativeEvent.layout)}
      >
        {children}
      </motion.div>
    </motion.div>
  );
};
```

---

## 3. ARQUITECTURA DE COMPONENTES REUTILIZABLES

### 3.1 Estructura de Carpetas

```
landing-next/src/
├── components/
│   ├── interactive/
│   │   ├── UnfoldingHeader.tsx
│   │   ├── MegaMenu.tsx
│   │   ├── HoverCardTilt.tsx
│   │   ├── ScrollReveal.tsx
│   │   ├── MorphingButton.tsx
│   │   ├── SlidingTabs.tsx
│   │   ├── FluidCard.tsx
│   │   └── CursorReactive.tsx
│   ├── blog/
│   │   ├── BlogMenu.tsx
│   │   ├── BlogCard.tsx
│   │   └── BlogList.tsx
│   └── dashboard/
│       ├── AdaptiveGrid.tsx
│       ├── InteractivePanel.tsx
│       └── ThemeSwitcher.tsx
```

### 3.2 Hooks Personalizados

```typescript
// hooks/useScrollReveal.ts
export const useScrollReveal = () => {
  const { scrollYProgress } = useScroll();
  const visible = useTransform(scrollYProgress, [0, 0.2], [0, 1]);
  return visible;
};

// hooks/useCursorPhysics.ts
export const useCursorPhysics = () => {
  const cursor = useMotionValue({ x: 0, y: 0 });
  const velocity = useMotionValue({ x: 0, y: 0 });

  // Physics-based cursor movement
  const updateCursor = (x: number, y: number) => {
    cursor.set({ x, y });
    // Calculate velocity for tilt effect
  };

  return { cursor, velocity, updateCursor };
};
```

---

## 4. INTEGRACIÓN CON LANDING PAGE ACTUAL

### 4.1 Modificación de LandingPageClient

```typescript
// LandingPageClient.tsx con micro-interacciones
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { ScrollReveal } from '@/components/interactive/ScrollReveal';
import { HoverCardTilt } from '@/components/interactive/HoverCardTilt';

export default function LandingPageClient() {
  return (
    <div className="min-h-screen bg-slate-900">
      <UnfoldingHeader />

      <ScrollReveal>
        <HeroPremium />
      </ScrollReveal>

      <ScrollReveal>
        <HoverCardTilt>
          <SegmentSelector />
        </HoverCardTilt>
      </ScrollReveal>

      {/* Rest of sections with micro-interactions */}
    </div>
  );
}
```

---

## 5. HERRAMIENTAS RECOMENDADAS

**Librerías**:

- **framer-motion**: Animaciones fluidas y micro-interacciones
- **@radix-ui/react-accordion**: Accesible accordions
- **@radix-ui/react-dropdown-menu**: Menús desplegables accesibles
- **clsx/tailwind-merge**: Manejo de clases condicionales
- **lenis**: Scroll suave con física

**Patrones a seguir**:

- **Unfurling surfaces**: Desplegar desde el trigger (Karl Koch)
- **Contextual menus**: Menús que se abren al lado del trigger (Pinky UI)
- **Morphing transforms**: Botones que se transforman en menús (Purist)
- **Physics-based**: Animaciones con física suave (Plnty)

---

## 6. PRÓXIMOS PASOS

1. **Instalar dependencias**: `npm install framer-motion lenis`
2. **Crear componente UnfoldingHeader**: Reemplazar header blanco
3. **Implementar MegaMenu**: Grid de opciones por categoría
4. **Agregar BlogMenu**: Menú dedicado para blog
5. **Implementar micro-interacciones**: HoverCardTilt, ScrollReveal, MorphingButton
6. **Testing**: Validar accesibilidad y performance
7. **Iteración**: Ajustar según feedback del usuario

**Tiempo estimado**: 12 días (3 + 5 + 4 días)

---

**Conclusión**: Implementar micro-interacciones innovadoras basadas en herramientas de diseño 2026 (Pinky UI, Karl Koch, Purist, Plnty) transformará la landing page en una experiencia interactiva única, con header colorido, menús desplegables al hover, blog dedicado, y UX intuitiva similar a dashboards pero más simple.
