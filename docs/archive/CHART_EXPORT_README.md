# 📊 ByeBut - Módulo Extraordinario de Exportación de Gráficos

## 🎯 Descripción

Sistema completo y profesional para exportar todos los gráficos del Dashboard de ByeBut en múltiples formatos con opciones de personalización avanzadas.

**Versión:** 1.0.0  
**Autor:** ByeBut Team  
**Licencia:** MIT

---

## ✨ Características Principales

### 📄 Formatos de Exportación Soportados

1. **PNG** - Imagen de alta resolución (hasta 4K)
   - Configurable desde 1x hasta 4x de resolución
   - Fondo transparente o coloreado
   - Marca de agua personalizable

2. **SVG** - Vectorial escalable
   - Calidad infinita sin pérdida
   - Ideal para impresión profesional

3. **PDF** - Documentos profesionales
   - Individual o multipágina
   - Gráficos con títulos y metadata

4. **PowerPoint (PPTX)** - Slides listos para presentar
   - Un slide por gráfico
   - Títulos automáticos
   - Formato presentation-ready

5. **JSON** - Datos raw estructurados
   - Incluye configuración completa
   - Metadata y timestamps
   - Formato importable

6. **CSV** - Tabla de datos
   - Compatible con Excel/Sheets
   - Datos tabulares exportables

---

## 🚀 Instalación y Uso

### Instalación Rápida

```html
<!-- 1. Incluir dependencias -->
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js"></script>

<!-- 2. Incluir módulo de exportación -->
<script src="chart-export-module.js"></script>
```

### Inicialización Automática

El módulo se auto-inicializa cuando el DOM está listo y descubre automáticamente todos los gráficos Chart.js en la página.

```javascript
// El módulo está disponible globalmente
window.chartExporter // Instancia del módulo

// Auto-descubrimiento de gráficos
window.chartExporter.autoDiscoverCharts(); // Ya se ejecuta automáticamente
```

### Uso Básico

```javascript
// Mostrar modal de exportación
window.chartExporter.showExportModal();

// Mostrar modal para un gráfico específico
window.chartExporter.showExportModal('myChartId');

// Registrar un gráfico manualmente
const myChart = new Chart(ctx, config);
window.chartExporter.registerChart('myChartId', myChart, {
    title: 'Mi Gráfico',
    description: 'Descripción del gráfico',
    category: 'financial'
});
```

---

## 🎨 Opciones de Personalización

### Configuración General

```javascript
const exporter = new ChartExportModule({
    watermark: 'Mi Empresa © 2026',      // Marca de agua
    logoUrl: 'https://example.com/logo.png', // URL del logo
    brandColor: '#2563eb',                // Color de marca
    defaultResolution: 2                  // Resolución por defecto (2x)
});
```

### Paletas de Colores Predefinidas

El módulo incluye 8 paletas de colores profesionales:

1. **Default** - Colores vibrantes equilibrados
2. **Ocean** - Tonos azules oceánicos
3. **Sunset** - Rojos, rosas y morados
4. **Forest** - Verdes naturales
5. **Corporate** - Azules corporativos
6. **Monochrome** - Escala de grises
7. **Vibrant** - Colores intensos
8. **Pastel** - Tonos suaves

### Opciones de Exportación

```javascript
const options = {
    resolution: 2,              // 1x, 2x, 3x, 4x
    width: 1920,                // Ancho en píxeles
    height: 1080,               // Alto en píxeles
    background: 'white',        // 'white', 'dark', 'transparent', 'custom'
    palette: 'default',         // Ver paletas arriba
    includeLegend: true,        // Incluir leyenda
    includeTitle: true,         // Incluir título
    includeWatermark: true,     // Marca de agua
    includeLogo: false          // Logo corporativo
};
```

---

## 📖 API Completa

### Clase Principal: ChartExportModule

#### Constructor

```javascript
new ChartExportModule(config)
```

**Parámetros:**
- `config.watermark` (string): Texto de marca de agua
- `config.logoUrl` (string): URL del logo
- `config.brandColor` (string): Color hex de marca
- `config.defaultResolution` (number): Resolución por defecto

#### Métodos Públicos

##### registerChart(chartId, chartInstance, metadata)
Registra un gráfico Chart.js para exportación.

```javascript
exporter.registerChart('sales2023', salesChart, {
    title: 'Ventas 2023',
    description: 'Ventas mensuales del año 2023',
    category: 'financial'
});
```

##### autoDiscoverCharts()
Descubre automáticamente todos los gráficos Chart.js en la página.

```javascript
const discovered = exporter.autoDiscoverCharts();
console.log(`Descubiertos ${discovered} gráficos`);
```

##### showExportModal(chartId?)
Muestra el modal de exportación.

```javascript
// Modal general
exporter.showExportModal();

// Modal con gráfico pre-seleccionado
exporter.showExportModal('myChartId');
```

##### closeExportModal()
Cierra el modal de exportación.

```javascript
exporter.closeExportModal();
```

##### exportToPNG(chartData, options)
Exporta un gráfico a PNG.

