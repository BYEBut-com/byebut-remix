/**
 * ByeBut Widget - Embeddable Widget Component
 */

import type { WidgetConfig, SDKResponse } from './types';

export class ByeButWidget {
  private config: WidgetConfig;
  private iframe: HTMLIFrameElement | null = null;
  private container: HTMLElement | null = null;

  constructor(config: WidgetConfig) {
    this.config = config;
  }

  /**
   * Mount the widget to the DOM
   */
  mount(): void {
    this.container = document.getElementById(this.config.containerId);
    if (!this.container) {
      console.error(`[ByeBut Widget] Container with id "${this.config.containerId}" not found`);
      return;
    }

    // Create iframe
    this.iframe = document.createElement('iframe');
    this.iframe.src = this.getWidgetUrl();
    this.iframe.style.width = this.config.width || '100%';
    this.iframe.style.height = this.config.height || '600px';
    this.iframe.style.border = 'none';
    this.iframe.style.borderRadius = '8px';
    this.iframe.setAttribute('allow', 'fullscreen');

    // Apply theme
    if (this.config.theme === 'dark') {
      this.iframe.style.backgroundColor = '#1a1a1a';
    }

    this.container.appendChild(this.iframe);

    // Setup message listener for communication
    this.setupMessageListener();
  }

  /**
   * Unmount the widget from the DOM
   */
  unmount(): void {
    if (this.iframe && this.container) {
      this.container.removeChild(this.iframe);
      this.iframe = null;
    }
    window.removeEventListener('message', this.handleMessage);
  }

  /**
   * Send data to the widget
   */
  sendData(data: unknown): void {
    if (this.iframe && this.iframe.contentWindow) {
      this.iframe.contentWindow.postMessage(
        {
          source: 'byebut-sdk',
          data,
        },
        '*'
      );
    }
  }

  /**
   * Get the widget URL based on configuration
   */
  private getWidgetUrl(): string {
    const baseUrl = this.getWidgetBaseUrl();
    const params = new URLSearchParams({
      orgId: this.config.organizationId,
      apiKey: this.config.apiKey,
      type: this.config.widgetType,
      theme: this.config.theme || 'auto',
      lang: this.config.language || 'en',
    });

    return `${baseUrl}?${params.toString()}`;
  }

  private getWidgetBaseUrl(): string {
    // In production, this would be your hosted widget URL
    return 'https://widget.byebut.com';
  }

  private setupMessageListener(): void {
    window.addEventListener('message', this.handleMessage.bind(this));
  }

  private handleMessage(event: MessageEvent): void {
    // Validate message origin in production
    if (event.data.source === 'byebut-widget') {
      // Handle widget events
      console.log('[ByeBut Widget] Received message:', event.data);
      
      // Emit custom event for parent application
      const customEvent = new CustomEvent('byebut-widget-event', {
        detail: event.data,
      });
      window.dispatchEvent(customEvent);
    }
  }
}

/**
 * Global function to initialize widget from script tag
 */
declare global {
  interface Window {
    ByeButWidget?: {
      init: (config: WidgetConfig) => ByeButWidget;
    };
  }
}

if (typeof window !== 'undefined') {
  window.ByeButWidget = {
    init: (config: WidgetConfig) => {
      const widget = new ByeButWidget(config);
      widget.mount();
      return widget;
    },
  };
}
