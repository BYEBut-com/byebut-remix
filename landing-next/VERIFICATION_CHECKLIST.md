# Checklist de Verificación - Fase 1

**Ejecutar en este orden**:

## 1. Type-check

```bash
npm run type-check
```

**Esperado**: ✓ Completa sin errores  
**Timeout**: 45-60 segundos  
**Notas**: Primera compilación puede ser lenta

---

## 2. Linting

```bash
npm run lint
```

**Esperado**: ✓ 0 errores, warnings OK  
**Timeout**: 30 segundos

---

## 3. Unit Tests

```bash
npm run test
```

**Esperado**: ✓ Todos los tests PASS (Button.test, Card.test, Badge.test, useTheme.test)  
**Coverage**: ≥60% en rutas críticas (src/components, src/hooks)  
**Timeout**: 60 segundos

---

## 4. Build

```bash
npm run build
```

**Esperado**: ✓ Build exitoso, sin warnings críticos  
**Timeout**: 2 minutos  
**Notas**: Verifica que Recharts, xterm, d3, dompurify se incluyan correctamente

---

## 5. Dev Server (Manual)

```bash
npm run dev
```

**Pasos**:

1. Esperar a que inicie en puerto 3000
2. Abrir browser: `http://localhost:3000`
3. Navegar a `/ide`

**Verificaciones visuales**:

- [ ] Página carga sin errores en consola
- [ ] Fondo oscuro (#0B0F19) es visible
- [ ] Texto es legible (gris claro)
- [ ] No hay componentes rotos o missing

---

## 6. Component Library (Visual)

```
Ruta: http://localhost:3000/ide/component-library
```

**Verificaciones**:

- [ ] Página carga sin errores
- [ ] Botones renderean (todas las variantes)
- [ ] Tarjetas tienen glassmorphism visible
- [ ] Badges muestran colores correctos
- [ ] Inputs son funcionales
- [ ] Íconos se ven correctamente
- [ ] Moléculas renderean
- [ ] Colores semánticos son visibles
- [ ] Animaciones funcionan (fade-in, pulse, spin)
- [ ] Toggle tema funciona (botón arriba a la derecha)

---

## 7. Theme Toggle (Manual)

**En Component Library**:

1. Click en botón "Tema: dark" (arriba a la derecha)
2. Verificar que tema cambia a light
3. Reload página `F5`
4. Verificar que tema persiste (sigue light)
5. Click nuevamente para volver a dark

**Esperado**:

- [ ] Tema cambia visualmente
- [ ] localStorage se actualiza (`ide-theme`)
- [ ] Persist en reload

---

## 8. Performance (DevTools - Manual)

**Abrir DevTools (F12) → Lighthouse**:

1. Run Lighthouse (Desktop)
2. Check metrics:
   - [ ] First Contentful Paint: < 3s
   - [ ] Largest Contentful Paint: < 5s
   - [ ] Cumulative Layout Shift: < 0.1

**Bundle Size** (DevTools → Network):

- [ ] Initial JS: < 500KB
- [ ] CSS: < 100KB

---

## 9. E2E Tests (Opcional)

```bash
npm run test:e2e
```

**Esperado**: ✓ Cross-browser tests PASS (Chrome, Firefox, Safari)  
**Timeout**: 5 minutos

---

## Resultados Finales

| Check             | Status | Notes     |
| ----------------- | ------ | --------- |
| type-check        | ⬜     | Pendiente |
| lint              | ⬜     | Pendiente |
| test              | ⬜     | Pendiente |
| build             | ⬜     | Pendiente |
| dev server        | ⬜     | Pendiente |
| component library | ⬜     | Pendiente |
| theme toggle      | ⬜     | Pendiente |
| lighthouse        | ⬜     | Opcional  |
| e2e               | ⬜     | Opcional  |

---

## Si algo falla

### Errores comunes:

**Error: "Cannot find module '@/config/design-tokens'"**

- Verificar que archivo existe: `src/config/design-tokens.ts`
- Verificar que tsconfig.json tiene alias: `"@": "src"`

**Error: "cva is not defined"**

- Verificar que `class-variance-authority` está instalado
- Está en package.json ya

**Error: "Lucide React: Icon not found"**

- Verificar que `lucide-react` está instalado (ya está)
- Reemplazar ícono con otro disponible

**Error: "Cannot find module 'xterm'"**

- `npm install xterm` aún en progreso
- Esperar 2-3 minutos más

**TypeScript timeout**

- Normal en primera compilación
- Reintenta: `npm run type-check`

---

## Rollback si es necesario

```bash
# Revertir todos los cambios de Fase 1
git checkout -- src/config/ src/styles/ src/components/atoms src/components/molecules src/components/organisms src/hooks/useTheme.ts src/app/ide/component-library/
git checkout -- src/app/globals.css
npm uninstall xterm d3 dompurify
npm run type-check
```

---

**Fecha**: 2026-10-13  
**Responsable**: Fase 1 Implementation  
**Próxima revisión**: Después de pasar todos los checks
