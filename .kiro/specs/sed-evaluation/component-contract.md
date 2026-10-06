# Component Contract: PredictionsPanel

**Status**: Defined for Wave 8/9 integration (P2.8.1)  
**Last Updated**: 2026-09-30  
**Location**: `landing-next/src/components/ide/PredictionsPanel.tsx`

---

## Interface Definition

### Props

```typescript
/**
 * PredictionsPanel Component Props
 *
 * Predictions panel displays AI-generated code predictions for the IDE.
 * Manages loading, error states, and user interactions.
 */
interface PredictionsPanelProps {
  /** Array of code predictions from the analysis engine */
  predictions: Prediction[];

  /** Loading state indicator */
  isLoading: boolean;

  /** Error state, if any occurred during prediction generation */
  error?: Error | null;

  /** Callback when user clicks on a prediction to apply it */
  onPredictionClick?: (predictionId: string) => void;

  /** Callback when user dismisses/closes the panel */
  onClose?: () => void;

  /** Optional: Maximum number of predictions to display */
  maxPredictions?: number;

  /** Optional: Enable dark mode styling */
  darkMode?: boolean;
}

/**
 * Individual Prediction Object
 */
interface Prediction {
  /** Unique identifier for the prediction */
  id: string;

  /** Predicted code snippet (can be single line or multi-line) */
  code: string;

  /** Human-readable description of what the prediction does */
  description: string;

  /** Confidence score (0.0 to 1.0) indicating prediction quality */
  confidence: number;

  /** Type of prediction (code, comment, refactor, test, etc.) */
  type: 'code' | 'comment' | 'refactor' | 'test' | 'doc' | 'other';

  /** Optional: Relative file/line where prediction applies */
  location?: {
    line?: number;
    column?: number;
    file?: string;
  };

  /** Optional: Tags for categorization (e.g., ['performance', 'security']) */
  tags?: string[];

  /** Timestamp when prediction was generated */
  timestamp: Date;
}
```

---

## Component Behavior

### Rendering States

#### 1. Loading State

```typescript
// Display skeleton loaders or spinner
// Show: "Generating predictions..."
// Disable: All interaction buttons
```

#### 2. Success State

```typescript
// Display list of predictions
// Sort by: confidence score (descending)
// Show: Code preview, description, confidence indicator
// Enable: Click to apply, dismiss individual items
```

#### 3. Error State

```typescript
// Display error message
// Show: Retry button
// Show: Contact support link if error persists
// ErrorState type: {
//   code: string;  // e.g., "TIMEOUT", "API_ERROR"
//   message: string;
//   retryable: boolean;
// }
```

#### 4. Empty State

```typescript
// Display: "No predictions available"
// Show: Tips for better predictions (e.g., "Write more context")
```

---

## Default Behavior

### Props Defaults

```typescript
const defaultProps: Partial<PredictionsPanelProps> = {
  predictions: [],
  isLoading: false,
  error: null,
  maxPredictions: 10,
  darkMode: false,
};
```

### Keyboard Shortcuts

| Key              | Action                                 |
| ---------------- | -------------------------------------- |
| `Escape`         | Close panel                            |
| `Enter`          | Apply selected prediction              |
| `↑↓`             | Navigate predictions (if list focused) |
| `Ctrl/Cmd+Enter` | Apply top prediction                   |

---

## Accessibility Requirements

- [ ] **ARIA Labels**: All buttons have `aria-label`
- [ ] **Keyboard Navigation**: Full keyboard support (no mouse required)
- [ ] **Color Contrast**: WCAG AA minimum (4.5:1 for text)
- [ ] **Focus Management**: Tab order logical, focus visible
- [ ] **Screen Reader**: List announces count "7 predictions available"
- [ ] **Loading State**: `aria-busy="true"` during loading
- [ ] **Error State**: `role="alert"` on error messages

---

## Styling Requirements

### Theming

```typescript
// Light Mode (default)
colors: {
  background: "#ffffff",
  border: "#e5e7eb",
  text: "#1f2937",
  codeBackground: "#f3f4f6",
  confidenceHigh: "#10b981",     // Green (>0.8)
  confidenceMedium: "#f59e0b",   // Amber (0.5-0.8)
  confidenceLow: "#ef4444",      // Red (<0.5)
}

// Dark Mode (when darkMode prop = true)
colors: {
  background: "#1f2937",
  border: "#374151",
  text: "#f3f4f6",
  codeBackground: "#111827",
  confidenceHigh: "#10b981",
  confidenceMedium: "#f59e0b",
  confidenceLow: "#ef4444",
}
```

### Responsive Breakpoints

