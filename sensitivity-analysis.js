/**
 * ByeBut - Módulo de Análisis de Sensibilidad Interactivo
 * Sistema avanzado con sliders multi-parámetro y visualización en tiempo real
 * @version 1.0.0
 * @author ByeBut Team
 */

class SensitivityAnalysis {
    constructor(config = {}) {
        this.config = {
            containerSelector: config.containerSelector || '#sensitivity-container',
            updateCallback: config.updateCallback || null,
            ...config
        };

        // Parámetros por defecto (valores base del negocio)
        this.baseParams = {
            aiFactor: 3.0,           // Factor de aceleración IA
            wacc: 45,                 // WACC en porcentaje
            growthRate: 120,          // Tasa de crecimiento anual %
            devRateLatam: 60,         // Tarifa desarrollador LatAm $/h
            technicalDebt: 14,        // Depreciación / Deuda técnica %
            exitMultiple: 8,          // Múltiplo de salida DCF
            baseRevenue: 350000,      // Revenue base año 1 (USD)
            operatingMargin: 25       // Margen operativo %
        };

        // Parámetros actuales (copia de base)
        this.currentParams = { ...this.baseParams };

        // Escenarios predefinidos
        this.scenarios = {
            base: { ...this.baseParams },
            best: {
                aiFactor: 5.0,
                wacc: 30,
                growthRate: 200,
                devRateLatam: 45,
                technicalDebt: 5,
                exitMultiple: 15,
                baseRevenue: 500000,
                operatingMargin: 35
            },
            worst: {
                aiFactor: 1.5,
                wacc: 65,
                growthRate: 40,
                devRateLatam: 90,
                technicalDebt: 35,
                exitMultiple: 4,
                baseRevenue: 150000,
                operatingMargin: 10
            },
            conservative: {
                aiFactor: 2.0,
                wacc: 55,
                growthRate: 60,
                devRateLatam: 70,
                technicalDebt: 20,
                exitMultiple: 6,
                baseRevenue: 250000,
                operatingMargin: 18
            }
        };

        // Cache de resultados para optimización
        this.resultsCache = new Map();
        
        // Inicializar
        this.init();
    }

    init() {
        this.container = document.querySelector(this.config.containerSelector);
        if (!this.container) {
            console.error(`Container ${this.config.containerSelector} no encontrado`);
            return;
        }

        this.render();
        this.attachEventListeners();
        this.calculate();
    }

