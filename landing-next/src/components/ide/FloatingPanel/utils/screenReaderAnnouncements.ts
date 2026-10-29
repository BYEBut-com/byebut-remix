/**
 * Screen Reader Announcements Utility
 *
 * Centralized system for managing ARIA live region announcements.
 * Provides polite, assertive, and alert-level announcements for:
 * - Panel expand/collapse
 * - Resize operations
 * - Keyboard navigation
 * - Focus management
 * - Accessibility features
 *
 * WCAG 2.1 AA Compliance:
 * - Uses aria-live for dynamic status updates (4.1.3 Status Messages)
 * - Different politeness levels for different event types
 * - Screen reader-only text (sr-only) for clarification
 * - Automatic cleanup to prevent memory leaks
 */

type AriaLive = 'polite' | 'assertive' | 'off';

interface AnnouncementOptions {
  politeness?: AriaLive;
  clearExisting?: boolean;
  duration?: number; // milliseconds before removing from DOM
}

const DEFAULT_ANNOUNCEMENT_DURATION = 2000; // 2 seconds
const ANNOUNCEMENT_CONTAINER_ID = 'floating-panel-announcements';

/**
 * Get or create the announcement container
 */
function getAnnouncementContainer(): HTMLDivElement {
  let container = document.getElementById(ANNOUNCEMENT_CONTAINER_ID) as HTMLDivElement | null;

  if (!container) {
    container = document.createElement('div');
    container.id = ANNOUNCEMENT_CONTAINER_ID;
    container.className = 'sr-only';
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('aria-atomic', 'true');
    container.style.position = 'absolute';
    container.style.overflow = 'hidden';
    container.style.clip = 'rect(0,0,0,0)';
    container.style.height = '1px';
    container.style.width = '1px';
    container.style.margin = '-1px';
    container.style.padding = '0';
    container.style.border = '0';

    document.body.appendChild(container);
  }

  return container;
}

/**
 * Announce a message to screen readers
 * @param message The message to announce
 * @param options Configuration for the announcement
 */
export function announce(message: string, options: AnnouncementOptions = {}): void {
  const {
    politeness = 'polite',
    clearExisting = false,
    duration = DEFAULT_ANNOUNCEMENT_DURATION,
  } = options;

  if (typeof document === 'undefined') return;

  const container = getAnnouncementContainer();

  // Update aria-live level if needed
  if (container.getAttribute('aria-live') !== politeness) {
    container.setAttribute('aria-live', politeness);
  }

  // Clear existing announcements if requested
  if (clearExisting) {
    container.textContent = '';
  }

  // Create announcement element
  const announcement = document.createElement('p');
  announcement.textContent = message;
  announcement.style.margin = '0';
  announcement.style.padding = '0';

  container.appendChild(announcement);

  // Auto-remove after duration
  if (duration > 0) {
    const timeoutId = setTimeout(() => {
      if (announcement.parentNode) {
        announcement.parentNode.removeChild(announcement);
      }
    }, duration);

    // Store timeout ID for potential cleanup
    (announcement as any).__timeoutId = timeoutId;
  }
}

/**
 * Announce a critical/alert message (assertive politeness)
 */
export function announceAlert(
  message: string,
  options: Omit<AnnouncementOptions, 'politeness'> = {}
): void {
  announce(message, { ...options, politeness: 'assertive' });
}

/**
 * Announce a status update (polite politeness)
 */
export function announceStatus(
  message: string,
  options: Omit<AnnouncementOptions, 'politeness'> = {}
): void {
  announce(message, { ...options, politeness: 'polite' });
}

/**
 * Panel expansion announcement
 */
export function announcePanelExpanded(mode: 'split' | 'overlay'): void {
  const mode_label = mode === 'split' ? 'split view' : 'modal';
  announceStatus(`Agent panel expanded in ${mode_label}`);
}

/**
 * Panel collapse announcement
 */
export function announcePanelCollapsed(): void {
  announceStatus('Agent panel collapsed');
}

/**
 * Resize operation announcement
 */
export function announceResize(direction: 'left' | 'right', pixels: number): void {
  const direction_label = direction === 'left' ? 'narrower' : 'wider';
  announceStatus(`Panel resized ${direction_label} by ${pixels} pixels`);
}

/**
 * FAB drag operation announcement
 */
export function announceFABDragged(position: { x: number; y: number }): void {
  const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
  // Simple logic: determine closest corner based on position
  const isTopHalf = position.y < window.innerHeight / 2;
  const isLeftHalf = position.x < window.innerWidth / 2;
  const corner = corners[(isTopHalf ? 0 : 2) + (isLeftHalf ? 0 : 1)];

  announceStatus(`Floating button repositioned to ${corner}`);
}

/**
 * Focus trap announcement
 */
export function announceFocusTrap(): void {
  announceStatus('Focus trapped within panel. Press Tab or Shift+Tab to navigate, ESC to close.');
}

/**
 * Focus return announcement
 */
export function announceFocusReturned(): void {
  announceStatus('Panel closed. Focus returned to expand button.');
}

/**
 * Keyboard shortcut help announcement
 */
export function announceKeyboardShortcuts(mode: 'split' | 'overlay'): void {
  if (mode === 'split') {
    announceStatus(
      'Keyboard shortcuts: Use arrow keys to resize, Tab to navigate, ESC to close panel. Hold Shift with arrow keys for larger adjustments.'
    );
  } else {
    announceStatus(
      'Keyboard shortcuts: Use Tab to navigate, Shift+Tab to go backwards, ESC to close panel.'
    );
  }
}

/**
 * Accessibility feature announcement
 */
export function announceAccessibilityFeature(feature: string): void {
  announceStatus(`Accessibility feature enabled: ${feature}`);
}

/**
 * Error announcement
 */
export function announceError(message: string): void {
  announceAlert(`Error: ${message}`);
}

/**
 * Create a live region for a specific component
 */
export function createLiveRegion(
  id: string,
  politeness: AriaLive = 'polite',
  atomic: boolean = true
): HTMLDivElement {
  const region = document.createElement('div');
  region.id = id;
  region.setAttribute('aria-live', politeness);
  region.setAttribute('aria-atomic', String(atomic));
  region.className = 'sr-only';

  // Apply sr-only styles
  Object.assign(region.style, {
    position: 'absolute',
    overflow: 'hidden',
    clip: 'rect(0,0,0,0)',
    height: '1px',
    width: '1px',
    margin: '-1px',
    padding: '0',
    border: '0',
  });

  return region;
}

/**
 * Update content in a live region
 */
export function updateLiveRegion(regionId: string, content: string): void {
  if (typeof document === 'undefined') return;

  let region = document.getElementById(regionId);

  if (!region) {
    region = createLiveRegion(regionId);
    document.body.appendChild(region);
  }

  region.textContent = content;
}

/**
 * Clear all announcements
 */
export function clearAllAnnouncements(): void {
  if (typeof document === 'undefined') return;

  const container = document.getElementById(ANNOUNCEMENT_CONTAINER_ID);
  if (container) {
    container.textContent = '';
  }
}

/**
 * Cleanup announcements on component unmount
 */
export function cleanupAnnouncements(): void {
  if (typeof document === 'undefined') return;

  const container = document.getElementById(ANNOUNCEMENT_CONTAINER_ID);
  if (container && container.parentNode) {
    // Clear all timeouts first
    const announcements = container.querySelectorAll('p');
    announcements.forEach((ann: any) => {
      if (ann.__timeoutId) {
        clearTimeout(ann.__timeoutId);
      }
    });

    // Remove container
    container.parentNode.removeChild(container);
  }
}
