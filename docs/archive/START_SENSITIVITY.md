# 🚀 Guía Rápida - Análisis de Sensibilidad

## ⚡ Inicio Rápido (30 segundos)

### Opción 1: Uso Inmediato (Recomendado)

1. Abre `sensitivity-analysis.html` en tu navegador
2. ¡Listo! Comienza a ajustar sliders

### Opción 2: Probar con Tests

1. Abre `test-sensitivity.html`
2. Click en "▶️ Ejecutar Todos los Tests"
3. Verifica que todos pasen ✅

### Opción 3: Ver Ejemplo Integrado

1. Abre `dashboard-with-sensitivity-example.html`
2. Click en "🚀 Abrir Análisis de Sensibilidad"
3. Explora el modal integrado

---

## 📁 Archivos Principales

| Archivo                          | Propósito                 | Cuándo Usar              |
| -------------------------------- | ------------------------- | ------------------------ |
| `sensitivity-analysis.html`      | 🎯 **Usar ESTE primero**  | Análisis standalone      |
| `sensitivity-analysis.js`        | Módulo JavaScript         | Desarrollo/Integración   |
| `sensitivity-integration.js`     | Script de integración     | Integrar a dashboard     |
| `test-sensitivity.html`          | Tests                     | Verificar funcionamiento |
| `SENSITIVITY_ANALYSIS_README.md` | 📚 Documentación completa | Referencia técnica       |
| `SENSITIVITY_MODULE_SUMMARY.md`  | 📊 Resumen ejecutivo      | Overview del proyecto    |

---

## 🎛️ Controles Principales

### Sliders Disponibles

1. **Factor IA** (1.2× - 6×) → Productividad
2. **WACC** (20% - 70%) → Tasa de descuento
3. **Crecimiento** (30% - 250%) → Growth rate
4. **Tarifa Dev** ($30 - $150/h) → Costo por hora
5. **Deuda Técnica** (0% - 40%) → Depreciación
6. **Múltiplo Salida** (4× - 20×) → Exit multiple
7. **Revenue Base** ($100K - $1M) → Año 1
8. **Margen Operativo** (5% - 50%) → Profitabilidad

### Escenarios Rápidos

- 📊 **Caso Base** → Parámetros realistas
- 🚀 **Mejor Caso** → Optimista
- ⚠️ **Peor Caso** → Conservador
- 🛡️ **Conservador** → Prudente

---

## 📊 Qué Observar

### Tarjetas de Valoración

- **RCN** → Costo de reposición
- **DCF** → Flujo descontado
- **Total** → Promedio ponderado
- **Rango** → Min - Max

### Gráficos

- **Tornado** → Sensibilidad de parámetros
- **Matriz** → Impacto visual
- **Tabla** → Comparación escenarios

### Indicadores

- **Cambios %** → ↑ positivo, ↓ negativo
- **Confianza** → 🟢 Alta, 🟡 Media, 🔴 Baja

---

## 💡 Tips de Uso

### Para Presentaciones

1. Carga "Caso Base"
2. Muestra valoración actual
3. Ajusta sliders en vivo según preguntas
4. Exporta resultados (botón 📥)

### Para Análisis

1. Prueba los 4 escenarios
2. Observa Tornado Chart (drivers clave)
3. Ajusta parámetros manualmente
4. Exporta CSV para Excel

### Para Decisiones

1. Define tu escenario actual
2. Cambia 1 parámetro a la vez
3. Observa impacto en Total
4. Prioriza iniciativas con mayor ROI

---

## ❓ Troubleshooting Express

| Problema             | Solución                     |
| -------------------- | ---------------------------- |
| Página en blanco     | Ctrl+F5 (hard refresh)       |
| Sliders no responden | Verifica Chart.js en consola |
| Valores extraños     | Click "🔄 Reset"             |
| Modal no cierra      | Refresca página              |

---

## 📞 Necesitas Ayuda?

1. **Documentación completa**: Lee `SENSITIVITY_ANALYSIS_README.md`
2. **Resumen ejecutivo**: Lee `SENSITIVITY_MODULE_SUMMARY.md`
3. **Tests**: Ejecuta `test-sensitivity.html`

---

## ✅ Checklist de Verificación

- [ ] Abrí `sensitivity-analysis.html` → Funciona ✅
- [ ] Moví un slider → Valores actualizan ✅
- [ ] Cambié de escenario → Parámetros cambian ✅
- [ ] Vi Tornado Chart → Se renderiza ✅
- [ ] Click 📥 Exportar → Opciones aparecen ✅
- [ ] Todo funciona → ¡Listo para usar! 🎉

---

**Última actualización**: 29 de Diciembre, 2026  
**Versión**: 1.0.0  
**Estado**: ✅ Listo para producción