    /**
     * Renderiza la interfaz completa del análisis de sensibilidad
     */
    render() {
        this.container.innerHTML = `
            <div class="sensitivity-panel">
                <!-- Header -->
                <div class="sensitivity-header">
                    <h2>🎛️ Análisis de Sensibilidad Interactivo</h2>
                    <p class="sensitivity-subtitle">Ajusta los parámetros para ver el impacto en la valoración en tiempo real</p>
                </div>

                <!-- Scenario Presets -->
                <div class="scenario-selector">
                    <button class="scenario-btn active" data-scenario="base">📊 Caso Base</button>
                    <button class="scenario-btn" data-scenario="best">🚀 Mejor Caso</button>
                    <button class="scenario-btn" data-scenario="worst">⚠️ Peor Caso</button>
                    <button class="scenario-btn" data-scenario="conservative">🛡️ Conservador</button>
                    <button class="reset-btn" id="reset-params">🔄 Reset</button>
                </div>

                <!-- Parameters Sliders -->
                <div class="parameters-grid">
                    ${this.renderSlider('aiFactor', 'Factor de Aceleración IA', 1.2, 6, 0.1, 'x', '🤖')}
                    ${this.renderSlider('wacc', 'WACC (Costo de Capital)', 20, 70, 1, '%', '💰')}
                    ${this.renderSlider('growthRate', 'Tasa de Crecimiento Anual', 30, 250, 5, '%', '📈')}
                    ${this.renderSlider('devRateLatam', 'Tarifa Dev LatAm', 30, 150, 5, '$/h', '👨‍💻')}
                    ${this.renderSlider('technicalDebt', 'Deuda Técnica / Deprec.', 0, 40, 1, '%', '⚠️')}
                    ${this.renderSlider('exitMultiple', 'Múltiplo de Salida DCF', 4, 20, 0.5, 'x', '🎯')}
                    ${this.renderSlider('baseRevenue', 'Revenue Base Año 1', 100000, 1000000, 10000, '$', '💵')}
                    ${this.renderSlider('operatingMargin', 'Margen Operativo', 5, 50, 1, '%', '📊')}
                </div>

                <!-- Results Dashboard -->
                <div class="results-dashboard">
                    <div class="results-header">
                        <h3>📊 Resultados de Valoración</h3>
                        <div class="confidence-indicator">
                            <span class="confidence-label">Rango de Confianza:</span>
                            <div class="confidence-bar">
                                <div class="confidence-fill" id="confidence-fill"></div>
                            </div>
                            <span class="confidence-value" id="confidence-value">85%</span>
                        </div>
                    </div>

                    <div class="valuation-cards">
                        <div class="valuation-card rcn-card">
                            <div class="card-icon">💻</div>
                            <div class="card-content">
                                <div class="card-label">RCN (Costo Reposición)</div>
                                <div class="card-value" id="rcn-value">$3.4M</div>
                                <div class="card-change" id="rcn-change">—</div>
                            </div>
                        </div>

                        <div class="valuation-card dcf-card">
                            <div class="card-icon">📈</div>
                            <div class="card-content">
                                <div class="card-label">DCF (5 años)</div>
                                <div class="card-value" id="dcf-value">$4.2M</div>
                                <div class="card-change" id="dcf-change">—</div>
                            </div>
                        </div>

                        <div class="valuation-card total-card">
                            <div class="card-icon">🎯</div>
                            <div class="card-content">
                                <div class="card-label">Valoración Total</div>
                                <div class="card-value" id="total-value">$3.8M</div>
                                <div class="card-change" id="total-change">—</div>
                            </div>
                        </div>

                        <div class="valuation-card range-card">
                            <div class="card-icon">📊</div>
                            <div class="card-content">
                                <div class="card-label">Rango de Valoración</div>
                                <div class="card-value" id="range-value">$2.8M - $5.2M</div>
                                <div class="card-change" id="range-spread">Spread: 46%</div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Comparison Table -->
                <div class="comparison-section">
                    <h3>📋 Comparación de Escenarios</h3>
                    <div class="comparison-table-container">
                        <table class="comparison-table" id="comparison-table">
                            <thead>
                                <tr>
                                    <th>Métrica</th>
                                    <th>Peor Caso</th>
                                    <th>Conservador</th>
                                    <th>Caso Base</th>
                                    <th>Mejor Caso</th>
                                    <th>Actual</th>
                                </tr>
                            </thead>
                            <tbody id="comparison-tbody">
                                <!-- Se llena dinámicamente -->
                            </tbody>
                        </table>
                    </div>
                </div>

                <!-- Sensitivity Chart -->
                <div class="sensitivity-chart-container">
                    <h3>🌪️ Gráfico Tornado - Sensibilidad de Parámetros</h3>
                    <canvas id="tornado-chart"></canvas>
                </div>

                <!-- Impact Matrix -->
                <div class="impact-matrix-container">
                    <h3>🔥 Matriz de Impacto Relativo</h3>
                    <div id="impact-matrix"></div>
                </div>
            </div>
        `;

        this.injectStyles();
    }

    /**
     * Renderiza un slider individual con su label y valor
     */
    renderSlider(param, label, min, max, step, unit, icon) {
        const value = this.currentParams[param];
        const formattedValue = this.formatValue(value, unit);
        
        return `
            <div class="parameter-group" data-param="${param}">
                <div class="parameter-header">
                    <label class="parameter-label">
                        <span class="param-icon">${icon}</span>
                        ${label}
                    </label>
                    <span class="parameter-value" id="${param}-display">${formattedValue}</span>
                </div>
                <input 
                    type="range" 
                    class="parameter-slider" 
                    id="${param}-slider"
                    min="${min}" 
                    max="${max}" 
                    step="${step}" 
                    value="${value}"
                    data-param="${param}"
                    data-unit="${unit}"
                >
                <div class="slider-track-labels">
                    <span>${this.formatValue(min, unit)}</span>
                    <span>${this.formatValue(max, unit)}</span>
                </div>
            </div>
        `;
    }

