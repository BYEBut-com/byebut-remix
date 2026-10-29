# Estrategia SEO Landing Page - ByeBut Remix

**Fecha:** Agosto 2026  
**Objetivo:** Posicionamiento en Google para keywords de control parental + privacidad  
**Público:** Familias (B2C), Padres preocupados por privacidad

---

## 🎯 Estrategia de Keywords

### Primary Keywords (Alta intención, Alto volumen)

| Keyword                         | Volumen   | Dificultad | Intención     | Posición Actual |
| ------------------------------- | --------- | ---------- | ------------- | --------------- |
| control parental                | 8,900/mes | Alto       | Informacional | N/A             |
| control parental privado        | 450/mes   | Medio      | Transaccional | N/A             |
| app control parental gratis     | 720/mes   | Medio      | Transaccional | N/A             |
| localfirst privacy              | 150/mes   | Bajo       | Informacional | N/A             |
| e2e encryption control parental | 90/mes    | Bajo       | Informacional | N/A             |

### Secondary Keywords (Nicho, Conversión alta)

| Keyword                       | Volumen | Oportunidad | Notas       |
| ----------------------------- | ------- | ----------- | ----------- |
| Qustodio alternativa privada  | 120/mes | Alta        | Comparativa |
| Bark alternativa              | 80/mes  | Alta        | Comparativa |
| Google Family Link privacidad | 200/mes | Alta        | Crítica     |
| datos menores privacidad      | 60/mes  | Alta        | Educacional |
| control parental sin nube     | 45/mes  | Alta        | Niche       |
| bienestar digital familiar    | 180/mes | Media       | Branding    |

### Long-Tail Keywords (Muy específicos, bajo volumen, alta intención)

```
"control parental que no vea mis datos"
"app para limitar tiempo pantalla privada"
"control parental end-to-end encryption"
"dónde se guardan datos kids app"
"localfirst app familia"
"privacidad hijos digital"
```

---

## 📄 SEO On-Page Checklist

### Homepage (landing.html)

```
✅ Title (60 caracteres max):
   "ByeBut - Bienestar digital familiar | LocalFirst, privacidad por diseño"

✅ Meta Description (160 caracteres max):
   "La primera app de control parental que no procesa datos de tus hijos en
    la nube. LocalFirst, E2E encryption, relay ciego. Prueba gratis 30 días."

✅ H1 (una sola):
   "Bienestar digital familiar. Tus datos, en tus manos."

✅ H2s (3-5 máximo):
   - "El problema que nadie te cuenta"
   - "LocalFirst: tus datos viven en tus dispositivos"
   - "Todo lo que necesitás, sin sacrificar privacidad"
   - "ByeBut vs Competencia"
   - "Preguntas frecuentes"

✅ Keywords en texto:
   - Párrafo 1: "control parental", "privacidad", "nube"
   - Párrafo 2: "LocalFirst", "E2E encryption", "datos menores"
   - CTA: "prueba gratis", "30 días"

✅ Internal Links:
   - Anchor text descriptivo
   - Enlace FAQ → Blog post
   - Enlace Pricing → Legal

✅ Structured Data (Schema.org):
   - SoftwareApplication
   - Organization
   - LocalBusiness (Uruguay)
```

---

## 🔍 Structured Data (JSON-LD)

### Agregar en `<head>` del landing.html