| Breakpoint            | Behavior                                      |
| --------------------- | --------------------------------------------- |
| Mobile (<640px)       | Single column, full width, dismiss to sidebar |
| Tablet (640px-1024px) | List view, 70% width, bottom panel            |
| Desktop (>1024px)     | Side panel, 25-30% width, resizable           |

---

## Performance Requirements

| Metric          | Target | Method                             |
| --------------- | ------ | ---------------------------------- |
| **Render Time** | <100ms | Use React.memo + useMemo           |
| **List Scroll** | 60fps  | Virtualization if >20 items        |
| **Memory**      | <10MB  | Cleanup subscriptions, limit cache |
| **First Paint** | <200ms | Lazy load descriptions             |

---

## Testing Requirements

### Unit Tests (vitest)

- [ ] Renders with empty predictions
- [ ] Renders with 10+ predictions
- [ ] Handles loading state
- [ ] Handles error state with retry
- [ ] Calls onPredictionClick when item clicked
- [ ] Keyboard shortcuts work (Escape, Enter, Arrow keys)
- [ ] Dark mode toggle applies styles

### Integration Tests (vitest + jsdom)

- [ ] IDEDashboard renders PredictionsPanel when tab active
- [ ] Panel persists state across tab switches
- [ ] onClose callback triggers panel collapse

### E2E Tests (Cypress)

- [ ] User can see predictions in IDE
- [ ] User can click prediction to apply code
- [ ] Panel responsive on mobile breakpoint
- [ ] Dark mode persists on page reload

---

## Error Handling

### Error Types

```typescript
enum PredictionErrorCode {
  TIMEOUT = 'TIMEOUT',
  API_ERROR = 'API_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  INVALID_CONTEXT = 'INVALID_CONTEXT',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED',
}

interface PredictionError {
  code: PredictionErrorCode;
  message: string;
  retryable: boolean;
  retryAfterMs?: number;
}
```

### Fallback Strategy

1. **If error is retryable**: Show retry button, retry after 3 seconds (user can click earlier)
2. **If error not retryable**: Show error message + link to docs
3. **If sidecar offline**: Fallback to empty state "Predictions unavailable (offline mode)"

---

## Dependency Graph

```
PredictionsPanel
├── React hooks (useState, useEffect, useCallback, useMemo)
├── IDEDashboard (parent component)
├── API client (fetchPredictions)
├── Styling (Tailwind CSS / CSS modules)
├── Icons (lucide-react or custom)
└── Accessibility (ARIA utilities)
```

---

## Integration Points

### Props from IDEDashboard

```typescript
// IDEDashboard passes:
<PredictionsPanel
  predictions={predictions}        // From API response
  isLoading={isLoading}            // From loading state
  error={error}                    // From error state
  onPredictionClick={handleApply}  // Callback to apply code
  onClose={handlePanelClose}       // Callback to close panel
  darkMode={theme === 'dark'}      // From theme context
/>
```

### Data Flow

```
IDEDashboard (parent)
  ├─ useEffect: Fetch predictions on mount
  ├─ state: [predictions, setP...], [loading, setL...], [error, setE...]
  └─ Render: <PredictionsPanel {...props} />
      ├─ Render: Loading spinner (if isLoading)
      ├─ Render: Error alert (if error)
      ├─ Render: Prediction list
      │   └─ Render: Prediction item
      │       └─ onClick → onPredictionClick(id) → Parent handles apply
      └─ Keyboard handlers → onClose() → Parent handles collapse
```

---

## Notes for Implementation

- **Don't**: Directly modify code files from PredictionsPanel (use callback)
- **Do**: Emit events/callbacks for parent to handle state changes
- **Don't**: Hardcode API endpoints (pass via props or context)
- **Do**: Use environment variables for config
- **Don't**: Display raw error stack traces (user-friendly messages only)
- **Do**: Log errors to console in dev mode

---

## Checklist for Wave 8 Testing

- [ ] Unit tests pass: 8/8 ✅
- [ ] Integration tests pass: 3/3 ✅
- [ ] E2E tests pass: 4/4 ✅
- [ ] Coverage: ≥85% lines, ≥80% branches ✅
- [ ] Accessibility audit: WCAG AA ✅
- [ ] Dark theme tested ✅
- [ ] Responsive on 3 breakpoints ✅
- [ ] Keyboard shortcuts work ✅
- [ ] Error handling tested ✅
- [ ] JSDoc comments complete ✅

---

## References

- Design: `.kiro/specs/sed-evaluation/design.md`
- Tasks: `.kiro/specs/sed-evaluation/tasks.md` (P2.8-P2.10)
- AGENTS.md: Section 1.2 (Component Contract Protocol)