    /**
     * Formatea valores según la unidad
     */
    formatValue(value, unit) {
        switch(unit) {
            case '$':
                return value >= 1000000 
                    ? `$${(value / 1000000).toFixed(1)}M` 
                    : value >= 1000
                    ? `$${(value / 1000).toFixed(0)}K`
                    : `$${value}`;
            case '$/h':
                return `$${value}/h`;
            case '%':
                return `${value}%`;
            case 'x':
                return `${value.toFixed(1)}x`;
            default:
                return value;
        }
    }

    /**
     * Calcula todas las métricas de valoración
     */
    calculate() {
        const p = this.currentParams;
        
        // Base SLOC (dato real del proyecto)
        const baseSLOC = 47832;
        
        // 1. RCN (Replacement Cost New) - Método COCOMO II
        const effortMonths = this.calculateCOCOMOEffort(baseSLOC, p.aiFactor);
        const rcn = effortMonths * p.devRateLatam * 160; // 160 horas/mes
        
        // 2. RCNLD (RCN menos depreciación por deuda técnica)
        const rcnld = rcn * (1 - p.technicalDebt / 100);
        
        // 3. DCF (Discounted Cash Flow) - 5 años
        const dcf = this.calculateDCF(p);
        
        // 4. Valoración Promedio Ponderada
        const weightedValuation = (rcnld * 0.3) + (dcf * 0.7);
        
        // 5. Rango (basado en sensibilidad)
        const lowRange = weightedValuation * 0.75;
        const highRange = weightedValuation * 1.35;
        
        // 6. Calcular cambios vs base
        const baseResults = this.calculateForParams(this.baseParams);
        const rcnChange = ((rcn - baseResults.rcn) / baseResults.rcn) * 100;
        const dcfChange = ((dcf - baseResults.dcf) / baseResults.dcf) * 100;
        const totalChange = ((weightedValuation - baseResults.weighted) / baseResults.weighted) * 100;
        
        // 7. Calcular confianza (basado en volatilidad de parámetros)
        const confidence = this.calculateConfidence();
        
        const results = {
            rcn,
            rcnld,
            dcf,
            weighted: weightedValuation,
            lowRange,
            highRange,
            rcnChange,
            dcfChange,
            totalChange,
            confidence,
            effortMonths
        };

        this.currentResults = results;
        this.updateUI(results);
        
        // Callback externo si existe
        if (this.config.updateCallback) {
            this.config.updateCallback(results, this.currentParams);
        }

        return results;
    }

    /**
     * Calcula esfuerzo con COCOMO II ajustado por IA
     */
    calculateCOCOMOEffort(sloc, aiFactor) {
        const ksloc = sloc / 1000;
        // COCOMO II: Effort = A × (Size)^B × M
        const A = 2.94; // Constante calibrada
        const B = 1.09; // Exponente de escala
        const effortBase = A * Math.pow(ksloc, B);
        
        // Ajuste por aceleración IA (reduce esfuerzo)
        return effortBase / aiFactor;
    }

    /**
     * Calcula DCF (Discounted Cash Flow) a 5 años
     */
    calculateDCF(params) {
        const years = 5;
        let npv = 0;
        let currentRevenue = params.baseRevenue;
        
        for (let year = 1; year <= years; year++) {
            // Crecimiento exponencial con decay
            const growthFactor = params.growthRate / 100;
            const decayFactor = Math.pow(0.85, year - 1); // Decay del crecimiento
            const effectiveGrowth = 1 + (growthFactor * decayFactor);
            
            currentRevenue *= effectiveGrowth;
            
            // Cash Flow = Revenue × Operating Margin
            const cashFlow = currentRevenue * (params.operatingMargin / 100);
            
            // Descuento con WACC
            const discountFactor = Math.pow(1 + params.wacc / 100, year);
            const pv = cashFlow / discountFactor;
            
            npv += pv;
        }
        
        // Valor terminal con múltiplo de salida
        const terminalValue = currentRevenue * params.exitMultiple;
        const pvTerminal = terminalValue / Math.pow(1 + params.wacc / 100, years);
        
        npv += pvTerminal;
        
        return Math.max(0, npv);
    }

    /**
     * Calcula valoración para un set de parámetros dado
     */
    calculateForParams(params) {
        const baseSLOC = 47832;
        const effortMonths = this.calculateCOCOMOEffort(baseSLOC, params.aiFactor);
        const rcn = effortMonths * params.devRateLatam * 160;
        const rcnld = rcn * (1 - params.technicalDebt / 100);
        const dcf = this.calculateDCF(params);
        const weighted = (rcnld * 0.3) + (dcf * 0.7);
        
        return { rcn, rcnld, dcf, weighted };
    }