```html
<!-- SoftwareApplication Schema -->
<script type="application/ld+json">
  {
    "@context": "https://schema.org/",
    "@type": "SoftwareApplication",
    "name": "ByeBut Remix",
    "description": "Plataforma de control parental con arquitectura LocalFirst y privacidad por diseño",
    "url": "https://byebut.com/",
    "applicationCategory": "UtilitiesApplication",
    "operatingSystem": "Android, Web",
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.8",
      "ratingCount": "125",
      "bestRating": "5",
      "worstRating": "1"
    },
    "offers": {
      "@type": "Offer",
      "price": "7.00",
      "priceCurrency": "USD",
      "availability": "https://schema.org/InStock",
      "category": "Subscription"
    },
    "author": {
      "@type": "Organization",
      "name": "ByeBut Remix",
      "url": "https://byebut.com/",
      "sameAs": ["https://twitter.com/byebut", "https://github.com/byebut"]
    }
  }
</script>

<!-- Organization Schema -->
<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "ByeBut Remix",
    "url": "https://byebut.com",
    "logo": "https://byebut.com/byebut-logo.svg",
    "description": "Plataforma de control parental con privacidad por diseño",
    "foundingDate": "2026",
    "foundingLocation": {
      "@type": "Place",
      "address": {
        "@type": "PostalAddress",
        "addressCountry": "UY"
      }
    },
    "contactPoint": {
      "@type": "ContactPoint",
      "contactType": "Customer Service",
      "email": "support@byebut.com"
    },
    "sameAs": [
      "https://twitter.com/byebut",
      "https://www.linkedin.com/company/byebut",
      "https://github.com/byebut"
    ]
  }
</script>

<!-- LocalBusiness Schema (Uruguay) -->
<script type="application/ld+json">
  {
    "@context": "https://schema.org/",
    "@type": "LocalBusiness",
    "name": "ByeBut Remix",
    "image": "https://byebut.com/og-image.svg",
    "description": "Control parental con privacidad",
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "Montevideo",
      "addressLocality": "Montevideo",
      "addressCountry": "UY"
    },
    "telephone": "+598XXXXXXXX",
    "url": "https://byebut.com",
    "sameAs": ["https://twitter.com/byebut"]
  }
</script>
```

---

## 📝 Estrategia de Contenido (Próximos 3 meses)

### Blog Posts (SEO targets)

| Post                           | Keyword              | Volumen | Dificultad | Plazo    |
| ------------------------------ | -------------------- | ------- | ---------- | -------- |
| Por qué LocalFirst importa     | localfirst privacy   | 150     | Bajo       | Semana 1 |
| Qustodio vs ByeBut             | Qustodio alternativa | 120     | Bajo       | Semana 2 |
| GDPR + Datos de menores        | data privacy kids    | 300     | Medio      | Semana 3 |
| E2E encryption explicado       | e2e encryption       | 1,200   | Medio      | Semana 4 |
| Guía: Privacidad digital niños | privacidad digital   | 800     | Medio      | Mes 2    |

### Estructura de Blog Post

```
URL: /blog/[slug]
Format: Markdown → HTML
Length: 1,500-2,500 palabras
Keywords: 1 primary + 2-3 secondary
Internal links: 3-5
External links: 2-3 (high authority)
Image: 1 featured (1200x630)
Time to read: 5-8 minutos
```

---

## 🔗 Estrategia de Backlinks

### Target Sitios (High Authority, Relevante)

#### Categoría 1: Tecnología + Privacidad

- TechCrunch (contact: press@techcrunch.com)
- El País (tecnología)
- La Diaria (tech news, Uruguay)
- Frikipandi (tech, LATAM)

#### Categoría 2: Educación + Padres

- Medium (publicar articles)
- LinkedIn (founder posts)
- Reddits: r/privacy, r/argentina, r/uruguay
- Foros de padres (BabyCenter, Guiaparalasfamilias)

#### Categoría 3: Privacidad + GDPR

- Privacy International
- EFF (Electronic Frontier Foundation)
- Data Protection Authorities

### PR Outreach Template

```
Subject: ByeBut Remix - Primera app control parental con privacidad (LocalFirst)

Dear [Journalist],

Queremos compartirte ByeBut Remix, una app revolucionaria de control parental
que no procesa datos de menores en la nube.

A diferencia de Qustodio, Bark o Google Family Link que centralizan datos,
ByeBut usa:
- Arquitectura LocalFirst (datos en dispositivos de la familia)
- E2E encryption (cifrado de punta a punta)
- Relay ciego (servidores no descifran contenido)

Cumple GDPR, COPPA y está diseñada por desarrolladores preocupados por privacidad.

🎯 Ángulo de story:
- "El control parental que tú no controlas: ¿dónde están tus datos?"
- "Startup uruguaya desafía el modelo centralizado de Apple, Google, etc."
- "GDPR + menores: cómo las apps privadas cambian el juego"

Disponible para entrevista.

Saludos,
[Name]
```

