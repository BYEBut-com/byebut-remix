# 🔴 GAPS CRÍTICOS IDENTIFICADOS - Acciones Específicas

**Fecha:** 24 de Agosto, 2026  
**Prioridad:** ALTA  
**Tiempo de Resolución:** ~2 horas

---

## GAP #1: REFERENCIA ROTA EN README.md (5 minutos)

### 📍 Ubicación Exacta
```
ARCHIVO: README.md (raíz del proyecto)
LÍNEA: 60
CONTEXTO: Sección "Product/Marketing" → "Component Cheatsheet"
```

### ❌ Problema Actual
```markdown
**📊 Product/Marketing:**
- Overview: [Component Cheatsheet](docs/analysis/00-component-cheatsheet.md)
- Positioning: [vs Competencia](docs/analysis/POSICIONAMIENTO_VS_COMPETENCIA.md)
```

### ✅ Debe Cambiar A
```markdown
**📊 Product/Marketing:**
- Overview: [Component Cheatsheet](docs/archive/00-component-cheatsheet-legacy.md)
- Positioning: [vs Competencia](docs/analysis/POSICIONAMIENTO_VS_COMPETENCIA.md)
```

### 🔍 Verificación
```bash
# Verificar que el archivo existe en la nueva ubicación:
ls -la docs/archive/00-component-cheatsheet-legacy.md
# ✅ Debería existir

# Verificar que NO existe en la vieja ubicación:
ls -la docs/analysis/00-component-cheatsheet.md
# ❌ Debería NO existir
```

### 🎯 Comando para Ejecutar
```bash
# Opción 1: Manual - abrir README.md en editor y cambiar línea 60
sed -i 's|docs/analysis/00-component-cheatsheet.md|docs/archive/00-component-cheatsheet-legacy.md|g' README.md

# Opción 2: Verificación
grep -n "00-component-cheatsheet" README.md
# Debe mostrar una sola línea con docs/archive/
```

### 📋 Checklist
- [ ] Abrir README.md
- [ ] Buscar: `docs/analysis/00-component-cheatsheet.md`
- [ ] Reemplazar por: `docs/archive/00-component-cheatsheet-legacy.md`
- [ ] Verificar en navegador que el link funciona
- [ ] Commit: `fix: update component-cheatsheet reference to archive`

---

## GAP #2: public/index.html NO DEBERÍA EXISTIR (5-10 minutos)

### 📍 Ubicación Exacta
```
ARCHIVO: public/index.html
TIPO: Build artifact de Next.js (incorrectamente ubicado)
CONTEXTO: Debería estar en landing-next/out/ o ser eliminado
```

### ❓ Preguntas de Verificación

**1. ¿Qué es este archivo?**
```bash
head -20 public/index.html
# Resultado esperado: HTML generado por Next.js con _next/static/chunks/
```

**2. ¿Es necesario?**
```bash
# Verificar si es un build de Next.js
grep -l "_next/static" public/index.html
# Si existe: es build artifact, probablemente no necesario

# Verificar si en landing-next hay algo similar
ls -la landing-next/out/
ls -la landing-next/.next/
```

**3. ¿De dónde vino?**
```bash
# Buscar referencias a public/index.html
git log --all --oneline -- public/index.html | head -5
git show <commit>:public/index.html | head -20
```

### ✅ Plan de Acción

**Opción A: ES BUILD ARTIFACT (Recomendado)**
```bash
# Eliminar - no debería estar en control de versiones
rm public/index.html

# Verificar que landing-next tiene su propio out/
ls landing-next/out/ 2>/dev/null || echo "No out/ directory"

# Actualizar .gitignore si es necesario
echo "public/index.html" >> .gitignore
```

**Opción B: ES NECESARIO PARA ALGO**
```bash
# Si es necesario, documentar por qué
echo "# public/index.html es necesario para:" >> docs/PUBLIC_INDEX_HTML_README.md
echo "# Razón: [descripción]" >> docs/PUBLIC_INDEX_HTML_README.md

# Mover a ubicación apropiada o renombrar
mv public/index.html public/index.html.archive
```

**Opción C: MIGRAR A landing-next**
```bash
# Si es importante para landing-next
cp public/index.html landing-next/public/index.html
rm public/index.html
```

### 📋 Verificación Recomendada
```bash
# 1. Revisar el contenido del archivo
file public/index.html
wc -l public/index.html

# 2. Verificar si está en .gitignore
grep -i "public" .gitignore

# 3. Verificar referencias en código
grep -r "public/index.html" --include="*.json" --include="*.ts" --include="*.js"

# 4. Preguntar al equipo sobre su propósito
git log -p --all -S "public/index.html" | head -100
```

