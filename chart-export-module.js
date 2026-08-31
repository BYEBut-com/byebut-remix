/**
 * ByeBut - Módulo Extraordinario de Exportación de Gráficos
 * Sistema completo para exportar gráficos del dashboard en múltiples formatos
 * @version 1.0.0
 * @author ByeBut Team
 * @requires Chart.js, html2canvas, jsPDF, PptxGenJS
 */

class ChartExportModule {
    constructor(config = {}) {
        this.config = {
            watermark: config.watermark || 'ByeBut Analytics',
            logoUrl: config.logoUrl || null,
            brandColor: config.brandColor || '#2563eb',
            defaultResolution: config.defaultResolution || 2, // 2x para alta calidad
            ...config
        };

        // Estado del módulo
        this.charts = new Map(); // Almacena referencia a los gráficos Chart.js
        this.customPalettes = this.initializePalettes();
        this.exportQueue = [];
        this.isExporting = false;

        // Cargar librerías necesarias si no están disponibles
        this.loadDependencies();
    }

    /**
     * Inicializa paletas de colores predefinidas
     */
    initializePalettes() {
        return {
            default: ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#14b8a6'],
            ocean: ['#0077be', '#00a8e8', '#00c9ff', '#007ea7', '#003459', '#0096c7', '#48cae4', '#90e0ef'],
            sunset: ['#ff6b6b', '#ee5a6f', '#f06595', '#cc5de8', '#845ef7', '#5c7cfa', '#339af0', '#22b8cf'],
            forest: ['#2d6a4f', '#40916c', '#52b788', '#74c69d', '#95d5b2', '#b7e4c7', '#d8f3dc', '#081c15'],
            corporate: ['#1e3a8a', '#1e40af', '#2563eb', '#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe', '#dbeafe'],
            monochrome: ['#1f2937', '#374151', '#4b5563', '#6b7280', '#9ca3af', '#d1d5db', '#e5e7eb', '#f3f4f6'],
            vibrant: ['#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#4f46e5', '#9333ea', '#db2777'],
            pastel: ['#fecaca', '#fed7aa', '#fef3c7', '#d9f99d', '#bfdbfe', '#ddd6fe', '#fbcfe8', '#fce7f3']
        };
    }