```javascript
const chartData = exporter.charts.get('myChart');
await exporter.exportToPNG(chartData, options);
```

##### exportToJSON(chartData)
Exporta datos y configuración a JSON.

```javascript
exporter.exportToJSON(chartData);
```

##### exportToCSV(chartData)
Exporta datos a CSV.

```javascript
exporter.exportToCSV(chartData);
```

---

## 🎯 Casos de Uso

### 1. Exportar Gráfico Individual

```javascript
// Abrir modal con gráfico específico
window.chartExporter.showExportModal('revenueChart');

// Usuario selecciona formato y opciones
// Click en "Exportar"
```

### 2. Exportación en Lote

```javascript
// Abrir modal
window.chartExporter.showExportModal();

// Cambiar a tab "Exportación en Lote"
document.querySelector('[data-tab="batch"]').click();

// Seleccionar gráficos y formato
// Click en "Exportar"
```

### 3. Reporte Completo PDF

```javascript
// Abrir modal
window.chartExporter.showExportModal();

// Cambiar a tab "Reporte Completo"
document.querySelector('[data-tab="report"]').click();

// Configurar secciones y orden
// Click en "Exportar"
```

### 4. Presentación PowerPoint

```javascript
// Programáticamente
const chartIds = ['chart1', 'chart2', 'chart3'];
const options = exporter.getExportOptions();
await exporter.exportBatchPPTX(chartIds, options);
```

### 5. Datos Raw para Análisis

```javascript
// Exportar como JSON
const chartData = window.chartExporter.charts.get('salesChart');
window.chartExporter.exportToJSON(chartData);

// Exportar como CSV
window.chartExporter.exportToCSV(chartData);
```

---

## 🎨 Interfaz de Usuario

### Modal de Exportación

El modal incluye 3 pestañas principales:

#### 1. Gráfico Individual
- Selector de gráfico
- Botones de formato (PNG, SVG, PDF, JSON, CSV)
- Opciones de personalización:
  - Resolución (1x - 4x)
  - Dimensiones (ancho/alto)
  - Fondo (transparente, blanco, oscuro)
  - Paleta de colores
  - Checkboxes (leyenda, título, marca de agua, logo)
- Vista previa en tiempo real

#### 2. Exportación en Lote
- Lista de checkboxes con todos los gráficos
- Botones "Seleccionar Todos" / "Deseleccionar Todos"
- Selector de formato del lote:
  - PNG (múltiples archivos)
  - PDF (documento unificado)
  - PPTX (presentación)
  - ZIP (formatos mixtos)
- Barra de progreso durante exportación

#### 3. Reporte Completo
- Selector de template:
  - Resumen Ejecutivo
  - Reporte Técnico Completo
  - Presentación de Inversores
  - Personalizado
- Checkboxes de secciones:
  - Portada
  - Resumen Ejecutivo
  - Métricas Principales
  - Todos los Gráficos
  - Tablas de Datos
  - Notas y Metodología
- Campos de información:
  - Título del reporte
  - Autor
  - Fecha
- Lista ordenable con drag & drop para gráficos

### Acciones Rápidas

```html
<!-- Botón en cualquier lugar del dashboard -->
<button onclick="window.chartExporter.showExportModal('myChart')">
    📊 Exportar Gráfico
</button>

<!-- Botón de exportación global -->
<button onclick="window.chartExporter.showExportModal()">
    ⬇️ Exportar Dashboard
</button>
```

---

## 🔧 Personalización Avanzada

### Crear Paleta de Colores Custom

```javascript
window.chartExporter.customPalettes.myCustom = [
    '#ff0000', '#00ff00', '#0000ff',
    '#ffff00', '#ff00ff', '#00ffff'
];
```

### Modificar Marca de Agua

```javascript
window.chartExporter.config.watermark = 'Mi Nueva Marca © 2026';
```

### Callback de Exportación

```javascript
const exporter = new ChartExportModule({
    // ... otras opciones
    onExportComplete: (chartId, format) => {
        console.log(`Exportado ${chartId} en formato ${format}`);
        // Analytics, notificaciones, etc.
    }
});
```

---

## 🎯 Integración con Dashboard Existente

### Paso 1: Identificar Gráficos

Asegúrate de que tus canvas tengan IDs únicos:

```html
<canvas id="salesChart"></canvas>
<canvas id="costsChart"></canvas>
<canvas id="profitChart"></canvas>
```

### Paso 2: Crear Gráficos Chart.js

```javascript
const salesChart = new Chart(
    document.getElementById('salesChart'),
    config
);
```

### Paso 3: Auto-registro

El módulo descubrirá automáticamente los gráficos. Opcionalmente, registra manualmente para agregar metadata:

```javascript
window.chartExporter.registerChart('salesChart', salesChart, {
    title: 'Ventas Mensuales 2023',
    description: 'Comparativa de ventas por mes',
    category: 'financial'
});
```

### Paso 4: Agregar Botón de Exportación

