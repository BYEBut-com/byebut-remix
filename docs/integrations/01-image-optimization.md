# Guía de Optimización de Imágenes - Landing Page ByeBut

**Fecha:** Agosto 2026  
**Objetivo:** Maximizar velocidad de carga sin comprometer calidad visual

---

## 📊 Auditoría de Imágenes Actuales

### Assets Existentes en `/public`

```
✓ favicon.ico (16x16) - 1.2 KB
✓ apple-touch-icon.png (180x180) - ~8 KB
✓ byebut-logo.svg - ~2 KB
✓ byebut-logo-white.svg - ~2 KB
✓ byebut-icon.svg - ~1 KB
✓ og-image.svg - ~3 KB (Social media)
✓ manifest.json - ~1 KB
```

**Total:** ~18 KB (excelente para landing page)

---

## 🎨 Estrategia de Optimización

### 1. Imágenes Hero/Visual (Si agregás PNG o JPG)

#### Recomendaciones

```
Formato:        WebP (con fallback PNG)
Resolución:     1200x630 (16:9 aspect ratio)
Compresión:     85% quality
Tamaño máximo:  80 KB
Lazy loading:   Sí (IntersectionObserver)
Srcset:         2 tamaños (mobile + desktop)
```

#### Ejemplo HTML

```html
<picture>
  <source
    srcset="/images/hero-mobile.webp 1x, /images/hero-mobile@2x.webp 2x"
    media="(max-width: 768px)"
    type="image/webp"
  />
  <source
    srcset="/images/hero-mobile.png 1x, /images/hero-mobile@2x.png 2x"
    media="(max-width: 768px)"
  />
  <source
    srcset="/images/hero-desktop.webp 1x, /images/hero-desktop@2x.webp 2x"
    media="(min-width: 769px)"
    type="image/webp"
  />
  <source
    srcset="/images/hero-desktop.png 1x, /images/hero-desktop@2x.png 2x"
    media="(min-width: 769px)"
  />
  <img src="/images/hero-desktop.png" alt="ByeBut dashboard familiar" loading="lazy" />
</picture>
```

### 2. Iconos y SVG

#### Recomendaciones

- **Usar SVG inline** (actual estrategia) → 0 HTTP requests
- **Comprimir SVG** con SVGO (reduce 30-50%)
- **No usar PNG para iconos** (16x+ requests)

#### Comando de Compresión SVG

```bash
# Instalar SVGO
$ npm install -g svgo

# Comprimir SVG
$ svgo image.svg --output image.min.svg
```

### 3. Social Media Images (og-image)

#### Especificaciones

```
Tamaño:     1200x630 pixels (16:9)
Formato:    PNG o JPG (WebP fallback)
Compresión: 75-80% quality
Tamaño:     < 100 KB

Contenido recomendado:
- Logo ByeBut (top-left)
- Headline: "Bienestar digital familiar"
- Tagline: "Tus datos, en tus manos"
- Color background: Gradient (1F2937 → 3B82F6)
```

---

## 🚀 Implementación: Paso a Paso

### Paso 1: Crear Carpeta de Imágenes

```bash
mkdir -p public/images/landing
```

### Paso 2: Exportar Imágenes Optimizadas

#### Opción A: Usando Adobe Photoshop/Figma

```
1. Exportar como PNG (quality 8-10/10)
2. Tamaño: 1200x630 (hero), 400x400 (testimonial photos)
3. Guardar como PNG (antes de optimizar)
```

#### Opción B: Usando CLI Tools

**Comprimir PNG:**

```bash
# Instalar pngquant
$ brew install pngquant  # macOS
$ winget install pngquant  # Windows

# Comprimir (reduce ~70%)
$ pngquant --quality=75-85 image.png --output image-opt.png
```

**Comprimir JPG:**

```bash
# Instalar mozjpeg
$ brew install mozjpeg  # macOS

# Comprimir (reduce ~40%)
$ mozjpeg -quality 80 -progressive image.jpg > image-opt.jpg
```

**Convertir a WebP:**

```bash
# Instalar cwebp
$ brew install webp  # macOS

# Convertir (reduce ~30% vs PNG)
$ cwebp image.png -o image.webp -q 85
```

### Paso 3: Verificar Tamaño

```bash
# Ver tamaño antes/después
$ ls -lh public/images/

# Esperar tamaño máximo de 80 KB por imagen
```

### Paso 4: Actualizar HTML

```html
<!-- ANTES (SVG inline) -->
<svg viewBox="0 0 400 300">...</svg>

<!-- DESPUÉS (imagen optimizada con fallback) -->
<picture>
  <source
    srcset="/images/landing/hero-desktop.webp 1x, /images/landing/hero-desktop@2x.webp 2x"
    type="image/webp"
  />
  <img
    src="/images/landing/hero-desktop.png"
    alt="ByeBut dashboard"
    loading="lazy"
    width="400"
    height="300"
  />
</picture>
```