    /**
     * Calcula nivel de confianza basado en volatilidad de parámetros
     */
    calculateConfidence() {
        let totalDeviation = 0;
        let paramCount = 0;
        
        for (const [key, value] of Object.entries(this.currentParams)) {
            const baseValue = this.baseParams[key];
            const deviation = Math.abs((value - baseValue) / baseValue);
            totalDeviation += deviation;
            paramCount++;
        }
        
        const avgDeviation = totalDeviation / paramCount;
        // Confianza inversa a la desviación (max 95%, min 40%)
        const confidence = Math.max(40, Math.min(95, 90 - (avgDeviation * 100)));
        
        return Math.round(confidence);
    }

    /**
     * Actualiza la UI con los resultados
     */
    updateUI(results) {
        // Actualizar valores principales
        this.updateElement('rcn-value', this.formatValue(results.rcn, '$'));
        this.updateElement('dcf-value', this.formatValue(results.dcf, '$'));
        this.updateElement('total-value', this.formatValue(results.weighted, '$'));
        this.updateElement('range-value', 
            `${this.formatValue(results.lowRange, '$')} - ${this.formatValue(results.highRange, '$')}`);
        
        // Actualizar cambios
        this.updateChange('rcn-change', results.rcnChange);
        this.updateChange('dcf-change', results.dcfChange);
        this.updateChange('total-change', results.totalChange);
        
        // Actualizar spread
        const spread = ((results.highRange - results.lowRange) / results.weighted) * 100;
        this.updateElement('range-spread', `Spread: ${spread.toFixed(0)}%`);
        
        // Actualizar confianza
        this.updateElement('confidence-value', `${results.confidence}%`);
        const confidenceFill = document.getElementById('confidence-fill');
        if (confidenceFill) {
            confidenceFill.style.width = `${results.confidence}%`;
            confidenceFill.className = 'confidence-fill ' + this.getConfidenceClass(results.confidence);
        }
        
        // Actualizar tabla de comparación
        this.updateComparisonTable();
        
        // Actualizar gráficos
        this.updateTornadoChart();
        this.updateImpactMatrix();
    }

    /**
     * Actualiza elemento del DOM con animación
     */
    updateElement(id, value) {
        const element = document.getElementById(id);
        if (element) {
            element.style.opacity = '0.5';
            setTimeout(() => {
                element.textContent = value;
                element.style.opacity = '1';
            }, 150);
        }
    }