### 🎯 Decisión Recomendada
**ELIMINAR** - Parece ser un build artifact de Next.js que no debería estar versionado

### 📋 Checklist
- [ ] Determinar por qué existe este archivo
- [ ] Verificar si hay referencias en docs o código
- [ ] Eliminar o archivar según corresponda
- [ ] Actualizar .gitignore si es necesario
- [ ] Commit: `cleanup: remove build artifact from public/`

---

## GAP #3: PUERTOS INCONSISTENTES EN DOCUMENTACIÓN (1 hora)

### 📊 Estado Actual
```
✅ Actualizados: 24 referencias a localhost:3002
❌ Pendientes: 47+ referencias a localhost:3001
🔄 Progreso: 51% completado
```

### 🔴 Documentos Críticos Que Necesitan Update

#### 1. docs/ARQUITECTURA_INTEGRACION_COMPLETA.md
```
LÍNEA: 287
ACTUAL: ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001
DEBE SER: ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3002
```

#### 2. docs/analysis/01-current-status.md
```
LÍNEA: 188-199
ACTUAL: curl -X POST http://localhost:3001/api/consent/send-verification-email
        curl http://localhost:3001/api/device-updates/version
DEBE SER: curl -X POST http://localhost:3002/api/consent/send-verification-email
          curl http://localhost:3002/api/device-updates/version
```

#### 3. docs/beta-deployment-plan.md
```
LÍNEA: 142
ACTUAL: curl http://localhost:3001/api/monitoring/health
DEBE SER: curl http://localhost:3002/api/monitoring/health
```

#### 4. docs/ENVIRONMENT_VARIABLES_GUIDE.md
```
LÍNEA: 85
ACTUAL: **NOTA:** El frontend Vite/Remix (localhost:3001) es LEGACY
DEBE SER: **NOTA:** El backend Express (localhost:3002) es el backend principal
```

#### 5. docs/ENTERPRISE_SCHOOL_ACCESS_FLOW.md
```
LÍNEA: 356
ACTUAL: 1. Verificar backend: `curl http://localhost:3001/api/health`
DEBE SER: 1. Verificar backend: `curl http://localhost:3002/api/health`
```

#### 6. docs/fase-2-altos-completa.md
```
LÍNEA: 181
ACTUAL: GRAFANA_URL=http://localhost:3001
DEBE SER: GRAFANA_URL=http://localhost:3000 (o 3001 si Grafana realmente corre ahí)
NOTA: Verificar primero si Grafana realmente usa 3001
```

#### 7. docs/guides/UNLOCK_TOKEN_IMPLEMENTATION.md
```
LÍNEA: 47
ACTUAL: python main.py --device-name "Test Device" --platform windows --backend-url http://localhost:3001
DEBE SER: python main.py --device-name "Test Device" --platform windows --backend-url http://localhost:3002
```

#### 8. docs/LOKI_GRAFANA_SETUP.md
```
LÍNEA: 27
ACTUAL: - URL: http://localhost:3001
DEBE SER: - URL: http://localhost:3000 (o verificar si es para Grafana)
NOTA: ⚠️ REVISAR PRIMERO - ¿Qué servicio usa qué puerto?
```

#### 9. docs/MERCADOPAGO_QUICKSTART.md
```
LÍNEA: 44, 60, 77, 125, 151
ACTUAL: http://localhost:3001 (múltiples referencias)
DEBE SER: http://localhost:3002
```

#### 10. docs/MONITORING_SECURITY.md
```
LÍNEA: 39, 89, 146, 287, 299, 394
ACTUAL: http://localhost:3001 (múltiples referencias)
DEBE SER: http://localhost:3002
NOTA: Verificar rutas de metrics
```

#### 11. docs/operations/MERGE_VALIDATION_CHECKLIST.md
```
LÍNEA: 14
ACTUAL: - [ ] Backend health check: `curl http://localhost:3001/api/health`
DEBE SER: - [ ] Backend health check: `curl http://localhost:3002/api/health`
```

#### 12. docs/roadmap/TODO.md
```
LÍNEA: 113, 118, 124
ACTUAL: http://localhost:3001 (múltiples referencias)
DEBE SER: http://localhost:3002
```

### 🔍 Script para Verificar

```bash
#!/bin/bash
echo "📊 Documentación con localhost:3001:"
grep -r "localhost:3001" docs/ --include="*.md" | wc -l

echo ""
echo "📊 Documentación con localhost:3002:"
grep -r "localhost:3002" docs/ --include="*.md" | wc -l

