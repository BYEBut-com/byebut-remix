# Guía Rápida: Deploy del Landing Page

**Tiempo estimado:** 5-10 minutos  
**Dificultad:** Fácil  
**Requisitos:** Ninguno (archivo HTML estático)

---

## 🚀 Opción 1: Vercel (Recomendado)

### Paso 1: Instalar Vercel CLI
```bash
npm install -g vercel
```

### Paso 2: Autenticarse
```bash
vercel login
```
Selecciona tu proveedor de email preferido.

### Paso 3: Deploy
```bash
cd "c:\Users\byebu\Desktop\ByeBut Remix"
vercel --prod
```

### Paso 4: Configurar dominio (opcional)
```bash
vercel domains add landing.byebut.com
```

**Resultado:** Landing live en ~30 segundos ✅

---

## 🚀 Opción 2: Netlify

### Paso 1: Instalar Netlify CLI
```bash
npm install -g netlify-cli
```

### Paso 2: Autenticarse
```bash
netlify login
```

### Paso 3: Deploy
```bash
cd "c:\Users\byebu\Desktop\ByeBut Remix"
netlify deploy --prod --dir=.
```

**Resultado:** Landing live en ~20 segundos ✅

---

## 🚀 Opción 3: GitHub Pages

### Paso 1: Crear repositorio
```bash
git init
git add landing.html
git commit -m "Add landing page"
```

### Paso 2: Pushear a GitHub
```bash
git remote add origin https://github.com/yourusername/byebut-landing.git
git push -u origin main
```

### Paso 3: Habilitar GitHub Pages
```
Repositorio → Settings → Pages → Deploy from branch: main
```

**Resultado:** Landing live en `yourusername.github.io` ✅

---

## 🚀 Opción 4: Servidor Propio (Node.js)

### Paso 1: Instalar http-server
```bash
npm install -g http-server
```

### Paso 2: Servir localmente
```bash
cd "c:\Users\byebu\Desktop\ByeBut Remix"
http-server --port 8000
```

### Paso 3: Abrir en navegador
```
http://localhost:8000/landing.html
```

---

## 🚀 Opción 5: Vercel + Dominio ByeBut

### Si ya tienes byebut.com registrado:

#### Paso 1: Deploy a Vercel
```bash
vercel --prod
```

#### Paso 2: Agregar dominio
```bash
vercel domains add landing.byebut.com
```

#### Paso 3: Configurar DNS (en registrador)
```
Crear CNAME: landing → cname.vercel-dns.com
```

**Resultado:** Landing live en `landing.byebut.com` ✅

---

## 🔧 Configuraciones Recomendadas Post-Deploy

### Google Search Console
```
1. Ir a: https://search.google.com/search-console
2. Click "Agregar propiedad"
3. Ingresar: https://landing.byebut.com
4. Copiar tag de verificación
5. Agregar a <head> del landing.html (opcional si usa Vercel)
6. Esperar verificación (~24 horas)
```

### Google Analytics 4
```
1. Ir a: https://analytics.google.com
2. Click "Nueva propiedad"
3. Nombre: "ByeBut Landing"
4. URL: https://landing.byebut.com
5. Copiar código de medición
6. Agregar a <head> (antes de </head>)
```

Agregar esto en `landing.html` (antes de `</head>`):
```html
<!-- Google Analytics -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-XXXXXXXXXX');
</script>
```

---

## ✅ Verificación Post-Deploy

### Checklist
- [ ] Página carga en navegador
- [ ] Todos los links funcionan
- [ ] Smooth scroll funciona
- [ ] FAQ accordion funciona
- [ ] Botones CTA son clickeables
- [ ] Diseño responsive (probar en mobile)
- [ ] Meta tags visibles (ver source)
- [ ] Google Search Console indexando
- [ ] Google Analytics registrando eventos

### Test Rápido en DevTools
```javascript
// En la consola del navegador:
console.log('Meta tags:', document.querySelectorAll('meta').length);
console.log('Secciones:', document.querySelectorAll('section').length);
console.log('Botones:', document.querySelectorAll('button, a.btn').length);
```