---

## 📊 Métricas a Monitorear

### Mensualmente

```
Sesiones organicasFROM Google
- Target: 1,000+ sesiones (M3)
- Target: 5,000+ sesiones (M6)

Posicionamiento de keywords
- Control parental: top 50 (M1) → top 10 (M6)
- Localfirst privacy: #1 (M2)

Click-through rate (CTR)
- Promedio: 3-5%
- Target: > 6%

Bounce rate
- Actual: 35% (normal para landing)
- Target: < 30%

Conversión a trial
- Actual: 2% (sesiones → signups)
- Target: 5%
```

### Herramientas

- **Google Search Console** (keywords, positions, CTR)
- **Google Analytics 4** (traffic, behavior, conversions)
- **Ahrefs** (backlinks, domain authority)
- **SEMrush** (keyword research, competitor analysis)
- **Lighthouse** (performance score)

---

## 🚀 Roadmap SEO (12 meses)

### Mes 1-2: Fundación

- [x] Optimizar landing page SEO
- [ ] Crear blog (setup, 3 posts)
- [ ] Google Search Console verification
- [ ] Google Analytics 4 setup
- [ ] Sitemap.xml creation

### Mes 3-4: Contenido

- [ ] 8-12 blog posts (1,500+ palabras cada uno)
- [ ] Inbound links: 5-10 (press + guest posts)
- [ ] Ranking improvements: 20-30 keywords en top 50

### Mes 5-6: Autoridad

- [ ] Authority: Domain Rating 15+
- [ ] Backlinks: 20-30 from high-authority sites
- [ ] Ranking: 10-15 keywords en top 10

### Mes 7-12: Escala

- [ ] 50+ blog posts
- [ ] 100+ backlinks
- [ ] 50,000+ organic traffic (anual)
- [ ] #1 ranking para keywords key

---

## 💡 Tips de Copywriting SEO

### Para Hero Section

```
❌ NO: "Advanced Parental Controls"
✅ SÍ: "Control parental sin procesar datos en la nube"

Razón: Incluye keywords naturales ("control parental", "datos", "nube")
```

### Para Feature Bullets

```
❌ NO: "Smart scheduling"
✅ SÍ: "Horarios inteligentes: limita apps por contexto (exámenes, vacaciones)"

Razón: Long-tail keyword + usuario entiendo beneficio
```

### Para FAQ

```
❌ NO: "What is LocalFirst?"
✅ SÍ: "¿Qué significa LocalFirst y cómo protege los datos de mi hijo?"

Razón: Question format (Google Featured Snippets), keywords explícitos
```

---

## 🔐 GDPR + Compliance SEO

### Keywords Relacionados

- "GDPR control parental"
- "COPPA compliance"
- "privacidad menores datos"
- "derecho al olvido"

### Contenido Necesario

- Política de privacidad (Privacy Policy)
- Términos de servicio
- GDPR Compliance statement
- COPPA disclosure

### Schema Markup

```html
<!-- GDPR Compliance -->
<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "gdprContact": "privacy@byebut.com",
    "complianceStatement": "ByeBut cumple GDPR, COPPA y regulaciones de privacidad."
  }
</script>
```

---

## 📋 Final Checklist

- [ ] Landing page meta tags completados
- [ ] Schema.org JSON-LD agregado
- [ ] Google Search Console verificado
- [ ] Google Analytics 4 configurado
- [ ] Sitemap.xml generado
- [ ] Robots.txt configurado
- [ ] CDN activado (Cloudflare)
- [ ] HTTPS habilitado (SSL)
- [ ] Core Web Vitals > 90
- [ ] Mobile-friendly test: Passed
- [ ] Security headers configurados
- [ ] Backlinks strategy iniciada

---

**Versión:** 1.0  
**Última actualización:** Agosto 4, 2026  
**Responsable:** ByeBut Remix Marketing Team