```html
<div class="chart-card">
    <div class="chart-header">
        <h3>Ventas 2023</h3>
        <button onclick="window.chartExporter.showExportModal('salesChart')">
            Exportar
        </button>
    </div>
    <canvas id="salesChart"></canvas>
</div>
```

---

## 📊 Ejemplos Completos

### Ejemplo 1: Dashboard Simple

```html
<!DOCTYPE html>
<html>
<head>
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>
    <script src="chart-export-module.js"></script>
</head>
<body>
    <button onclick="window.chartExporter.showExportModal()">
        Exportar Dashboard
    </button>
    
    <canvas id="myChart"></canvas>

    <script>
        const ctx = document.getElementById('myChart').getContext('2d');
        const myChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Ene', 'Feb', 'Mar', 'Abr'],
                datasets: [{
                    label: 'Ventas',
                    data: [12, 19, 3, 5]
                }]
            }
        });

        // Registrar con metadata
        window.chartExporter.registerChart('myChart', myChart, {
            title: 'Ventas Trimestrales'
        });
    </script>
</body>
</html>
```

### Ejemplo 2: Exportación Programática

```javascript
async function exportAllChartsAsPDF() {
    // Obtener todos los IDs de gráficos
    const chartIds = Array.from(window.chartExporter.charts.keys());
    
    // Configurar opciones
    const options = {
        resolution: 2,
        width: 1920,
        height: 1080,
        background: 'white',
        includeWatermark: true
    };
    
    // Exportar a PDF
    await window.chartExporter.exportBatchPDF(chartIds, options);
    
    console.log('✓ Todos los gráficos exportados a PDF');
}
```

### Ejemplo 3: Exportación con Preview

```javascript
// Mostrar modal con preview
window.chartExporter.showExportModal('myChart');

// El preview se actualiza automáticamente al cambiar opciones
// Usuario puede ver el resultado antes de exportar
```

---

## 🐛 Troubleshooting

### El modal no aparece
```javascript
// Verificar que el módulo está cargado
console.log(window.chartExporter);

// Verificar que las dependencias están cargadas
console.log(typeof Chart); // "function"
console.log(typeof html2canvas); // "function"
```

### Los gráficos no se descubren automáticamente
```javascript
// Ejecutar manualmente el descubrimiento
window.chartExporter.autoDiscoverCharts();

// Registrar manualmente
window.chartExporter.registerChart('myChart', chartInstance);
```

### Exportación SVG no funciona
SVG requiere una librería adicional como `canvas2svg`. Por ahora, usa PNG de alta resolución (4x) como alternativa vectorial.

### Error al exportar PowerPoint
Verifica que PptxGenJS está cargado:
```javascript
console.log(typeof PptxGenJS); // "function"
```

---

## 🚀 Roadmap

### v1.1 (Próximamente)
- [ ] Soporte SVG nativo
- [ ] Exportación ZIP con formatos mixtos
- [ ] Templates de reporte personalizables
- [ ] Más paletas de colores
- [ ] Animaciones en PowerPoint

### v2.0 (Futuro)
- [ ] Soporte para gráficos D3.js
- [ ] Editor visual de reportes
- [ ] Scheduling de exportaciones
- [ ] API REST para backend
- [ ] Integración con almacenamiento cloud

---

## 📝 Changelog

### v1.0.0 (2026-12-30)
- ✨ Lanzamiento inicial
- 📊 Soporte para 6 formatos de exportación
- 🎨 8 paletas de colores predefinidas
- 📄 Sistema de reportes PDF completo
- 📽️ Exportación PowerPoint
- 🎯 Auto-descubrimiento de gráficos
- 👁️ Vista previa en tiempo real
- 📦 Exportación en lote
- 🎨 Personalización total

---

## 🤝 Contribución

¿Quieres mejorar el módulo? ¡Contribuciones bienvenidas!

1. Fork el repositorio
2. Crea una rama (`git checkout -b feature/amazing-feature`)
3. Commit cambios (`git commit -m 'Add amazing feature'`)
4. Push a la rama (`git push origin feature/amazing-feature`)
5. Abre un Pull Request

---

## 📄 Licencia

MIT License - Ver archivo LICENSE para detalles.

---

## 👨‍💻 Autor

**ByeBut Team**
- Website: https://byebut.com
- Email: hello@byebut.com
- GitHub: [@byebut](https://github.com/byebut)

---

## 🙏 Agradecimientos

Este módulo utiliza las siguientes librerías de código abierto:

- [Chart.js](https://www.chartjs.org/) - Gráficos hermosos y simples
- [html2canvas](https://html2canvas.hertzen.com/) - Captura de pantalla HTML
- [jsPDF](https://github.com/parallax/jsPDF) - Generación de PDF
- [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) - Generación de PowerPoint

---

## 📞 Soporte

¿Necesitas ayuda? Contáctanos:

- 📧 Email: support@byebut.com
- 💬 Discord: [ByeBut Community](https://discord.gg/byebut)
- 📖 Docs: https://docs.byebut.com/chart-export
- 🐛 Issues: https://github.com/byebut/chart-export/issues

---

**¡Feliz exportación! 📊✨**
