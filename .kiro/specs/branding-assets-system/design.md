# Design Document: Branding Assets System

## Overview

The Branding Assets System provides a centralized, programmatic way to manage, generate, and serve branded visual assets (logos, icons, backgrounds) in multiple color variants and formats. It integrates with ByeBut's design system (design-system-v2.ts) to ensure all assets maintain consistent branding guidelines and color specifications. The system supports dynamic variant generation (white, dark, default, icon-only) and serves SVG assets efficiently through a public CDN.

## Architecture

```mermaid
graph TD
    A[Design System v2] -->|Color Palette| B[Asset Generator]
    B -->|Creates SVGs| C[Public Assets Directory]
    C -->|Serves| D[Frontend Components]
    D -->|Logo.tsx| E[UI Rendering]
    D -->|Icon Components| E
    
    F[Config: Asset Variants] -->|Defines| B
    B -->|Validates| G[Asset Quality]
    G -->|Size < 2KB| C
    G -->|Accessibility| C
```

### Component Interaction Flow

```mermaid
sequenceDiagram
    participant Frontend as Frontend (Next.js)
    participant AssetSys as Asset System
    participant SVGGen as SVG Generator
    participant Disk as Public Directory
    
    Frontend->>AssetSys: Request asset variant
    AssetSys->>SVGGen: Generate SVG with colors
    SVGGen->>SVGGen: Apply design-system colors
    SVGGen->>SVGGen: Validate XML & a11y
    SVGGen->>Disk: Save to /public/
    Disk-->>Frontend: Serve static SVG
    Frontend->>Frontend: Render in component
```

## Components and Interfaces

### Component 1: Asset Configuration

**Purpose**: Define all asset variants, their color specifications, and generation rules

**Interface**:
```typescript
interface AssetVariant {
  id: string                    // Unique identifier (e.g., "byebut-logo-white")
  name: string                  // Display name
  background: 'gradient' | 'solid' | 'none'
  backgroundColorStart?: string // Hex color (design-system colors)
  backgroundColorEnd?: string   // For gradients
  strokeColor: string           // Hex color for strokes
  fillColor?: string            // Hex color for fills
  accentColor?: string          // Secondary color
  format: 'svg'                 // Currently SVG only
  width: number                 // Default 100
  height: number                // Default 100
  viewBox: string               // SVG viewBox value
  accessibilityTitle: string    // SVG <title>
  accessibilityDesc: string     // SVG <desc>
}

interface AssetDefinition {
  id: string                    // Asset identifier (e.g., "byebut-logo")
  name: string                  // Asset name
  description: string           // What this asset depicts
  components: SVGComponent[]    // Hand, atom, etc.
  variants: AssetVariant[]      // All color variants
  metadata: {
    maxFileSize: number         // 2000 bytes default
    targetFormat: 'svg'
    createdAt: string
    version: string
  }
}

interface SVGComponent {
  id: string                    // "hand", "atom", "background"
  type: 'path' | 'circle' | 'ellipse' | 'group'
  attributes: Record<string, string | number>
  content?: string              // SVG path data or XML
  children?: SVGComponent[]
}
```

### Component 2: SVG Generator

**Purpose**: Generate SVG files from asset definitions with specified color variants

**Responsibilities**:
- Parse asset definition and component specifications
- Apply color values from design system
- Generate valid XML/SVG output
- Validate file size and accessibility requirements
- Write SVG to public directory

**Interface**:
```typescript
interface SVGGenerator {
  generate(asset: AssetDefinition, variant: AssetVariant): string
  validate(svg: string): ValidationResult
  write(filename: string, content: string): Promise<void>
  getFileSize(content: string): number
  generateAllVariants(asset: AssetDefinition): Promise<Map<string, string>>
}

interface ValidationResult {
  isValid: boolean
  errors: string[]
  warnings: string[]
  fileSize: number
  accessibility: {
    hasTitle: boolean
    hasDesc: boolean
    hasProperLabels: boolean
  }
}
```

### Component 3: Asset Registry

**Purpose**: Maintain a catalog of all available assets and their variants

**Responsibilities**:
- Index all generated assets
- Track variant availability
- Provide asset lookup by ID
- Support dynamic variant query

**Interface**:
```typescript
interface AssetRegistry {
  register(asset: AssetDefinition): void
  getAsset(id: string): AssetDefinition | null
  getVariant(assetId: string, variantId: string): AssetVariant | null
  listAssets(): AssetDefinition[]
  listVariants(assetId: string): AssetVariant[]
  export(): Record<string, AssetDefinition>
}
```

### Component 4: Logo Component (React)

**Purpose**: Render branded logos in the UI using generated SVG assets

**Responsibilities**:
- Accept variant prop (default, white, dark, icon)
- Lazy-load SVG assets
- Handle missing assets gracefully
- Support alt text and accessibility

**Interface**:
```typescript
interface LogoProps {
  variant?: 'default' | 'white' | 'dark' | 'icon'
  size?: number
  className?: string
  alt?: string
  loading?: 'lazy' | 'eager'
}

interface Logo extends React.FC<LogoProps> {}
```

## Data Models

### Asset Definition Model

