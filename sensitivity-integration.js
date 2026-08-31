/**
 * ByeBut - Script de Integración de Análisis de Sensibilidad
 * Integra el módulo de sensibilidad con el dashboard principal
 * @version 1.0.0
 */

(function() {
    'use strict';

    /**
     * Inicializa el módulo de sensibilidad en el dashboard
     */
    function initSensitivityModule() {
        // Crear contenedor si no existe
        if (!document.getElementById('sensitivity-container')) {
            createSensitivityContainer();
        }

        // Crear botón de activación en el dashboard
        addSensitivityButton();

        // Inicializar módulo (lazy load)
        let sensitivityInstance = null;

        // Event listener para abrir el panel
        window.openSensitivityPanel = function() {
            const panel = document.getElementById('sensitivity-modal');
            if (panel) {
                panel.classList.add('active');
                document.body.style.overflow = 'hidden';

                // Inicializar módulo si no existe
                if (!sensitivityInstance) {
                    sensitivityInstance = new SensitivityAnalysis({
                        containerSelector: '#sensitivity-container',
                        updateCallback: handleSensitivityUpdate
                    });
                }
            }
        };

        // Event listener para cerrar el panel
        window.closeSensitivityPanel = function() {
            const panel = document.getElementById('sensitivity-modal');
            if (panel) {
                panel.classList.remove('active');
                document.body.style.overflow = 'auto';
            }
        };

        // Callback cuando se actualiza la sensibilidad
        function handleSensitivityUpdate(results, params) {
            // Actualizar métricas del dashboard principal
            updateDashboardMetrics(results);

            // Dispatch custom event para otros listeners
            const event = new CustomEvent('sensitivity-update', {
                detail: { results, params }
            });
            document.dispatchEvent(event);
        }
    }

    /**
     * Crea el contenedor modal para el análisis de sensibilidad
     */
    function createSensitivityContainer() {
        const modalHTML = `
            <div class="sensitivity-modal" id="sensitivity-modal">
                <div class="sensitivity-modal-overlay" onclick="closeSensitivityPanel()"></div>
                <div class="sensitivity-modal-content">
                    <div class="sensitivity-modal-header">
                        <h2>🎛️ Análisis de Sensibilidad</h2>
                        <button class="sensitivity-close-btn" onclick="closeSensitivityPanel()">
                            ×
                        </button>
                    </div>
                    <div class="sensitivity-modal-body">
                        <div id="sensitivity-container"></div>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHTML);
        injectModalStyles();
    }

    /**
     * Añade botón para abrir el análisis de sensibilidad
     */
    function addSensitivityButton() {
        // Buscar el header del dashboard
        const headerActions = document.querySelector('.header-actions');
        
        if (headerActions) {
            const btn = document.createElement('button');
            btn.className = 'btn-primary sensitivity-trigger-btn';
            btn.innerHTML = '🎛️ Análisis de Sensibilidad';
            btn.onclick = () => window.openSensitivityPanel();
            
            // Insertar antes del último botón
            headerActions.insertBefore(btn, headerActions.lastElementChild);
        }
    }

    /**
     * Actualiza métricas del dashboard con resultados de sensibilidad
     */
    function updateDashboardMetrics(results) {
        // Actualizar RCN
        const rcnElement = document.getElementById('metric-rcn');
        if (rcnElement) {
            rcnElement.textContent = formatValue(results.rcn, '$');
            animateValueChange(rcnElement);
        }

        // Actualizar DCF
        const dcfElement = document.getElementById('metric-dcf');
        if (dcfElement) {
            dcfElement.textContent = formatValue(results.dcf, '$');
            animateValueChange(dcfElement);
        }

        // Actualizar gráficos si existen
        updateDashboardCharts(results);
    }

    /**
     * Actualiza gráficos del dashboard
     */
    function updateDashboardCharts(results) {
        // Disparar evento para que los gráficos se actualicen
        const event = new CustomEvent('update-charts', {
            detail: { results }
        });
        document.dispatchEvent(event);
    }

    /**
     * Anima cambio de valor
     */
    function animateValueChange(element) {
        element.style.transition = 'all 0.3s ease';
        element.style.transform = 'scale(1.05)';
        element.style.color = 'var(--secondary)';
        
        setTimeout(() => {
            element.style.transform = 'scale(1)';
            element.style.color = '';
        }, 300);
    }

    /**
     * Formatea valores según unidad
     */
    function formatValue(value, unit) {
        switch(unit) {
            case '$':
                return value >= 1000000 
                    ? `$${(value / 1000000).toFixed(1)}M` 
                    : value >= 1000
                    ? `$${(value / 1000).toFixed(0)}K`
                    : `$${value}`;
            default:
                return value;
        }
    }

    /**
     * Inyecta estilos CSS para el modal
     */
    function injectModalStyles() {
        if (document.getElementById('sensitivity-modal-styles')) return;

        const style = document.createElement('style');
        style.id = 'sensitivity-modal-styles';
        style.textContent = `
            .sensitivity-modal {
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                z-index: 9999;
                display: none;
                opacity: 0;
                transition: opacity 0.3s ease;
            }

            .sensitivity-modal.active {
                display: block;
                opacity: 1;
            }

            .sensitivity-modal-overlay {
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.7);
                backdrop-filter: blur(5px);
            }

            .sensitivity-modal-content {
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                width: 95%;
                max-width: 1400px;
                max-height: 90vh;
                background: var(--card-light, #fff);
                border-radius: 16px;
                box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
                display: flex;
                flex-direction: column;
                animation: slideIn 0.4s ease-out;
            }

            body.dark-mode .sensitivity-modal-content {
                background: var(--card-dark, #1e293b);
            }

            @keyframes slideIn {
                from {
                    opacity: 0;
                    transform: translate(-50%, -48%);
                }
                to {
                    opacity: 1;
                    transform: translate(-50%, -50%);
                }
            }

            .sensitivity-modal-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 1.5rem 2rem;
                border-bottom: 2px solid var(--border-light, #e2e8f0);
                background: linear-gradient(135deg, var(--primary, #2563eb) 0%, var(--primary-dark, #1e40af) 100%);
                border-radius: 16px 16px 0 0;
                color: white;
            }

            body.dark-mode .sensitivity-modal-header {
                border-bottom-color: var(--border-dark, #334155);
            }

            .sensitivity-modal-header h2 {
                margin: 0;
                font-size: 1.5rem;
            }

            .sensitivity-close-btn {
                background: rgba(255, 255, 255, 0.2);
                border: none;
                color: white;
                font-size: 2rem;
                width: 40px;
                height: 40px;
                border-radius: 8px;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.3s ease;
                line-height: 1;
            }

            .sensitivity-close-btn:hover {
                background: rgba(255, 255, 255, 0.3);
                transform: rotate(90deg);
            }

            .sensitivity-modal-body {
                flex: 1;
                overflow-y: auto;
                padding: 1.5rem 2rem;
            }

            .sensitivity-modal-body::-webkit-scrollbar {
                width: 8px;
            }

            .sensitivity-modal-body::-webkit-scrollbar-track {
                background: var(--bg-light, #f8fafc);
                border-radius: 4px;
            }

            body.dark-mode .sensitivity-modal-body::-webkit-scrollbar-track {
                background: var(--bg-dark, #0f172a);
            }

            .sensitivity-modal-body::-webkit-scrollbar-thumb {
                background: var(--primary, #2563eb);
                border-radius: 4px;
            }

            .sensitivity-modal-body::-webkit-scrollbar-thumb:hover {
                background: var(--primary-dark, #1e40af);
            }

            .sensitivity-trigger-btn {
                animation: pulse-shadow 2s infinite;
            }

            @keyframes pulse-shadow {
                0%, 100% {
                    box-shadow: 0 0 0 0 rgba(37, 99, 235, 0.7);
                }
                50% {
                    box-shadow: 0 0 0 10px rgba(37, 99, 235, 0);
                }
            }

            /* Responsive */
            @media (max-width: 768px) {
                .sensitivity-modal-content {
                    width: 100%;
                    height: 100%;
                    max-height: 100vh;
                    border-radius: 0;
                    transform: translate(-50%, -50%);
                }

                .sensitivity-modal-header {
                    border-radius: 0;
                    padding: 1rem 1.5rem;
                }

                .sensitivity-modal-header h2 {
                    font-size: 1.25rem;
                }

                .sensitivity-modal-body {
                    padding: 1rem;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /**
     * Exporta funciones públicas
     */
    window.SensitivityIntegration = {
        init: initSensitivityModule,
        open: () => window.openSensitivityPanel(),
        close: () => window.closeSensitivityPanel()
    };

    // Auto-inicializar si el dashboard está cargado
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSensitivityModule);
    } else {
        initSensitivityModule();
    }

})();