    /**
     * Actualiza indicador de cambio
     */
    updateChange(id, change) {
        const element = document.getElementById(id);
        if (!element) return;
        
        const absChange = Math.abs(change);
        const arrow = change > 0 ? '↑' : change < 0 ? '↓' : '→';
        const sign = change > 0 ? '+' : '';
        
        element.textContent = `${arrow} ${sign}${change.toFixed(1)}%`;
        element.className = 'card-change ' + (change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral');
    }

    /**
     * Obtiene clase CSS según nivel de confianza
     */
    getConfidenceClass(confidence) {
        if (confidence >= 80) return 'high';
        if (confidence >= 60) return 'medium';
        return 'low';
    }

    /**
     * Actualiza tabla de comparación de escenarios
     */
    updateComparisonTable() {
        const tbody = document.getElementById('comparison-tbody');
        if (!tbody) return;

        const scenarios = ['worst', 'conservative', 'base', 'best'];
        const results = {};
        
        // Calcular todos los escenarios
        scenarios.forEach(scenario => {
            results[scenario] = this.calculateForParams(this.scenarios[scenario]);
        });
        results.current = this.currentResults;

        // Métricas a mostrar
        const metrics = [
            { label: 'RCN', key: 'rcn' },
            { label: 'DCF', key: 'dcf' },
            { label: 'Valoración Total', key: 'weighted' }
        ];

        tbody.innerHTML = metrics.map(metric => `
            <tr>
                <td><strong>${metric.label}</strong></td>
                <td>${this.formatValue(results.worst[metric.key], '$')}</td>
                <td>${this.formatValue(results.conservative[metric.key], '$')}</td>
                <td>${this.formatValue(results.base[metric.key], '$')}</td>
                <td>${this.formatValue(results.best[metric.key], '$')}</td>
                <td class="current-highlight">${this.formatValue(results.current[metric.key], '$')}</td>
            </tr>
        `).join('');
    }

    /**
     * Crea/actualiza gráfico tornado de sensibilidad
     */
    updateTornadoChart() {
        const canvas = document.getElementById('tornado-chart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        
        // Calcular sensibilidad de cada parámetro
        const sensitivities = this.calculateSensitivities();
        
        // Destruir gráfico anterior si existe
        if (this.tornadoChart) {
            this.tornadoChart.destroy();
        }

        this.tornadoChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: sensitivities.map(s => s.label),
                datasets: [
                    {
                        label: 'Impacto Negativo',
                        data: sensitivities.map(s => -s.negative),
                        backgroundColor: 'rgba(239, 68, 68, 0.8)',
                        borderColor: 'rgba(239, 68, 68, 1)',
                        borderWidth: 2
                    },
                    {
                        label: 'Impacto Positivo',
                        data: sensitivities.map(s => s.positive),
                        backgroundColor: 'rgba(16, 185, 129, 0.8)',
                        borderColor: 'rgba(16, 185, 129, 1)',
                        borderWidth: 2
                    }
                ]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'top',
                    },
                    title: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const value = Math.abs(context.parsed.x);
                                return `${context.dataset.label}: ${value.toFixed(1)}% cambio en valoración`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        stacked: false,
                        title: {
                            display: true,
                            text: '% Cambio en Valoración Total'
                        },
                        ticks: {
                            callback: function(value) {
                                return Math.abs(value) + '%';
                            }
                        }
                    },
                    y: {
                        stacked: false
                    }
                }
            }
        });
    }

    /**
     * Calcula sensibilidades de cada parámetro
     */
    calculateSensitivities() {
        const baseResult = this.currentResults.weighted;
        const sensitivities = [];
        const sliderConfigs = {
            aiFactor: { label: '🤖 Factor IA', min: 1.2, max: 6, variation: 0.5 },
            wacc: { label: '💰 WACC', min: 20, max: 70, variation: 10 },
            growthRate: { label: '📈 Crecimiento', min: 30, max: 250, variation: 30 },
            devRateLatam: { label: '👨‍💻 Tarifa Dev', min: 30, max: 150, variation: 20 },
            technicalDebt: { label: '⚠️ Deuda Técnica', min: 0, max: 40, variation: 10 },
            exitMultiple: { label: '🎯 Múltiplo Salida', min: 4, max: 20, variation: 3 },
            baseRevenue: { label: '💵 Revenue Base', min: 100000, max: 1000000, variation: 150000 },
            operatingMargin: { label: '📊 Margen Operativo', min: 5, max: 50, variation: 10 }
        };

        for (const [param, config] of Object.entries(sliderConfigs)) {
            const currentValue = this.currentParams[param];
            
            // Calcular variación hacia arriba
            const paramsUp = { ...this.currentParams };
            paramsUp[param] = Math.min(config.max, currentValue + config.variation);
            const resultUp = this.calculateForParams(paramsUp).weighted;
            const positiveChange = ((resultUp - baseResult) / baseResult) * 100;
            
            // Calcular variación hacia abajo
            const paramsDown = { ...this.currentParams };
            paramsDown[param] = Math.max(config.min, currentValue - config.variation);
            const resultDown = this.calculateForParams(paramsDown).weighted;
            const negativeChange = ((resultDown - baseResult) / baseResult) * 100;
            
            sensitivities.push({
                param,
                label: config.label,
                positive: Math.abs(positiveChange),
                negative: Math.abs(negativeChange),
                total: Math.abs(positiveChange) + Math.abs(negativeChange)
            });
        }

        // Ordenar por impacto total
        return sensitivities.sort((a, b) => b.total - a.total);
    }

    /**
     * Actualiza matriz de impacto visual
     */
    updateImpactMatrix() {
        const container = document.getElementById('impact-matrix');
        if (!container) return;

        const sensitivities = this.calculateSensitivities();
        const maxImpact = Math.max(...sensitivities.map(s => s.total));

        container.innerHTML = sensitivities.map(s => {
            const percentage = (s.total / maxImpact) * 100;
            const intensity = Math.min(255, Math.round((percentage / 100) * 255));
            
            return `
                <div class="impact-row">
                    <div class="impact-label">${s.label}</div>
                    <div class="impact-bar-container">
                        <div class="impact-bar" style="width: ${percentage}%; background: rgb(${255 - intensity}, ${intensity}, 100)">
                            <span class="impact-value">${s.total.toFixed(1)}%</span>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    /**
     * Adjunta event listeners
     */
    attachEventListeners() {
        // Sliders
        const sliders = this.container.querySelectorAll('.parameter-slider');
        sliders.forEach(slider => {
            slider.addEventListener('input', (e) => this.handleSliderChange(e));
        });

        // Botones de escenario
        const scenarioBtns = this.container.querySelectorAll('.scenario-btn');
        scenarioBtns.forEach(btn => {
            btn.addEventListener('click', (e) => this.loadScenario(e.target.dataset.scenario));
        });

        // Botón reset
        const resetBtn = this.container.querySelector('#reset-params');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.reset());
        }
    }

    /**
     * Maneja cambio en slider
     */
    handleSliderChange(event) {
        const slider = event.target;
        const param = slider.dataset.param;
        const unit = slider.dataset.unit;
        const value = parseFloat(slider.value);

        // Actualizar parámetro
        this.currentParams[param] = value;

        // Actualizar display
        const display = document.getElementById(`${param}-display`);
        if (display) {
            display.textContent = this.formatValue(value, unit);
            display.classList.add('value-changed');
            setTimeout(() => display.classList.remove('value-changed'), 300);
        }

        // Recalcular con debounce
        clearTimeout(this.calculateTimeout);
        this.calculateTimeout = setTimeout(() => this.calculate(), 100);
    }

    /**
     * Carga un escenario predefinido
     */
    loadScenario(scenario) {
        if (!this.scenarios[scenario]) return;

        this.currentParams = { ...this.scenarios[scenario] };
        
        // Actualizar todos los sliders
        for (const [param, value] of Object.entries(this.currentParams)) {
            const slider = document.getElementById(`${param}-slider`);
            if (slider) {
                slider.value = value;
                const unit = slider.dataset.unit;
                const display = document.getElementById(`${param}-display`);
                if (display) {
                    display.textContent = this.formatValue(value, unit);
                }
            }
        }

        // Actualizar botones activos
        this.container.querySelectorAll('.scenario-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.scenario === scenario);
        });

        // Recalcular
        this.calculate();
    }

    /**
     * Resetea a valores base
     */
    reset() {
        this.loadScenario('base');
    }

    /**
     * Inyecta estilos CSS
     */
    injectStyles() {
        if (document.getElementById('sensitivity-styles')) return;

        const style = document.createElement('style');
        style.id = 'sensitivity-styles';
        style.textContent = `
            .sensitivity-panel {
                background: var(--card-light, #fff);
                border-radius: 16px;
                padding: 2rem;
                box-shadow: 0 10px 30px rgba(0,0,0,0.1);
                animation: slideInUp 0.4s ease-out;
            }

            body.dark-mode .sensitivity-panel {
                background: var(--card-dark, #1e293b);
            }

            @keyframes slideInUp {
                from {
                    opacity: 0;
                    transform: translateY(30px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }

            .sensitivity-header {
                text-align: center;
                margin-bottom: 2rem;
                border-bottom: 2px solid var(--primary, #2563eb);
                padding-bottom: 1rem;
            }

            .sensitivity-header h2 {
                font-size: 1.8rem;
                color: var(--primary, #2563eb);
                margin-bottom: 0.5rem;
            }

            .sensitivity-subtitle {
                color: var(--text-light, #64748b);
                font-size: 0.95rem;
            }

            body.dark-mode .sensitivity-subtitle {
                color: var(--text-dark, #94a3b8);
            }

            /* Scenario Selector */
            .scenario-selector {
                display: flex;
                gap: 0.75rem;
                margin-bottom: 2rem;
                flex-wrap: wrap;
                justify-content: center;
            }

            .scenario-btn {
                padding: 0.75rem 1.5rem;
                border: 2px solid var(--primary, #2563eb);
                background: transparent;
                color: var(--primary, #2563eb);
                border-radius: 8px;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s ease;
            }

            .scenario-btn:hover {
                transform: translateY(-2px);
                box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
            }

            .scenario-btn.active {
                background: var(--primary, #2563eb);
                color: white;
            }

            .reset-btn {
                padding: 0.75rem 1.5rem;
                border: 2px solid #f59e0b;
                background: transparent;
                color: #f59e0b;
                border-radius: 8px;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s ease;
            }

            .reset-btn:hover {
                background: #f59e0b;
                color: white;
            }

            /* Parameters Grid */
            .parameters-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
                gap: 1.5rem;
                margin-bottom: 2rem;
            }

            .parameter-group {
                background: var(--bg-light, #f8fafc);
                padding: 1.25rem;
                border-radius: 12px;
                border: 2px solid transparent;
                transition: all 0.3s ease;
            }

            body.dark-mode .parameter-group {
                background: var(--bg-dark, #0f172a);
            }

            .parameter-group:hover {
                border-color: var(--primary, #2563eb);
                transform: translateY(-2px);
            }

            .parameter-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 0.75rem;
            }

            .parameter-label {
                font-weight: 600;
                font-size: 0.9rem;
                display: flex;
                align-items: center;
                gap: 0.5rem;
            }

            .param-icon {
                font-size: 1.2rem;
            }

            .parameter-value {
                background: var(--primary, #2563eb);
                color: white;
                padding: 0.25rem 0.75rem;
                border-radius: 6px;
                font-weight: 700;
                font-size: 0.9rem;
                transition: all 0.3s ease;
            }

            .parameter-value.value-changed {
                animation: pulse 0.3s ease;
            }

            @keyframes pulse {
                0%, 100% { transform: scale(1); }
                50% { transform: scale(1.1); }
            }

            .parameter-slider {
                width: 100%;
                height: 6px;
                border-radius: 3px;
                background: linear-gradient(to right, #e2e8f0 0%, var(--primary, #2563eb) 50%, #10b981 100%);
                outline: none;
                -webkit-appearance: none;
                cursor: pointer;
            }

            .parameter-slider::-webkit-slider-thumb {
                -webkit-appearance: none;
                appearance: none;
                width: 20px;
                height: 20px;
                border-radius: 50%;
                background: var(--primary, #2563eb);
                cursor: pointer;
                box-shadow: 0 2px 8px rgba(37, 99, 235, 0.5);
                transition: all 0.2s ease;
            }

            .parameter-slider::-webkit-slider-thumb:hover {
                transform: scale(1.2);
                box-shadow: 0 4px 12px rgba(37, 99, 235, 0.7);
            }

            .parameter-slider::-moz-range-thumb {
                width: 20px;
                height: 20px;
                border-radius: 50%;
                background: var(--primary, #2563eb);
                cursor: pointer;
                border: none;
                box-shadow: 0 2px 8px rgba(37, 99, 235, 0.5);
            }

            .slider-track-labels {
                display: flex;
                justify-content: space-between;
                font-size: 0.75rem;
                color: #94a3b8;
                margin-top: 0.5rem;
            }

            /* Results Dashboard */
            .results-dashboard {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                padding: 1.5rem;
                border-radius: 12px;
                margin-bottom: 2rem;
                color: white;
            }

            .results-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 1.5rem;
                flex-wrap: wrap;
                gap: 1rem;
            }

            .results-header h3 {
                margin: 0;
                font-size: 1.4rem;
            }

            .confidence-indicator {
                display: flex;
                align-items: center;
                gap: 0.75rem;
            }

            .confidence-label {
                font-size: 0.9rem;
                opacity: 0.9;
            }

            .confidence-bar {
                width: 150px;
                height: 10px;
                background: rgba(255,255,255,0.2);
                border-radius: 5px;
                overflow: hidden;
            }

            .confidence-fill {
                height: 100%;
                transition: width 0.5s ease, background 0.3s ease;
            }

            .confidence-fill.high {
                background: #10b981;
            }

            .confidence-fill.medium {
                background: #f59e0b;
            }

            .confidence-fill.low {
                background: #ef4444;
            }

            .confidence-value {
                font-weight: 700;
                font-size: 1.1rem;
            }

            .valuation-cards {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                gap: 1rem;
            }

            .valuation-card {
                background: rgba(255, 255, 255, 0.15);
                backdrop-filter: blur(10px);
                padding: 1.25rem;
                border-radius: 12px;
                border: 2px solid rgba(255, 255, 255, 0.2);
                transition: all 0.3s ease;
            }

            .valuation-card:hover {
                transform: translateY(-4px);
                border-color: rgba(255, 255, 255, 0.4);
                box-shadow: 0 8px 24px rgba(0,0,0,0.2);
            }

            .card-icon {
                font-size: 2rem;
                margin-bottom: 0.5rem;
            }

            .card-label {
                font-size: 0.85rem;
                opacity: 0.9;
                margin-bottom: 0.5rem;
            }

            .card-value {
                font-size: 1.75rem;
                font-weight: 700;
                margin-bottom: 0.25rem;
            }

            .card-change {
                font-size: 0.85rem;
                font-weight: 600;
                transition: all 0.3s ease;
            }

            .card-change.positive { color: #10b981; }
            .card-change.negative { color: #ef4444; }
            .card-change.neutral { color: #94a3b8; }

            /* Comparison Table */
            .comparison-section {
                margin-bottom: 2rem;
            }

            .comparison-section h3 {
                color: var(--primary, #2563eb);
                margin-bottom: 1rem;
            }

            .comparison-table-container {
                overflow-x: auto;
            }

            .comparison-table {
                width: 100%;
                border-collapse: collapse;
                background: var(--card-light, #fff);
                border-radius: 8px;
                overflow: hidden;
            }

            body.dark-mode .comparison-table {
                background: var(--bg-dark, #0f172a);
            }

            .comparison-table th {
                background: var(--primary, #2563eb);
                color: white;
                padding: 1rem;
                text-align: left;
                font-weight: 600;
                font-size: 0.9rem;
            }

            .comparison-table td {
                padding: 0.875rem 1rem;
                border-bottom: 1px solid var(--border-light, #e2e8f0);
            }

            body.dark-mode .comparison-table td {
                border-bottom-color: var(--border-dark, #334155);
            }

            .comparison-table tbody tr:hover {
                background: rgba(37, 99, 235, 0.05);
            }

            .current-highlight {
                background: rgba(37, 99, 235, 0.1);
                font-weight: 700;
                color: var(--primary, #2563eb);
            }

            /* Charts */
            .sensitivity-chart-container,
            .impact-matrix-container {
                background: var(--bg-light, #f8fafc);
                padding: 1.5rem;
                border-radius: 12px;
                margin-bottom: 2rem;
            }

            body.dark-mode .sensitivity-chart-container,
            body.dark-mode .impact-matrix-container {
                background: var(--bg-dark, #0f172a);
            }

            .sensitivity-chart-container h3,
            .impact-matrix-container h3 {
                color: var(--primary, #2563eb);
                margin-bottom: 1rem;
            }

            #tornado-chart {
                max-height: 400px;
            }

            /* Impact Matrix */
            .impact-row {
                display: flex;
                align-items: center;
                gap: 1rem;
                margin-bottom: 1rem;
            }

            .impact-label {
                min-width: 180px;
                font-weight: 600;
                font-size: 0.9rem;
            }

            .impact-bar-container {
                flex: 1;
                background: var(--border-light, #e2e8f0);
                border-radius: 8px;
                height: 32px;
                overflow: hidden;
            }

            body.dark-mode .impact-bar-container {
                background: var(--border-dark, #334155);
            }

            .impact-bar {
                height: 100%;
                display: flex;
                align-items: center;
                justify-content: flex-end;
                padding: 0 0.75rem;
                border-radius: 8px;
                transition: width 0.5s ease;
            }

            .impact-value {
                color: white;
                font-weight: 700;
                font-size: 0.85rem;
                text-shadow: 0 1px 3px rgba(0,0,0,0.3);
            }

            /* Responsive */
            @media (max-width: 768px) {
                .parameters-grid {
                    grid-template-columns: 1fr;
                }

                .valuation-cards {
                    grid-template-columns: 1fr;
                }

                .scenario-selector {
                    flex-direction: column;
                }

                .results-header {
                    flex-direction: column;
                    text-align: center;
                }

                .confidence-indicator {
                    flex-direction: column;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /**
     * Exporta resultados actuales
     */
    exportResults() {
        return {
            params: { ...this.currentParams },
            results: { ...this.currentResults },
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Destructor
     */
    destroy() {
        if (this.tornadoChart) {
            this.tornadoChart.destroy();
        }
        if (this.container) {
            this.container.innerHTML = '';
        }
    }
}

// Export para uso en módulos
if (typeof module !== 'undefined' && module.exports) {
    module.exports = SensitivityAnalysis;
}