    /**
     * Carga dependencias dinámicamente si no están disponibles
     */
    async loadDependencies() {
        const dependencies = [
            {
                name: 'html2canvas',
                check: () => typeof html2canvas !== 'undefined',
                url: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'
            },
            {
                name: 'jsPDF',
                check: () => typeof jspdf !== 'undefined',
                url: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
            },
            {
                name: 'PptxGenJS',
                check: () => typeof PptxGenJS !== 'undefined',
                url: 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js'
            }
        ];

        const loadScript = (url) => {
            return new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = url;
                script.onload = resolve;
                script.onerror = reject;
                document.head.appendChild(script);
            });
        };

        for (const dep of dependencies) {
            if (!dep.check()) {
                console.log(`Cargando ${dep.name}...`);
                try {
                    await loadScript(dep.url);
                    console.log(`${dep.name} cargado exitosamente`);
                } catch (error) {
                    console.warn(`No se pudo cargar ${dep.name}:`, error);
                }
            }
        }
    }

    /**
     * Registra un gráfico Chart.js para exportación
     */
    registerChart(chartId, chartInstance, metadata = {}) {
        this.charts.set(chartId, {
            instance: chartInstance,
            metadata: {
                title: metadata.title || chartId,
                description: metadata.description || '',
                category: metadata.category || 'general',
                ...metadata
            }
        });
    }

    /**
     * Descubre automáticamente todos los gráficos Chart.js en la página
     */
    autoDiscoverCharts() {
        const canvases = document.querySelectorAll('canvas');
        let discovered = 0;

        canvases.forEach((canvas, index) => {
            const chartInstance = Chart.getChart(canvas);
            if (chartInstance) {
                const chartId = canvas.id || `chart-${index}`;
                const title = canvas.closest('.chart-card')?.querySelector('.chart-title')?.textContent || chartId;
                
                this.registerChart(chartId, chartInstance, { title });
                discovered++;
            }
        });

        console.log(`✓ Descubiertos ${discovered} gráficos Chart.js`);
        return discovered;
    }

    /**
     * Muestra el modal de exportación
     */
    showExportModal(chartId = null) {
        // Si ya existe el modal, solo mostrarlo
        let modal = document.getElementById('chart-export-modal');
        if (modal) {
            modal.style.display = 'flex';
            this.populateChartSelector(chartId);
            return;
        }

        // Crear modal nuevo
        modal = this.createExportModal();
        document.body.appendChild(modal);
        this.populateChartSelector(chartId);
        this.attachModalEventListeners();
        
        // Animar entrada
        setTimeout(() => modal.classList.add('show'), 10);
    }

    /**
     * Crea el modal de exportación
     */
    createExportModal() {
        const modal = document.createElement('div');
        modal.id = 'chart-export-modal';
        modal.className = 'export-modal';
        modal.innerHTML = `
            <div class="export-modal-overlay" onclick="window.chartExporter.closeExportModal()"></div>
            <div class="export-modal-content">
                <!-- Header -->
                <div class="export-modal-header">
                    <h2>📊 Exportar Gráficos</h2>
                    <button class="modal-close-btn" onclick="window.chartExporter.closeExportModal()">✕</button>
                </div>

                <!-- Tabs -->
                <div class="export-tabs">
                    <button class="export-tab active" data-tab="single">Gráfico Individual</button>
                    <button class="export-tab" data-tab="batch">Exportación en Lote</button>
                    <button class="export-tab" data-tab="report">Reporte Completo</button>
                </div>

                <!-- Tab: Single Chart -->
                <div class="export-tab-content active" data-tab-content="single">
                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">📈</span>
                            Seleccionar Gráfico:
                        </label>
                        <select id="chart-selector" class="export-select">
                            <option value="">-- Seleccione un gráfico --</option>
                        </select>
                    </div>

                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">📄</span>
                            Formato de Exportación:
                        </label>
                        <div class="format-grid">
                            <button class="format-btn" data-format="png">
                                <span class="format-icon">🖼️</span>
                                <span class="format-name">PNG</span>
                                <span class="format-desc">Imagen Alta Res</span>
                            </button>
                            <button class="format-btn" data-format="svg">
                                <span class="format-icon">📐</span>
                                <span class="format-name">SVG</span>
                                <span class="format-desc">Vectorial</span>
                            </button>
                            <button class="format-btn" data-format="pdf">
                                <span class="format-icon">📑</span>
                                <span class="format-name">PDF</span>
                                <span class="format-desc">Documento</span>
                            </button>
                            <button class="format-btn" data-format="json">
                                <span class="format-icon">{ }</span>
                                <span class="format-name">JSON</span>
                                <span class="format-desc">Datos Raw</span>
                            </button>
                            <button class="format-btn" data-format="csv">
                                <span class="format-icon">📊</span>
                                <span class="format-name">CSV</span>
                                <span class="format-desc">Tabla</span>
                            </button>
                        </div>
                    </div>

                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">⚙️</span>
                            Opciones de Personalización:
                        </label>
                        
                        <div class="options-grid">
                            <div class="option-group">
                                <label>Resolución:</label>
                                <select id="resolution-select" class="export-input">
                                    <option value="1">1x (Standard)</option>
                                    <option value="2" selected>2x (HD)</option>
                                    <option value="3">3x (Full HD)</option>
                                    <option value="4">4x (4K)</option>
                                </select>
                            </div>

                            <div class="option-group">
                                <label>Ancho (px):</label>
                                <input type="number" id="width-input" class="export-input" value="1920" min="400" max="7680">
                            </div>

                            <div class="option-group">
                                <label>Alto (px):</label>
                                <input type="number" id="height-input" class="export-input" value="1080" min="300" max="4320">
                            </div>

                            <div class="option-group">
                                <label>Fondo:</label>
                                <select id="background-select" class="export-input">
                                    <option value="transparent">Transparente</option>
                                    <option value="white" selected>Blanco</option>
                                    <option value="dark">Oscuro</option>
                                    <option value="custom">Personalizado</option>
                                </select>
                            </div>

                            <div class="option-group full-width">
                                <label>Paleta de Colores:</label>
                                <select id="palette-select" class="export-input">
                                    <option value="default">Por Defecto</option>
                                    <option value="ocean">Ocean</option>
                                    <option value="sunset">Sunset</option>
                                    <option value="forest">Forest</option>
                                    <option value="corporate">Corporate</option>
                                    <option value="monochrome">Monocromático</option>
                                    <option value="vibrant">Vibrante</option>
                                    <option value="pastel">Pastel</option>
                                </select>
                            </div>
                        </div>

                        <div class="checkbox-group">
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-legend" checked>
                                <span>Incluir Leyenda</span>
                            </label>
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-title" checked>
                                <span>Incluir Título</span>
                            </label>
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-watermark" checked>
                                <span>Marca de Agua</span>
                            </label>
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-logo">
                                <span>Incluir Logo</span>
                            </label>
                        </div>
                    </div>

                    <!-- Preview -->
                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">👁️</span>
                            Vista Previa:
                        </label>
                        <div id="export-preview" class="export-preview">
                            <div class="preview-placeholder">
                                <span class="preview-icon">🖼️</span>
                                <p>Selecciona un gráfico para ver la vista previa</p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Tab: Batch Export -->
                <div class="export-tab-content" data-tab-content="batch">
                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">☑️</span>
                            Seleccionar Gráficos:
                        </label>
                        <div class="chart-checklist" id="chart-checklist">
                            <!-- Se llena dinámicamente -->
                        </div>
                        <div class="batch-actions">
                            <button class="btn-secondary" onclick="window.chartExporter.selectAllCharts(true)">Seleccionar Todos</button>
                            <button class="btn-secondary" onclick="window.chartExporter.selectAllCharts(false)">Deseleccionar Todos</button>
                        </div>
                    </div>

                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">📦</span>
                            Formato del Lote:
                        </label>
                        <select id="batch-format" class="export-select">
                            <option value="png">PNG (Múltiples archivos)</option>
                            <option value="pdf">PDF (Documento unificado)</option>
                            <option value="pptx">PowerPoint (Slides)</option>
                            <option value="zip-mixed">ZIP (Formatos mixtos)</option>
                        </select>
                    </div>

                    <div class="progress-container" id="batch-progress" style="display: none;">
                        <div class="progress-bar">
                            <div class="progress-fill" id="progress-fill"></div>
                        </div>
                        <div class="progress-text" id="progress-text">Exportando gráficos...</div>
                    </div>
                </div>

                <!-- Tab: Full Report -->
                <div class="export-tab-content" data-tab-content="report">
                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">📄</span>
                            Template de Reporte:
                        </label>
                        <select id="report-template" class="export-select">
                            <option value="executive">Resumen Ejecutivo</option>
                            <option value="technical">Reporte Técnico Completo</option>
                            <option value="presentation">Presentación de Inversores</option>
                            <option value="custom">Personalizado</option>
                        </select>
                    </div>

                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">📑</span>
                            Secciones a Incluir:
                        </label>
                        <div class="checkbox-group">
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-cover" checked>
                                <span>Portada</span>
                            </label>
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-summary" checked>
                                <span>Resumen Ejecutivo</span>
                            </label>
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-metrics" checked>
                                <span>Métricas Principales</span>
                            </label>
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-charts" checked>
                                <span>Todos los Gráficos</span>
                            </label>
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-tables" checked>
                                <span>Tablas de Datos</span>
                            </label>
                            <label class="checkbox-label">
                                <input type="checkbox" id="include-notes">
                                <span>Notas y Metodología</span>
                            </label>
                        </div>
                    </div>

                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">🎨</span>
                            Información del Reporte:
                        </label>
                        <div class="options-grid">
                            <div class="option-group full-width">
                                <label>Título del Reporte:</label>
                                <input type="text" id="report-title" class="export-input" 
                                       value="ByeBut - Dashboard de Valoración" placeholder="Título del reporte">
                            </div>
                            <div class="option-group full-width">
                                <label>Autor:</label>
                                <input type="text" id="report-author" class="export-input" 
                                       value="ByeBut Team" placeholder="Nombre del autor">
                            </div>
                            <div class="option-group">
                                <label>Fecha:</label>
                                <input type="date" id="report-date" class="export-input" 
                                       value="${new Date().toISOString().split('T')[0]}">
                            </div>
                        </div>
                    </div>

                    <div class="export-section">
                        <label class="export-label">
                            <span class="label-icon">🎯</span>
                            Ordenar Gráficos:
                        </label>
                        <div id="chart-order-list" class="chart-order-list">
                            <!-- Se llena dinámicamente con drag & drop -->
                        </div>
                    </div>
                </div>

                <!-- Footer Actions -->
                <div class="export-modal-footer">
                    <button class="btn-secondary" onclick="window.chartExporter.closeExportModal()">Cancelar</button>
                    <button class="btn-primary" id="export-execute-btn" onclick="window.chartExporter.executeExport()">
                        <span class="btn-icon">⬇️</span>
                        Exportar
                    </button>
                </div>
            </div>
        `;

        // Inyectar estilos
        this.injectModalStyles();

        return modal;
    }

    /**
     * Puebla el selector de gráficos
     */
    populateChartSelector(selectedChartId = null) {
        const selector = document.getElementById('chart-selector');
        const checklist = document.getElementById('chart-checklist');
        const orderList = document.getElementById('chart-order-list');

        if (!selector) return;

        // Limpiar
        selector.innerHTML = '<option value="">-- Seleccione un gráfico --</option>';
        if (checklist) checklist.innerHTML = '';
        if (orderList) orderList.innerHTML = '';

        // Llenar con gráficos registrados
        this.charts.forEach((chartData, chartId) => {
            const title = chartData.metadata.title;

            // Selector simple
            const option = document.createElement('option');
            option.value = chartId;
            option.textContent = title;
            if (chartId === selectedChartId) option.selected = true;
            selector.appendChild(option);

            // Checklist para batch
            if (checklist) {
                const checkItem = document.createElement('label');
                checkItem.className = 'checkbox-label';
                checkItem.innerHTML = `
                    <input type="checkbox" class="batch-chart-check" value="${chartId}" checked>
                    <span>${title}</span>
                `;
                checklist.appendChild(checkItem);
            }

            // Lista ordenable para reporte
            if (orderList) {
                const orderItem = document.createElement('div');
                orderItem.className = 'order-item';
                orderItem.draggable = true;
                orderItem.dataset.chartId = chartId;
                orderItem.innerHTML = `
                    <span class="drag-handle">⋮⋮</span>
                    <span class="order-title">${title}</span>
                    <span class="order-actions">
                        <button class="order-up" onclick="window.chartExporter.moveChartUp('${chartId}')">↑</button>
                        <button class="order-down" onclick="window.chartExporter.moveChartDown('${chartId}')">↓</button>
                    </span>
                `;
                orderList.appendChild(orderItem);
            }
        });

        // Activar drag & drop en orderList
        if (orderList) {
            this.enableDragAndDrop(orderList);
        }
    }

    /**
     * Habilita drag & drop para reordenar gráficos
     */
    enableDragAndDrop(container) {
        let draggedElement = null;

        container.addEventListener('dragstart', (e) => {
            draggedElement = e.target.closest('.order-item');
            if (draggedElement) {
                draggedElement.classList.add('dragging');
            }
        });

        container.addEventListener('dragend', (e) => {
            if (draggedElement) {
                draggedElement.classList.remove('dragging');
                draggedElement = null;
            }
        });

        container.addEventListener('dragover', (e) => {
            e.preventDefault();
            const afterElement = this.getDragAfterElement(container, e.clientY);
            const draggingElement = container.querySelector('.dragging');
            if (draggingElement) {
                if (afterElement == null) {
                    container.appendChild(draggingElement);
                } else {
                    container.insertBefore(draggingElement, afterElement);
                }
            }
        });
    }

    /**
     * Determina el elemento después del cual insertar
     */
    getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll('.order-item:not(.dragging)')];

        return draggableElements.reduce((closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;
            if (offset < 0 && offset > closest.offset) {
                return { offset: offset, element: child };
            } else {
                return closest;
            }
        }, { offset: Number.NEGATIVE_INFINITY }).element;
    }

    /**
     * Mueve un gráfico hacia arriba en el orden
     */
    moveChartUp(chartId) {
        const orderList = document.getElementById('chart-order-list');
        const item = orderList.querySelector(`[data-chart-id="${chartId}"]`);
        const prev = item?.previousElementSibling;
        if (prev) {
            orderList.insertBefore(item, prev);
        }
    }

    /**
     * Mueve un gráfico hacia abajo en el orden
     */
    moveChartDown(chartId) {
        const orderList = document.getElementById('chart-order-list');
        const item = orderList.querySelector(`[data-chart-id="${chartId}"]`);
        const next = item?.nextElementSibling;
        if (next) {
            orderList.insertBefore(next, item);
        }
    }

    /**
     * Selecciona/deselecciona todos los gráficos en batch
     */
    selectAllCharts(select) {
        const checkboxes = document.querySelectorAll('.batch-chart-check');
        checkboxes.forEach(cb => cb.checked = select);
    }

    /**
     * Adjunta event listeners al modal
     */
    attachModalEventListeners() {
        // Tabs
        const tabs = document.querySelectorAll('.export-tab');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => this.switchTab(tab.dataset.tab));
        });

        // Chart selector - actualizar preview
        const chartSelector = document.getElementById('chart-selector');
        if (chartSelector) {
            chartSelector.addEventListener('change', (e) => this.updatePreview(e.target.value));
        }

        // Format buttons
        const formatBtns = document.querySelectorAll('.format-btn');
        formatBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                formatBtns.forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
            });
        });

        // Opciones que afectan el preview
        const previewTriggers = [
            'resolution-select', 'width-input', 'height-input', 
            'background-select', 'palette-select', 'include-legend', 
            'include-title', 'include-watermark'
        ];
        previewTriggers.forEach(id => {
            const element = document.getElementById(id);
            if (element) {
                element.addEventListener('change', () => {
                    const chartId = document.getElementById('chart-selector')?.value;
                    if (chartId) this.updatePreview(chartId);
                });
            }
        });
    }

    /**
     * Cambia de tab
     */
    switchTab(tabName) {
        // Actualizar botones de tab
        document.querySelectorAll('.export-tab').forEach(tab => {
            tab.classList.toggle('active', tab.dataset.tab === tabName);
        });

        // Actualizar contenido
        document.querySelectorAll('.export-tab-content').forEach(content => {
            content.classList.toggle('active', content.dataset.tabContent === tabName);
        });
    }

    /**
     * Actualiza la vista previa del gráfico
     */
    async updatePreview(chartId) {
        const preview = document.getElementById('export-preview');
        if (!preview || !chartId) return;

        const chartData = this.charts.get(chartId);
        if (!chartData) return;

        preview.innerHTML = '<div class="preview-loading">⏳ Generando vista previa...</div>';

        try {
            // Obtener opciones actuales
            const options = this.getExportOptions();
            
            // Clonar el canvas del gráfico
            const originalCanvas = chartData.instance.canvas;
            const clonedCanvas = await this.cloneChartCanvas(chartData.instance, options);

            // Mostrar en preview
            preview.innerHTML = '';
            const previewWrapper = document.createElement('div');
            previewWrapper.className = 'preview-wrapper';
            previewWrapper.style.maxWidth = '100%';
            previewWrapper.style.maxHeight = '400px';
            previewWrapper.style.overflow = 'auto';
            previewWrapper.style.display = 'flex';
            previewWrapper.style.justifyContent = 'center';
            previewWrapper.style.alignItems = 'center';
            previewWrapper.style.background = options.background === 'transparent' ? 
                'linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc), linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc)' : 
                this.getBackgroundColor(options.background);
            previewWrapper.style.backgroundSize = '20px 20px';
            previewWrapper.style.backgroundPosition = '0 0, 10px 10px';

            clonedCanvas.style.maxWidth = '100%';
            clonedCanvas.style.maxHeight = '100%';
            clonedCanvas.style.objectFit = 'contain';

            previewWrapper.appendChild(clonedCanvas);
            preview.appendChild(previewWrapper);

        } catch (error) {
            console.error('Error generando preview:', error);
            preview.innerHTML = `
                <div class="preview-error">
                    <span class="preview-icon">⚠️</span>
                    <p>Error generando vista previa</p>
                </div>
            `;
        }
    }

    /**
     * Obtiene las opciones de exportación actuales del modal
     */
    getExportOptions() {
        return {
            resolution: parseFloat(document.getElementById('resolution-select')?.value || 2),
            width: parseInt(document.getElementById('width-input')?.value || 1920),
            height: parseInt(document.getElementById('height-input')?.value || 1080),
            background: document.getElementById('background-select')?.value || 'white',
            palette: document.getElementById('palette-select')?.value || 'default',
            includeLegend: document.getElementById('include-legend')?.checked ?? true,
            includeTitle: document.getElementById('include-title')?.checked ?? true,
            includeWatermark: document.getElementById('include-watermark')?.checked ?? true,
            includeLogo: document.getElementById('include-logo')?.checked ?? false
        };
    }

    /**
     * Obtiene el color de fondo
     */
    getBackgroundColor(background) {
        const colors = {
            white: '#ffffff',
            dark: '#1e293b',
            transparent: 'transparent',
            custom: '#f8fafc'
        };
        return colors[background] || colors.white;
    }

    /**
     * Clona y personaliza un canvas de Chart.js
     */
    async cloneChartCanvas(chartInstance, options) {
        // Crear canvas temporal
        const tempCanvas = document.createElement('canvas');
        const scale = options.resolution;
        tempCanvas.width = options.width * scale;
        tempCanvas.height = options.height * scale;
        const ctx = tempCanvas.getContext('2d');

        // Escalar contexto para resolución
        ctx.scale(scale, scale);

        // Aplicar fondo
        if (options.background !== 'transparent') {
            ctx.fillStyle = this.getBackgroundColor(options.background);
            ctx.fillRect(0, 0, options.width, options.height);
        }

        // Clonar configuración del gráfico
        const originalConfig = chartInstance.config;
        const clonedConfig = JSON.parse(JSON.stringify(originalConfig));

        // Aplicar paleta de colores
        if (options.palette !== 'default') {
            this.applyPalette(clonedConfig, options.palette);
        }

        // Modificar opciones según configuración
        if (!options.includeLegend && clonedConfig.options?.plugins?.legend) {
            clonedConfig.options.plugins.legend.display = false;
        }
        if (!options.includeTitle && clonedConfig.options?.plugins?.title) {
            clonedConfig.options.plugins.title.display = false;
        }

        // Crear gráfico temporal
        const tempChart = new Chart(tempCanvas, clonedConfig);

        // Esperar a que se renderice
        await new Promise(resolve => setTimeout(resolve, 100));

        // Agregar marca de agua si está habilitada
        if (options.includeWatermark) {
            this.addWatermark(ctx, options.width, options.height, scale);
        }

        // Agregar logo si está habilitado
        if (options.includeLogo && this.config.logoUrl) {
            await this.addLogo(ctx, options.width, options.height, scale);
        }

        // Destruir gráfico temporal
        tempChart.destroy();

        return tempCanvas;
    }

    /**
     * Aplica una paleta de colores al config del gráfico
     */
    applyPalette(config, paletteName) {
        const palette = this.customPalettes[paletteName];
        if (!palette) return;

        const datasets = config.data?.datasets;
        if (!datasets) return;

        datasets.forEach((dataset, index) => {
            if (Array.isArray(dataset.backgroundColor)) {
                dataset.backgroundColor = palette;
                dataset.borderColor = palette.map(c => this.adjustBrightness(c, -20));
            } else {
                const color = palette[index % palette.length];
                dataset.backgroundColor = color;
                dataset.borderColor = this.adjustBrightness(color, -20);
            }
        });
    }

    /**
     * Ajusta el brillo de un color hex
     */
    adjustBrightness(hex, percent) {
        const num = parseInt(hex.slice(1), 16);
        const amt = Math.round(2.55 * percent);
        const R = Math.min(255, Math.max(0, (num >> 16) + amt));
        const G = Math.min(255, Math.max(0, (num >> 8 & 0x00FF) + amt));
        const B = Math.min(255, Math.max(0, (num & 0x0000FF) + amt));
        return `#${(0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1)}`;
    }

    /**
     * Agrega marca de agua al canvas
     */
    addWatermark(ctx, width, height, scale) {
        ctx.save();
        ctx.scale(1/scale, 1/scale); // Compensar escala

        const text = this.config.watermark;
        const fontSize = 14 * scale;
        ctx.font = `${fontSize}px Arial`;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        
        const x = (width * scale) - (10 * scale);
        const y = (height * scale) - (10 * scale);
        ctx.fillText(text, x, y);

        ctx.restore();
    }

    /**
     * Agrega logo al canvas
     */
    async addLogo(ctx, width, height, scale) {
        return new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                ctx.save();
                ctx.scale(1/scale, 1/scale);

                const logoSize = 50 * scale;
                const x = 10 * scale;
                const y = 10 * scale;
                ctx.drawImage(img, x, y, logoSize, logoSize);

                ctx.restore();
                resolve();
            };
            img.onerror = () => {
                console.warn('No se pudo cargar el logo');
                resolve();
            };
            img.src = this.config.logoUrl;
        });
    }

    /**
     * Ejecuta la exportación según el tab activo
     */
    async executeExport() {
        const activeTab = document.querySelector('.export-tab.active')?.dataset.tab;

        switch (activeTab) {
            case 'single':
                await this.exportSingleChart();
                break;
            case 'batch':
                await this.exportBatch();
                break;
            case 'report':
                await this.exportReport();
                break;
            default:
                alert('Por favor selecciona un tipo de exportación');
        }
    }

    /**
     * Exporta un solo gráfico
     */
    async exportSingleChart() {
        const chartId = document.getElementById('chart-selector')?.value;
        if (!chartId) {
            alert('Por favor selecciona un gráfico');
            return;
        }

        const selectedFormat = document.querySelector('.format-btn.selected');
        if (!selectedFormat) {
            alert('Por favor selecciona un formato');
            return;
        }

        const format = selectedFormat.dataset.format;
        const chartData = this.charts.get(chartId);
        const options = this.getExportOptions();

        try {
            this.showLoading('Exportando gráfico...');

            switch (format) {
                case 'png':
                    await this.exportToPNG(chartData, options);
                    break;
                case 'svg':
                    await this.exportToSVG(chartData, options);
                    break;
                case 'pdf':
                    await this.exportSingleToPDF(chartData, options);
                    break;
                case 'json':
                    this.exportToJSON(chartData);
                    break;
                case 'csv':
                    this.exportToCSV(chartData);
                    break;
            }

            this.hideLoading();
            this.showSuccess('✓ Gráfico exportado exitosamente');

        } catch (error) {
            console.error('Error exportando:', error);
            this.hideLoading();
            alert('Error al exportar el gráfico: ' + error.message);
        }
    }

    /**
     * Exporta a PNG
     */
    async exportToPNG(chartData, options) {
        const canvas = await this.cloneChartCanvas(chartData.instance, options);
        const dataUrl = canvas.toDataURL('image/png');
        this.downloadFile(dataUrl, `${this.sanitizeFilename(chartData.metadata.title)}.png`);
    }

    /**
     * Exporta a SVG
     */
    async exportToSVG(chartData, options) {
        // Chart.js no soporta SVG nativamente, usamos canvas2svg o conversión
        alert('Exportación SVG: En Chart.js se requiere una librería adicional como canvas2svg. ' +
              'Por ahora, exporta como PNG de alta resolución (4x) para mantener calidad vectorial.');
    }

    /**
     * Exporta un gráfico individual a PDF
     */
    async exportSingleToPDF(chartData, options) {
        if (typeof jspdf === 'undefined') {
            alert('jsPDF no está cargado. Por favor recarga la página.');
            return;
        }

        const { jsPDF } = jspdf;
        const pdf = new jsPDF({
            orientation: options.width > options.height ? 'landscape' : 'portrait',
            unit: 'px',
            format: [options.width, options.height]
        });

        const canvas = await this.cloneChartCanvas(chartData.instance, options);
        const imgData = canvas.toDataURL('image/png');

        pdf.addImage(imgData, 'PNG', 0, 0, options.width, options.height);
        pdf.save(`${this.sanitizeFilename(chartData.metadata.title)}.pdf`);
    }

    /**
     * Exporta a JSON
     */
    exportToJSON(chartData) {
        const data = {
            title: chartData.metadata.title,
            type: chartData.instance.config.type,
            data: chartData.instance.data,
            options: chartData.instance.options,
            metadata: chartData.metadata,
            exportedAt: new Date().toISOString()
        };

        const dataStr = JSON.stringify(data, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        this.downloadFile(url, `${this.sanitizeFilename(chartData.metadata.title)}.json`);
    }

    /**
     * Exporta a CSV
     */
    exportToCSV(chartData) {
        const chart = chartData.instance;
        const labels = chart.data.labels || [];
        const datasets = chart.data.datasets || [];

        let csv = 'Label,' + datasets.map(ds => ds.label || 'Dataset').join(',') + '\n';

        labels.forEach((label, index) => {
            const row = [label];
            datasets.forEach(dataset => {
                row.push(dataset.data[index] || '');
            });
            csv += row.join(',') + '\n';
        });

        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        this.downloadFile(url, `${this.sanitizeFilename(chartData.metadata.title)}.csv`);
    }

    /**
     * Exporta múltiples gráficos en lote
     */
    async exportBatch() {
        const selectedCharts = Array.from(document.querySelectorAll('.batch-chart-check:checked'))
            .map(cb => cb.value);

        if (selectedCharts.length === 0) {
            alert('Por favor selecciona al menos un gráfico');
            return;
        }

        const format = document.getElementById('batch-format')?.value || 'png';
        const options = this.getExportOptions();

        try {
            this.showBatchProgress(0, selectedCharts.length);

            switch (format) {
                case 'png':
                    await this.exportBatchPNG(selectedCharts, options);
                    break;
                case 'pdf':
                    await this.exportBatchPDF(selectedCharts, options);
                    break;
                case 'pptx':
                    await this.exportBatchPPTX(selectedCharts, options);
                    break;
                case 'zip-mixed':
                    await this.exportBatchMixed(selectedCharts, options);
                    break;
            }

            this.hideBatchProgress();
            this.showSuccess(`✓ ${selectedCharts.length} gráficos exportados exitosamente`);

        } catch (error) {
            console.error('Error en exportación batch:', error);
            this.hideBatchProgress();
            alert('Error en la exportación: ' + error.message);
        }
    }

    /**
     * Exporta múltiples gráficos como PNG individuales
     */
    async exportBatchPNG(chartIds, options) {
        for (let i = 0; i < chartIds.length; i++) {
            const chartId = chartIds[i];
            const chartData = this.charts.get(chartId);
            if (chartData) {
                await this.exportToPNG(chartData, options);
                this.updateBatchProgress(i + 1, chartIds.length);
                await this.delay(500); // Dar tiempo para descargas
            }
        }
    }

    /**
     * Exporta múltiples gráficos a un PDF unificado
     */
    async exportBatchPDF(chartIds, options) {
        if (typeof jspdf === 'undefined') {
            alert('jsPDF no está cargado');
            return;
        }

        const { jsPDF } = jspdf;
        const pdf = new jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: 'a4'
        });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 10;
        const chartWidth = pageWidth - 2 * margin;
        const chartHeight = pageHeight - 2 * margin;

        for (let i = 0; i < chartIds.length; i++) {
            const chartId = chartIds[i];
            const chartData = this.charts.get(chartId);
            
            if (chartData) {
                if (i > 0) pdf.addPage();

                const canvas = await this.cloneChartCanvas(chartData.instance, options);
                const imgData = canvas.toDataURL('image/png');

                pdf.addImage(imgData, 'PNG', margin, margin, chartWidth, chartHeight);
                
                // Agregar título
                pdf.setFontSize(16);
                pdf.setTextColor(0, 0, 0);
                pdf.text(chartData.metadata.title, pageWidth / 2, margin - 3, { align: 'center' });

                this.updateBatchProgress(i + 1, chartIds.length);
            }
        }

        pdf.save('byebut-charts-export.pdf');
    }

    /**
     * Exporta múltiples gráficos a PowerPoint
     */
    async exportBatchPPTX(chartIds, options) {
        if (typeof PptxGenJS === 'undefined') {
            alert('PptxGenJS no está cargado');
            return;
        }

        const pptx = new PptxGenJS();
        pptx.author = 'ByeBut';
        pptx.title = 'Dashboard Export';

        for (let i = 0; i < chartIds.length; i++) {
            const chartId = chartIds[i];
            const chartData = this.charts.get(chartId);
            
            if (chartData) {
                const slide = pptx.addSlide();
                
                // Agregar título
                slide.addText(chartData.metadata.title, {
                    x: 0.5,
                    y: 0.3,
                    w: 9,
                    h: 0.5,
                    fontSize: 24,
                    bold: true,
                    color: this.config.brandColor
                });

                // Agregar gráfico
                const canvas = await this.cloneChartCanvas(chartData.instance, options);
                const imgData = canvas.toDataURL('image/png');

                slide.addImage({
                    data: imgData,
                    x: 0.5,
                    y: 1.2,
                    w: 9,
                    h: 5
                });

                this.updateBatchProgress(i + 1, chartIds.length);
            }
        }

        await pptx.writeFile({ fileName: 'byebut-charts-presentation.pptx' });
    }

    /**
     * Exporta en formatos mixtos (ZIP)
     */
    async exportBatchMixed(chartIds, options) {
        alert('Exportación ZIP con formatos mixtos requiere una librería como JSZip. ' +
              'Por ahora exporta en formato individual (PNG, PDF o PPTX).');
    }

    /**
     * Exporta reporte completo
     */
    async exportReport() {
        const template = document.getElementById('report-template')?.value || 'executive';
        const reportTitle = document.getElementById('report-title')?.value || 'ByeBut Dashboard';
        const reportAuthor = document.getElementById('report-author')?.value || 'ByeBut Team';
        const reportDate = document.getElementById('report-date')?.value || new Date().toISOString().split('T')[0];

        const sections = {
            cover: document.getElementById('include-cover')?.checked ?? true,
            summary: document.getElementById('include-summary')?.checked ?? true,
            metrics: document.getElementById('include-metrics')?.checked ?? true,
            charts: document.getElementById('include-charts')?.checked ?? true,
            tables: document.getElementById('include-tables')?.checked ?? true,
            notes: document.getElementById('include-notes')?.checked ?? false
        };

        // Obtener orden de gráficos
        const chartOrder = Array.from(document.querySelectorAll('#chart-order-list .order-item'))
            .map(item => item.dataset.chartId);

        try {
            this.showLoading('Generando reporte completo...');

            await this.generatePDFReport({
                template,
                title: reportTitle,
                author: reportAuthor,
                date: reportDate,
                sections,
                chartOrder
            });

            this.hideLoading();
            this.showSuccess('✓ Reporte generado exitosamente');

        } catch (error) {
            console.error('Error generando reporte:', error);
            this.hideLoading();
            alert('Error al generar el reporte: ' + error.message);
        }
    }

    /**
     * Genera un reporte PDF completo
     */
    async generatePDFReport(config) {
        if (typeof jspdf === 'undefined') {
            alert('jsPDF no está cargado');
            return;
        }

        const { jsPDF } = jspdf;
        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'mm',
            format: 'a4'
        });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 20;

        let yPos = margin;

        // Portada
        if (config.sections.cover) {
            pdf.setFontSize(32);
            pdf.setFont(undefined, 'bold');
            pdf.text(config.title, pageWidth / 2, 80, { align: 'center' });

            pdf.setFontSize(16);
            pdf.setFont(undefined, 'normal');
            pdf.text(config.author, pageWidth / 2, 100, { align: 'center' });
            pdf.text(config.date, pageWidth / 2, 110, { align: 'center' });

            // Logo placeholder
            pdf.setFillColor(37, 99, 235);
            pdf.rect(pageWidth / 2 - 15, 30, 30, 30, 'F');

            pdf.addPage();
            yPos = margin;
        }

        // Resumen Ejecutivo
        if (config.sections.summary) {
            pdf.setFontSize(20);
            pdf.setFont(undefined, 'bold');
            pdf.text('Resumen Ejecutivo', margin, yPos);
            yPos += 10;

            pdf.setFontSize(11);
            pdf.setFont(undefined, 'normal');
            const summaryText = 'Este reporte presenta un análisis completo del dashboard de valoración de ByeBut, ' +
                'incluyendo métricas técnicas, financieras y proyecciones de crecimiento.';
            const lines = pdf.splitTextToSize(summaryText, pageWidth - 2 * margin);
            pdf.text(lines, margin, yPos);
            yPos += lines.length * 7;

            if (yPos > pageHeight - 40) {
                pdf.addPage();
                yPos = margin;
            }
        }

        // Métricas principales
        if (config.sections.metrics) {
            yPos += 10;
            pdf.setFontSize(18);
            pdf.setFont(undefined, 'bold');
            pdf.text('Métricas Principales', margin, yPos);
            yPos += 10;

            // Obtener métricas del dashboard
            const metrics = this.extractMetricsFromDashboard();
            pdf.setFontSize(10);
            pdf.setFont(undefined, 'normal');

            metrics.forEach(metric => {
                pdf.text(`${metric.label}: ${metric.value}`, margin, yPos);
                yPos += 7;
            });

            if (yPos > pageHeight - 40) {
                pdf.addPage();
                yPos = margin;
            }
        }

        // Gráficos
        if (config.sections.charts) {
            const chartIds = config.chartOrder.length > 0 ? config.chartOrder : Array.from(this.charts.keys());
            const options = this.getExportOptions();

            for (let i = 0; i < chartIds.length; i++) {
                const chartId = chartIds[i];
                const chartData = this.charts.get(chartId);
                
                if (chartData) {
                    // Nueva página para cada gráfico
                    if (i > 0 || yPos > margin + 20) {
                        pdf.addPage();
                        yPos = margin;
                    }

                    // Título del gráfico
                    pdf.setFontSize(14);
                    pdf.setFont(undefined, 'bold');
                    pdf.text(chartData.metadata.title, margin, yPos);
                    yPos += 10;

                    // Renderizar gráfico
                    const canvas = await this.cloneChartCanvas(chartData.instance, options);
                    const imgData = canvas.toDataURL('image/png');

                    const imgWidth = pageWidth - 2 * margin;
                    const imgHeight = (imgWidth * canvas.height) / canvas.width;

                    pdf.addImage(imgData, 'PNG', margin, yPos, imgWidth, Math.min(imgHeight, pageHeight - yPos - margin));
                    yPos += imgHeight + 10;
                }
            }
        }

        // Tablas
        if (config.sections.tables) {
            pdf.addPage();
            yPos = margin;

            pdf.setFontSize(18);
            pdf.setFont(undefined, 'bold');
            pdf.text('Datos Tabulares', margin, yPos);
            yPos += 10;

            // Extraer tablas del dashboard
            const tables = this.extractTablesFromDashboard();
            pdf.setFontSize(9);
            
            tables.forEach(table => {
                if (yPos > pageHeight - 40) {
                    pdf.addPage();
                    yPos = margin;
                }

                pdf.setFont(undefined, 'bold');
                pdf.text(table.title, margin, yPos);
                yPos += 7;

                // Renderizar tabla simple
                pdf.setFont(undefined, 'normal');
                table.rows.forEach(row => {
                    if (yPos > pageHeight - 20) {
                        pdf.addPage();
                        yPos = margin;
                    }
                    pdf.text(row, margin, yPos);
                    yPos += 5;
                });

                yPos += 10;
            });
        }

        // Notas y metodología
        if (config.sections.notes) {
            pdf.addPage();
            yPos = margin;

            pdf.setFontSize(18);
            pdf.setFont(undefined, 'bold');
            pdf.text('Notas y Metodología', margin, yPos);
            yPos += 10;

            pdf.setFontSize(10);
            pdf.setFont(undefined, 'normal');
            const notes = 'Metodologías aplicadas: COCOMO II, Function Points, DCF, Berkus, Scorecard. ' +
                'Los datos han sido recopilados del workspace real y calculados con parámetros ajustados por IA.';
            const noteLines = pdf.splitTextToSize(notes, pageWidth - 2 * margin);
            pdf.text(noteLines, margin, yPos);
        }

        pdf.save(`${this.sanitizeFilename(config.title)}.pdf`);
    }

    /**
     * Extrae métricas del dashboard actual
     */
    extractMetricsFromDashboard() {
        const metrics = [];
        
        document.querySelectorAll('.metric-card').forEach(card => {
            const label = card.querySelector('.metric-label')?.textContent || '';
            const value = card.querySelector('.metric-value')?.textContent || '';
            if (label && value) {
                metrics.push({ label, value });
            }
        });

        return metrics;
    }

    /**
     * Extrae tablas del dashboard
     */
    extractTablesFromDashboard() {
        const tables = [];

        document.querySelectorAll('table').forEach((table, index) => {
            const title = table.closest('.table-card')?.querySelector('h3')?.textContent || `Tabla ${index + 1}`;
            const rows = [];

            table.querySelectorAll('tr').forEach(tr => {
                const cells = Array.from(tr.querySelectorAll('th, td')).map(cell => cell.textContent.trim());
                rows.push(cells.join(' | '));
            });

            if (rows.length > 0) {
                tables.push({ title, rows });
            }
        });

        return tables;
    }

    /**
     * Cierra el modal
     */
    closeExportModal() {
        const modal = document.getElementById('chart-export-modal');
        if (modal) {
            modal.classList.remove('show');
            setTimeout(() => {
                modal.style.display = 'none';
            }, 300);
        }
    }

    /**
     * Muestra indicador de carga
     */
    showLoading(message = 'Procesando...') {
        let loader = document.getElementById('export-loader');
        if (!loader) {
            loader = document.createElement('div');
            loader.id = 'export-loader';
            loader.className = 'export-loader';
            loader.innerHTML = `
                <div class="loader-content">
                    <div class="loader-spinner"></div>
                    <p class="loader-message">${message}</p>
                </div>
            `;
            document.body.appendChild(loader);
        }
        loader.style.display = 'flex';
    }

    /**
     * Oculta indicador de carga
     */
    hideLoading() {
        const loader = document.getElementById('export-loader');
        if (loader) {
            loader.style.display = 'none';
        }
    }

    /**
     * Muestra progreso de exportación batch
     */
    showBatchProgress(current, total) {
        const progressContainer = document.getElementById('batch-progress');
        if (progressContainer) {
            progressContainer.style.display = 'block';
            this.updateBatchProgress(current, total);
        }
    }

    /**
     * Actualiza progreso batch
     */
    updateBatchProgress(current, total) {
        const progressFill = document.getElementById('progress-fill');
        const progressText = document.getElementById('progress-text');
        
        if (progressFill && progressText) {
            const percentage = (current / total) * 100;
            progressFill.style.width = `${percentage}%`;
            progressText.textContent = `Exportando gráfico ${current} de ${total}...`;
        }
    }

    /**
     * Oculta progreso batch
     */
    hideBatchProgress() {
        const progressContainer = document.getElementById('batch-progress');
        if (progressContainer) {
            progressContainer.style.display = 'none';
        }
    }

    /**
     * Muestra mensaje de éxito
     */
    showSuccess(message) {
        const toast = document.createElement('div');
        toast.className = 'export-toast success';
        toast.innerHTML = `
            <span class="toast-icon">✓</span>
            <span class="toast-message">${message}</span>
        `;
        document.body.appendChild(toast);

        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    /**
     * Sanitiza nombres de archivo
     */
    sanitizeFilename(filename) {
        return filename.replace(/[^a-z0-9]/gi, '-').toLowerCase();
    }

    /**
     * Descarga un archivo
     */
    downloadFile(url, filename) {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        // Limpiar URL si es blob
        if (url.startsWith('blob:')) {
            setTimeout(() => URL.revokeObjectURL(url), 100);
        }
    }

    /**
     * Delay helper
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Inyecta estilos del modal
     */
    injectModalStyles() {
        if (document.getElementById('chart-export-styles')) return;

        const style = document.createElement('style');
        style.id = 'chart-export-styles';
        style.textContent = `
            /* Modal */
            .export-modal {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                z-index: 10000;
                display: none;
                align-items: center;
                justify-content: center;
                opacity: 0;
                transition: opacity 0.3s ease;
            }

            .export-modal.show {
                opacity: 1;
            }

            .export-modal-overlay {
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(0, 0, 0, 0.7);
                backdrop-filter: blur(4px);
            }

            .export-modal-content {
                position: relative;
                background: white;
                border-radius: 16px;
                max-width: 900px;
                max-height: 90vh;
                width: 90%;
                overflow-y: auto;
                box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
                animation: slideUp 0.3s ease-out;
            }

            body.dark-mode .export-modal-content {
                background: #1e293b;
                color: #f1f5f9;
            }

            @keyframes slideUp {
                from {
                    transform: translateY(30px);
                    opacity: 0;
                }
                to {
                    transform: translateY(0);
                    opacity: 1;
                }
            }

            .export-modal-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 1.5rem 2rem;
                border-bottom: 2px solid #e5e7eb;
            }

            body.dark-mode .export-modal-header {
                border-bottom-color: #334155;
            }

            .export-modal-header h2 {
                margin: 0;
                font-size: 1.5rem;
                color: #2563eb;
            }

            .modal-close-btn {
                background: none;
                border: none;
                font-size: 1.5rem;
                cursor: pointer;
                color: #64748b;
                width: 32px;
                height: 32px;
                display: flex;
                align-items: center;
                justify-content: center;
                border-radius: 8px;
                transition: all 0.2s;
            }

            .modal-close-btn:hover {
                background: #ef4444;
                color: white;
            }

            /* Tabs */
            .export-tabs {
                display: flex;
                gap: 0.5rem;
                padding: 1rem 2rem 0;
                border-bottom: 2px solid #e5e7eb;
            }

            body.dark-mode .export-tabs {
                border-bottom-color: #334155;
            }

            .export-tab {
                padding: 0.75rem 1.5rem;
                border: none;
                background: transparent;
                color: #64748b;
                font-weight: 600;
                cursor: pointer;
                border-bottom: 3px solid transparent;
                transition: all 0.2s;
            }

            .export-tab:hover {
                color: #2563eb;
            }

            .export-tab.active {
                color: #2563eb;
                border-bottom-color: #2563eb;
            }

            .export-tab-content {
                display: none;
                padding: 2rem;
            }

            .export-tab-content.active {
                display: block;
            }

            /* Sections */
            .export-section {
                margin-bottom: 2rem;
            }

            .export-label {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                font-weight: 700;
                font-size: 1rem;
                margin-bottom: 1rem;
                color: #1e293b;
            }

            body.dark-mode .export-label {
                color: #f1f5f9;
            }

            .label-icon {
                font-size: 1.25rem;
            }

            .export-select, .export-input {
                width: 100%;
                padding: 0.75rem;
                border: 2px solid #e5e7eb;
                border-radius: 8px;
                font-size: 0.95rem;
                transition: border-color 0.2s;
            }

            body.dark-mode .export-select,
            body.dark-mode .export-input {
                background: #0f172a;
                border-color: #334155;
                color: #f1f5f9;
            }

            .export-select:focus,
            .export-input:focus {
                outline: none;
                border-color: #2563eb;
            }

            /* Format Grid */
            .format-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
                gap: 1rem;
            }

            .format-btn {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 0.5rem;
                padding: 1.25rem;
                border: 2px solid #e5e7eb;
                border-radius: 12px;
                background: white;
                cursor: pointer;
                transition: all 0.2s;
            }

            body.dark-mode .format-btn {
                background: #0f172a;
                border-color: #334155;
            }

            .format-btn:hover {
                border-color: #2563eb;
                transform: translateY(-2px);
                box-shadow: 0 4px 12px rgba(37, 99, 235, 0.2);
            }

            .format-btn.selected {
                border-color: #2563eb;
                background: rgba(37, 99, 235, 0.1);
            }

            .format-icon {
                font-size: 2rem;
            }

            .format-name {
                font-weight: 700;
                color: #1e293b;
            }

            body.dark-mode .format-name {
                color: #f1f5f9;
            }

            .format-desc {
                font-size: 0.8rem;
                color: #64748b;
            }

            /* Options Grid */
            .options-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                gap: 1rem;
            }

            .option-group {
                display: flex;
                flex-direction: column;
                gap: 0.5rem;
            }

            .option-group.full-width {
                grid-column: 1 / -1;
            }

            .option-group label {
                font-size: 0.9rem;
                font-weight: 600;
                color: #64748b;
            }

            /* Checkboxes */
            .checkbox-group {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                gap: 0.75rem;
                margin-top: 1rem;
            }

            .checkbox-label {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                cursor: pointer;
                padding: 0.5rem;
                border-radius: 8px;
                transition: background 0.2s;
            }

            .checkbox-label:hover {
                background: rgba(37, 99, 235, 0.05);
            }

            .checkbox-label input[type="checkbox"] {
                width: 18px;
                height: 18px;
                cursor: pointer;
            }

            /* Preview */
            .export-preview {
                min-height: 300px;
                border: 2px dashed #e5e7eb;
                border-radius: 12px;
                display: flex;
                align-items: center;
                justify-content: center;
                background: #f8fafc;
            }

            body.dark-mode .export-preview {
                background: #0f172a;
                border-color: #334155;
            }

            .preview-placeholder {
                text-align: center;
                color: #94a3b8;
            }

            .preview-icon {
                font-size: 4rem;
                display: block;
                margin-bottom: 1rem;
            }

            .preview-loading,
            .preview-error {
                text-align: center;
                padding: 2rem;
            }

            /* Chart Checklist */
            .chart-checklist {
                display: flex;
                flex-direction: column;
                gap: 0.5rem;
                max-height: 300px;
                overflow-y: auto;
                padding: 1rem;
                border: 2px solid #e5e7eb;
                border-radius: 8px;
            }

            body.dark-mode .chart-checklist {
                border-color: #334155;
            }

            .batch-actions {
                display: flex;
                gap: 1rem;
                margin-top: 1rem;
            }

            /* Progress */
            .progress-container {
                margin-top: 1.5rem;
            }

            .progress-bar {
                width: 100%;
                height: 30px;
                background: #e5e7eb;
                border-radius: 15px;
                overflow: hidden;
                margin-bottom: 0.5rem;
            }

            body.dark-mode .progress-bar {
                background: #334155;
            }

            .progress-fill {
                height: 100%;
                background: linear-gradient(90deg, #2563eb, #10b981);
                transition: width 0.3s ease;
                display: flex;
                align-items: center;
                justify-content: flex-end;
                padding-right: 10px;
                color: white;
                font-weight: 700;
            }

            .progress-text {
                text-align: center;
                font-size: 0.9rem;
                color: #64748b;
            }

            /* Chart Order List */
            .chart-order-list {
                display: flex;
                flex-direction: column;
                gap: 0.5rem;
                max-height: 400px;
                overflow-y: auto;
                padding: 1rem;
                border: 2px solid #e5e7eb;
                border-radius: 8px;
            }

            body.dark-mode .chart-order-list {
                border-color: #334155;
            }

            .order-item {
                display: flex;
                align-items: center;
                gap: 0.75rem;
                padding: 0.75rem;
                background: white;
                border: 1px solid #e5e7eb;
                border-radius: 8px;
                cursor: move;
                transition: all 0.2s;
            }

            body.dark-mode .order-item {
                background: #0f172a;
                border-color: #334155;
            }

            .order-item:hover {
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
            }

            .order-item.dragging {
                opacity: 0.5;
            }

            .drag-handle {
                color: #94a3b8;
                font-size: 1.2rem;
                cursor: grab;
            }

            .drag-handle:active {
                cursor: grabbing;
            }

            .order-title {
                flex: 1;
                font-weight: 600;
            }

            .order-actions {
                display: flex;
                gap: 0.25rem;
            }

            .order-up, .order-down {
                width: 28px;
                height: 28px;
                border: 1px solid #e5e7eb;
                background: white;
                border-radius: 6px;
                cursor: pointer;
                transition: all 0.2s;
            }

            body.dark-mode .order-up,
            body.dark-mode .order-down {
                background: #334155;
                border-color: #475569;
            }

            .order-up:hover, .order-down:hover {
                background: #2563eb;
                color: white;
                border-color: #2563eb;
            }

            /* Footer */
            .export-modal-footer {
                display: flex;
                justify-content: flex-end;
                gap: 1rem;
                padding: 1.5rem 2rem;
                border-top: 2px solid #e5e7eb;
            }

            body.dark-mode .export-modal-footer {
                border-top-color: #334155;
            }

            .btn-primary, .btn-secondary {
                padding: 0.75rem 1.5rem;
                border-radius: 8px;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.2s;
                display: flex;
                align-items: center;
                gap: 0.5rem;
            }

            .btn-primary {
                background: #2563eb;
                color: white;
                border: none;
            }

            .btn-primary:hover {
                background: #1e40af;
                transform: translateY(-2px);
                box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
            }

            .btn-secondary {
                background: transparent;
                color: #64748b;
                border: 2px solid #e5e7eb;
            }

            body.dark-mode .btn-secondary {
                border-color: #334155;
                color: #94a3b8;
            }

            .btn-secondary:hover {
                border-color: #2563eb;
                color: #2563eb;
            }

            /* Loader */
            .export-loader {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                z-index: 10001;
                background: rgba(0, 0, 0, 0.8);
                display: none;
                align-items: center;
                justify-content: center;
            }

            .loader-content {
                text-align: center;
                color: white;
            }

            .loader-spinner {
                width: 60px;
                height: 60px;
                border: 4px solid rgba(255, 255, 255, 0.3);
                border-top-color: white;
                border-radius: 50%;
                animation: spin 1s linear infinite;
                margin: 0 auto 1rem;
            }

            @keyframes spin {
                to { transform: rotate(360deg); }
            }

            .loader-message {
                font-size: 1.1rem;
                font-weight: 600;
            }

            /* Toast */
            .export-toast {
                position: fixed;
                bottom: 30px;
                right: 30px;
                z-index: 10002;
                background: white;
                padding: 1rem 1.5rem;
                border-radius: 12px;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
                display: flex;
                align-items: center;
                gap: 0.75rem;
                opacity: 0;
                transform: translateY(20px);
                transition: all 0.3s ease;
            }

            .export-toast.show {
                opacity: 1;
                transform: translateY(0);
            }

            .export-toast.success {
                background: #10b981;
                color: white;
            }

            .toast-icon {
                font-size: 1.5rem;
            }

            .toast-message {
                font-weight: 600;
            }

            /* Responsive */
            @media (max-width: 768px) {
                .export-modal-content {
                    width: 95%;
                    max-height: 95vh;
                }

                .export-tabs {
                    flex-wrap: wrap;
                }

                .format-grid,
                .options-grid,
                .checkbox-group {
                    grid-template-columns: 1fr;
                }

                .export-modal-footer {
                    flex-direction: column;
                }

                .btn-primary, .btn-secondary {
                    width: 100%;
                    justify-content: center;
                }
            }
        `;
        document.head.appendChild(style);
    }
}

// Inicialización automática cuando el DOM esté listo
if (typeof window !== 'undefined') {
    window.ChartExportModule = ChartExportModule;
    
    // Auto-inicializar al cargar la página
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initChartExporter);
    } else {
        initChartExporter();
    }
}

function initChartExporter() {
    window.chartExporter = new ChartExportModule({
        watermark: 'ByeBut Analytics © 2026',
        brandColor: '#2563eb'
    });
    
    // Auto-descubrir gráficos
    window.chartExporter.autoDiscoverCharts();
    
    console.log('✓ Chart Export Module initialized');
}