```typescript
interface ByeBut_Logo_Asset extends AssetDefinition {
  id: 'byebut-logo'
  components: [
    { id: 'hand', type: 'group' },
    { id: 'atom', type: 'group' },
    { id: 'background', type: 'rect' }
  ]
  variants: [
    { id: 'default', background: 'gradient', ... },
    { id: 'white', background: 'solid', ... },
    { id: 'dark', background: 'solid', ... },
    { id: 'icon', background: 'none', ... }
  ]
}
```

**Validation Rules**:
- All color values must be valid hex codes (#RRGGBB format)
- All color values must reference design-system-v2.ts palette
- File size must be < 2KB per asset
- SVG must include both `<title>` and `<desc>` elements
- Filename must match pattern: `[asset-id]-[variant-id].svg`

### Design System Color Mapping

```typescript
interface DesignSystemMapping {
  primary: '#059669'        // Emerald-600 (Wellbeing)
  accent: '#0d9488'         // Teal (Technology)
  gold: '#fbbf24'           // Gold (Energy/Accents)
  white: '#ffffff'          // White (Neutrals)
  dark: '#0f172a'           // Slate-900 (Backgrounds)
  gradient: {
    heroStart: '#059669'    // Emerald → Teal
    heroEnd: '#0d9488'
  }
}
```

## Error Handling

### Error Scenario 1: Invalid Color Value

**Condition**: A variant specifies a color not in the design system palette
**Response**: Validation fails with clear error message indicating which color is invalid and which palette colors are available
**Recovery**: Update variant configuration to use valid design-system color

### Error Scenario 2: File Size Exceeds Limit

**Condition**: Generated SVG exceeds 2KB threshold
**Response**: Generator logs warning, provides file size report
**Recovery**: Simplify SVG geometry, reduce stroke widths, or compress paths

### Error Scenario 3: Missing Accessibility Elements

**Condition**: Generated SVG lacks `<title>` or `<desc>` elements
**Response**: Validation fails before writing to disk
**Recovery**: Add title and description to asset variant configuration

### Error Scenario 4: Invalid SVG XML

**Condition**: Generated XML is malformed or doesn't parse
**Response**: Parser throws error with line number and issue
**Recovery**: Review SVG component definitions for syntax errors

## Testing Strategy

### Unit Testing Approach

- Test SVG generation for each variant produces valid XML
- Test color value substitution from design system
- Test file size validation against 2KB threshold
- Test accessibility element presence (title, desc)
- Test error handling for invalid configurations
- Test asset registry lookup by ID and variant

### Property-Based Testing Approach

**Property Test Library**: fast-check (JavaScript)

**Property Tests**:
1. For any valid asset definition, generated SVG must parse as valid XML
2. For any design-system color, substituted color in SVG must match exact hex value
3. For any SVG variant, file size must be <= 2000 bytes
4. For any SVG with accessibility elements, validator must confirm both `<title>` and `<desc>` present
5. For any asset in registry, lookup by ID returns consistent result across multiple queries (idempotence)

### Integration Testing Approach

- Test full pipeline: Asset definition → Generation → Registry → Frontend component
- Test dynamic variant generation for all 4 ByeBut logo variants
- Test SVG asset served correctly from /public/ directory
- Test component renders without errors with missing asset fallback

## Performance Considerations

- SVG files are static assets served from CDN, no runtime generation needed
- Asset generation runs at build time only
- File size target < 2KB ensures fast download and rendering
- Lazy-loading SVG assets in React components reduces initial bundle
- Asset registry uses in-memory lookup (O(1) for direct ID access)

## Security Considerations

- SVG files contain no executable code (no JavaScript in SVGs)
- All color values hardcoded from design system, no user input injection
- File writing restricted to /public/ directory (whitelisted)
- XML validation prevents malformed SVG that could cause parsing attacks
- Accessibility elements validated to prevent attribute injection

## Dependencies

- **design-system-v2.ts**: Color palette and brand constants
- **fast-check**: Property-based testing framework (dev dependency)
- **Next.js 14+**: React framework for component rendering
- **libxml2** (optional): For advanced SVG validation

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system.*

### Property 1: SVG Generation Produces Valid XML

*For any* valid AssetDefinition and AssetVariant combination, the generated SVG string SHALL parse as valid XML without errors.

**Validates: Requirements 2.1, 2.2**

### Property 2: Design System Colors Correctly Substituted

*For any* design system color value (primary, accent, gold, white, dark), when substituted into an SVG variant, the resulting hex code in the SVG SHALL exactly match the specified design system color.

**Validates: Requirements 1.3, 2.3**

### Property 3: File Size Within Threshold

*For any* generated SVG asset variant, the file size in bytes SHALL be less than or equal to 2000 bytes.

**Validates: Requirements 2.4**

### Property 4: Accessibility Elements Present

*For any* SVG asset generated with accessibility enabled, the resulting XML string SHALL contain exactly one `<title>` element and at least one `<desc>` element.

**Validates: Requirements 2.5, 3.1**

### Property 5: Asset Registry Lookup Idempotence

*For any* asset ID registered in the AssetRegistry, multiple sequential lookups by ID SHALL return equivalent AssetDefinition objects (same properties, same values).

**Validates: Requirements 1.2, 3.2**

### Property 6: Variant Color Isolation

*For any* two different asset variants, changes to one variant's color configuration SHALL not affect the other variant's color values in the registry.

**Validates: Requirements 1.1, 3.3**