echo ""
echo "🔍 Archivos que aún tienen 3001:"
grep -l "localhost:3001" docs/**/*.md | grep -v archive | head -20
```

### 🎯 Comando para Actualizar Masivamente

**⚠️ CUIDADO: Hacer esto solo si has verificado que 3001 → 3002 es correcto**

```bash
# Opción 1: Ver cambios ANTES de aplicar
grep -r "localhost:3001" docs/ --include="*.md" | head -20

# Opción 2: Reemplazar en archivos específicos (RECOMENDADO)
# Actualizar un archivo a la vez y revisar

# Opción 3: Reemplazar globalmente (con cuidado)
find docs -name "*.md" ! -path "*archive*" -type f -exec sed -i 's/localhost:3001/localhost:3002/g' {} \;

# Opción 4: Verficar resultado
grep -r "localhost:3001" docs/ --include="*.md" | wc -l
# Debería ser 0 o solo archivos en archive/
```

### ⚠️ EXCEPCIONES A CONSIDERAR

```
1. docs/LOKI_GRAFANA_SETUP.md (línea 27)
   - ¿Grafana realmente corre en 3001?
   - O debería ser 3000 o 8080?

2. docs/fase-2-altos-completa.md (línea 181)
   - ¿Es para Grafana?
   - Necesita verificación

3. Archivos en docs/archive/
   - Dejar como están (referencia histórica)
   - No actualizar
```

### 📋 Checklist Completo

- [ ] Leer lista de 12 documentos críticos arriba
- [ ] Verificar cada archivo manualmente
- [ ] Verificar excepciones (Grafana, etc.)
- [ ] Actualizar cada archivo
- [ ] Ejecutar script de verificación
- [ ] Verificar que no hay localhost:3001 fuera de archive/
- [ ] Commit: `fix: standardize localhost:3002 in documentation`

---

## 🔧 SCRIPT DE VERIFICACIÓN COMPLETO

Guardar como `verify-gaps.sh`:

```bash
#!/bin/bash

echo "🔍 VERIFICACIÓN DE GAPS CRÍTICOS"
echo "================================"
echo ""

echo "✅ GAP #1: Component Cheatsheet Reference"
if grep -q "docs/archive/00-component-cheatsheet-legacy" README.md; then
    echo "   ✅ CORRECTO: Referencia en archive/"
else
    if grep -q "docs/analysis/00-component-cheatsheet" README.md; then
        echo "   ❌ ERROR: Referencia rota a docs/analysis/"
    else
        echo "   ⚠️  NO ENCONTRADO: Referencia no existe"
    fi
fi

echo ""
echo "✅ GAP #2: public/index.html"
if [ -f "public/index.html" ]; then
    echo "   ❌ ERROR: Archivo aún existe en public/"
    echo "   Tamaño: $(wc -l < public/index.html) líneas"
else
    echo "   ✅ CORRECTO: Archivo no existe"
fi

echo ""
echo "✅ GAP #3: Puerto localhost:3001 en docs (sin archive)"
TOTAL=$(grep -r "localhost:3001" docs/ --include="*.md" 2>/dev/null | grep -v archive | wc -l)
echo "   Referencias: $TOTAL (deberían ser 0)"

if [ $TOTAL -gt 0 ]; then
    echo "   ❌ ERROR: Aún hay referencias a 3001"
    echo "   Archivos:"
    grep -l "localhost:3001" docs/**/*.md | grep -v archive | head -5
else
    echo "   ✅ CORRECTO: Sin referencias a 3001"
fi

echo ""
echo "📊 RESUMEN:"
echo "   Puerto 3002: $(grep -r "localhost:3002" docs/ --include="*.md" | wc -l) referencias"
echo "   Puerto 3001: $TOTAL referencias (sin archive)"
```

Ejecutar:
```bash
chmod +x verify-gaps.sh
./verify-gaps.sh
```

---

## 📅 PLAN DE IMPLEMENTACIÓN

### HOY - 30 minutos
1. Fix Gap #1 (5 min): README.md reference
2. Fix Gap #2 (5 min): public/index.html decision
3. Fix Gap #3 (20 min): Update 3 critical docs

### ESTA SEMANA - 1-2 horas
4. Update remaining 9 documents with localhost:3002
5. Verify Grafana and other special services
6. Run complete verification script

### COMMITS RECOMENDADOS
```bash
git commit -m "fix: update component-cheatsheet reference to archive"
git commit -m "cleanup: remove build artifact from public/"
git commit -m "fix: standardize backend port to 3002 in docs"
```

---

**Generado por:** Kiro - Sistema de Auditoría Automática  
**Validez:** 24 de Agosto, 2026  
**Próxima Verificación:** Después de implementar estos fixes
