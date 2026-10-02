# Specification: IDE Predictions Panel Integration

**Status**: IN PROGRESS  
**Owner**: Devin & Rust Sidecar Autonomous Agent  
**Date**: 2026-09-27  

---

## GOAL

Integrar el panel de predicciones en IDEDashboard.tsx para exponer los 7 motores de predicción Rust.

---

## WHAT'S DONE

✅ types.ts created (300+ lines)  
✅ rust-sidecar-api.ts created (8 functions)  
✅ PredictionsPanel.tsx created (600+ lines, 7 tabs)  

---

## WHAT'S MISSING

❌ Botón de Predictions en sidebar (línea ~907-908)  
❌ Render de PredictionsPanel en sidebar (antes de resize handle)

---

## PREDICTIVE ANALYSIS (Rust Sidecar)

### Input

- File: `landing-next/src/components/ide/IDEDashboard.tsx`
- Task: Add Predictions button and render

### Predicted Solution

1. **Predicted Change 1**: Agregar botón antes de `</nav>` (línea ~907)
2. **Predicted Change 2**: Agregar render antes de `{/* Sidebar resize handle */}` (línea ~1110)
3. **Risk Level**: LOW (solo inserciones de texto)
4. **Estimated Files Changed**: 1
5. **Estimated Lines Added**: ~30

### Confidence: 95%

---

## ACTION REQUIRED

1. Agregar botón en sidebar (antes de `</nav>`)
2. Agregar render en sidebar (antes de resize handle)
3. Verificar que compile sin errores

---

## PREDICTED OUTCOME

✅ Button appears in sidebar  
✅ Panel opens when clicked  
✅ All 7 tabs functional  
✅ Type-check passes  

---

**Next**: Execute predictive changes and verify.