---

## 🌐 Dominio + Email

### Si necesitas dominio personalizado

**Opciones de registradores:**
- Namecheap (desde $0.88/año)
- Google Domains ($12/año)
- GoDaddy (desde $0.99/año)
- A2 Hosting (desde $0.99/año)

**Pasos:**
1. Registra dominio (ej: byebut.com)
2. Deploy en Vercel/Netlify
3. Configura DNS (CNAME al servicio)
4. Espera propagación (4-24 horas)

### Email profesional (opcional)

**Opciones:**
- Vercel + ForwardEmail (free, solo forward)
- Google Workspace ($6/mes, full email)
- Zoho Mail (free para 1-5 usuarios)

---

## 📊 Monitoreo Post-Deploy

### Herramientas Recomendadas

**Google Lighthouse**
```bash
npm install -g lighthouse
lighthouse https://landing.byebut.com --view
```

**PageSpeed Insights**
```
https://pagespeed.web.dev/
Ingresar: https://landing.byebut.com
```

**Uptime Monitoring**
```
UptimeRobot (free): https://uptimerobot.com
Uptimia (free): https://uptimia.com
```

---

## 🔐 SSL/HTTPS

**Vercel/Netlify:** Automático ✅  
**GitHub Pages:** Automático ✅  
**Servidor propio:** Usar Let's Encrypt

```bash
# Let's Encrypt + Certbot
sudo apt update
sudo apt install certbot
sudo certbot certonly --standalone -d landing.byebut.com
```

---

## 💬 Troubleshooting

### Página no carga
```
1. Verifica URL correcta
2. Verifica DNS propagación (nslookup landing.byebut.com)
3. Verifica SSL certificate (HTTPS funciona?)
4. Ve a Vercel/Netlify dashboard → ver logs
```

### Meta tags no se ven en redes
```
1. Usa: https://www.opengraph.xyz/
2. Ingresar URL de landing
3. Ver si og: tags están presentes
4. Si no, clear cache y esperar 24h
```

### Analytics no registra eventos
```
1. Verifica que script esté en <head>
2. Verifica ID correcto (G-XXXXXXXX)
3. Ve a Google Analytics → Real Time
4. Abre landing page
5. Deberías ver sesiones nuevas
```

---

## 📈 Pasos Siguientes

### Semana 1: Post-Deploy
- [ ] Verificar landing carga rápido
- [ ] Verificar en mobile/tablet
- [ ] Configurar Google Search Console
- [ ] Configurar Google Analytics
- [ ] Verificar meta tags en redes

### Semana 2: Contenido
- [ ] Crear blog (primeros posts)
- [ ] Mejorar imágenes (si necesario)
- [ ] Agregar testimonios con video
- [ ] Crear press kit

### Semana 3: Marketing
- [ ] Comenzar A/B testing
- [ ] Outreach a prensa
- [ ] Guest posts
- [ ] Social media

### Semana 4: Growth
- [ ] Ads campaigns
- [ ] SEO optimization
- [ ] Email capture
- [ ] Community building

---

## 🎯 Meta Ideal (Mes 1)

```
Sessiones: 100-500
Bounce rate: <40%
Tiempo en página: 3-5 minutos
Conversión a trial: 1-3%
```

---

## 📞 Soporte

Si algo no funciona:

1. **Revisa Vercel/Netlify logs**
   - Dashboard → Deployments → Build logs

2. **Google Search Console**
   - Properties → Coverage → Errors

3. **Google Analytics**
   - Real Time → Ver si recibe tráfico

4. **Browser DevTools**
   - F12 → Console → Ver errores JavaScript

---

## ✨ Conclusión

Tu landing page ByeBut estará:

✅ Online en minutos  
✅ Con HTTPS automático  
✅ Con dominio personalizado  
✅ Monitoreable en tiempo real  
✅ Listo para escalar  

**¡Éxito! 🚀**

---

**Versión:** 1.0  
**Última actualización:** Agosto 4, 2026  
**Tiempo estimado de lectura:** 5 minutos