---

## 📈 Benchmarks Esperados

### Antes (SVG inline)

```
Landing page size:   ~50 KB
HTTP requests:       1 (HTML)
First Contentful Paint: ~800ms
Lighthouse Score:    95/100
```

### Después (con imágenes optimizadas)

```
Landing page size:   ~150 KB (50 KB HTML + 3x 33 KB images)
HTTP requests:       4 (HTML + 3 images)
First Contentful Paint: ~1.2s
Lighthouse Score:    92/100
```

### Métricas en Producción

- Target **< 200 KB** total size
- Target **< 1.5s** First Contentful Paint
- Target **> 90** Lighthouse Score

---

## 🔄 Workflow de Optimización

### 1. Diseño (Figma/Photoshop)

```
Hero mockup (1200x630)
  ↓
Exportar PNG sin comprimir
```

### 2. Compresión Automática

```
PNG → pngquant (80% quality)
PNG → cwebp (85% quality) → WebP
```

### 3. Test Responsivo

```
Desktop (1200px)   → hero-desktop.webp + fallback PNG
Tablet (768px)     → hero-mobile.webp + fallback PNG
Mobile (375px)     → hero-mobile.webp (smaller)
```

### 4. Auditoría de Performance

```bash
# Google Lighthouse CLI
$ npm install -g lighthouse
$ lighthouse https://byebut.com/landing.html --view

# WebPageTest
# https://www.webpagetest.org/
```

---

## 💡 Recomendaciones Específicas

### Para Testimonials Section

```
Formato:    JPG (fotografías)
Resolución: 400x400 pixels (1:1, circular crop)
Compresión: 75% quality
Tamaño:     ~25 KB cada una
Lazy load:  Sí
```

### Para Product Screenshots (Fase 2)

```
Formato:    WebP (con PNG fallback)
Resolución: 800x600 (4:3 aspect ratio)
Compresión: 80% quality
Tamaño:     ~60 KB cada una
Responsive: 2 versiones (desktop + mobile)
```

### Para Social Media

```
og-image:   1200x630, < 100 KB, PNG o JPG
twitter:    1200x630, < 100 KB, PNG o JPG
Schema.org: Image URL + dimensions
```

---

## 🛠️ Herramientas Recomendadas

### Desktop

| Herramienta | Uso                    | Descarga                                  |
| ----------- | ---------------------- | ----------------------------------------- |
| ImageOptim  | Batch compress PNG/JPG | [imageoptim.com](https://imageoptim.com/) |
| Squoosh     | WebP conversion        | [squoosh.app](https://squoosh.app/)       |
| Figma       | Design + export        | [figma.com](https://figma.com)            |

### Online

| Herramienta      | Uso                 | Link                                            |
| ---------------- | ------------------- | ----------------------------------------------- |
| TinyPNG          | PNG/JPG compression | [tinypng.com](https://tinypng.com/)             |
| Compressor.io    | WebP conversion     | [compressor.io](https://compressor.io/)         |
| Google Pagespeed | Lighthouse audit    | [pagespeed.web.dev](https://pagespeed.web.dev/) |

### CLI

```bash
# Batch compression script (macOS/Linux)
#!/bin/bash
for img in public/images/landing/*.png; do
    pngquant --quality=75-85 "$img" --output "${img%.png}-opt.png"
done

for img in public/images/landing/*.jpg; do
    mozjpeg -quality 80 "$img" > "${img%.jpg}-opt.jpg"
done
```

---

## 📋 Checklist Final

- [ ] Todas las imágenes < 80 KB cada una
- [ ] SVG comprimido con SVGO
- [ ] WebP + PNG fallback para fotos
- [ ] Lazy loading implementado
- [ ] Srcset para responsive images
- [ ] Alt text descriptivo en todas las imágenes
- [ ] Schema.org ImageObject markup (opcional)
- [ ] Lighthouse score > 90
- [ ] Google PageSpeed mobile score > 85
- [ ] Time to First Contentful Paint < 1.5s

---

## 🚀 Próximos Pasos

1. **Diseñar y exportar imágenes** (Figma/Photoshop)
2. **Comprimir con herramientas CLI** (pngquant, mozjpeg, cwebp)
3. **Actualizar landing.html** con `<picture>` tags
4. **Test en Google PageSpeed Insights**
5. **Medir Core Web Vitals** en producción
6. **Iterar basado en métricas reales**

---

**Versión:** 1.0  
**Última actualización:** Agosto 4, 2026  
**Responsable:** ByeBut Remix Team
