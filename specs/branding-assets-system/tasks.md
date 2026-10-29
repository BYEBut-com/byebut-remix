# Implementation Plan: Branding Assets System

## Overview

This implementation plan breaks down the Branding Assets System into discrete, incremental coding tasks. The approach follows a layered architecture: first establishing the asset configuration and type system, then building the SVG generator, then the registry and API, and finally the React component integration. Each task validates core functionality early through tests.

## Tasks

- [ ] 1. Set up project structure and core type definitions
  - Create TypeScript interfaces for AssetDefinition, AssetVariant, SVGComponent
  - Define the DesignSystemMapping interface matching design-system-v2.ts colors
  - Create validation utility functions for hex colors and asset configurations
  - _Requirements: 1.1, 1.3, 9.1_

- [ ] 2. Implement design system color integration
  - Create color palette mapping from design-system-v2.ts values
  - Implement color validation (hex format #RRGGBB)
  - Create color substitution utility that replaces placeholder color names with hex values
  - Add unit tests for color substitution edge cases
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [ ]* 2.1 Write property test for design system color substitution
  - **Property 2: Design System Colors Correctly Substituted**
  - **Validates: Requirements 9.2, 9.3**
  - Test that for any design system color, substitution produces exact hex match
  - Run 100+ iterations with all color variants

- [ ] 3. Implement SVG generation engine
  - Create SVGGenerator class with generate() method
  - Implement hand component path generation (open palm, fingers, thumb)
  - Implement atom component generation (nucleus, 3 orbital rings, electrons)
  - Support gradient background generation (emerald→teal)
  - Support solid color backgrounds (white, dark)
  - Support no-background variant
  - _Requirements: 2.1, 2.2, 2.3, 4.2, 4.3, 4.4, 4.5_

- [ ]* 3.1 Write property test for SVG generation
  - **Property 1: SVG Generation Produces Valid XML**
  - **Validates: Requirements 2.1**
  - Test that generated SVG parses as valid XML
  - Run 100+ iterations with random asset definitions

- [ ] 4. Implement XML validation and accessibility checks
  - Create Validator class with validate() method returning ValidationResult
  - Implement XML schema validation
  - Implement accessibility check for `<title>` and `<desc>` elements
  - Implement file size validation (< 2000 bytes)
  - Add detailed error reporting
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 7.1, 7.2_

- [ ]* 4.1 Write property test for file size validation
  - **Property 3: File Size Within Threshold**
  - **Validates: Requirements 7.1, 7.2**
  - Test that all generated variants are ≤ 2000 bytes
  - Run 100+ iterations with various component complexities

- [ ]* 4.2 Write property test for accessibility elements
  - **Property 4: Accessibility Elements Present**
  - **Validates: Requirements 3.1, 3.2**
  - Test that generated SVG contains both title and desc
  - Run 100+ iterations with different accessibility configurations

- [ ] 5. Create ByeBut logo asset definitions
  - Define byebut-logo base asset with hand and atom components
  - Define default variant (gradient background, white hand, teal atom)
  - Define white variant (solid white background, primary hand, accent atom)
  - Define dark variant (solid dark background, white hand, gold atom)
  - Define icon variant (no background, primary colors)
  - Validate all variant configurations
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

- [ ] 6. Generate ByeBut logo SVG files
  - Generate byebut-logo.svg (default variant)
  - Generate byebut-logo-white.svg (white variant)
  - Generate byebut-logo-dark.svg (dark variant)
  - Generate byebut-icon.svg (icon variant)
  - Validate each generated file against accessibility and size requirements
  - Write all files to /public/ directory
  - _Requirements: 2.4, 2.5, 6.1, 7.4_

- [ ] 7. Implement Asset Registry system
  - Create AssetRegistry class with register(), getAsset(), getVariant() methods
  - Implement asset indexing by ID with O(1) lookup
  - Implement variant lookup by asset ID and variant ID
  - Implement listAssets() and listVariants() methods
  - Add export() method for JSON output
  - _Requirements: 1.2, 1.5, 1.6, 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ]* 7.1 Write property test for registry idempotence
  - **Property 5: Asset Registry Lookup Idempotence**
  - **Validates: Requirements 5.4**
  - Test that repeated lookups with same parameters return equivalent results
  - Run 100+ iterations with random asset IDs

- [ ]* 7.2 Write property test for variant color isolation
  - **Property 6: Variant Color Isolation**
  - **Validates: Requirements 1.1**
  - Test that changing one variant's colors doesn't affect other variants
  - Run 100+ iterations with multiple variants

- [ ] 8. Create React Logo Component
  - Create Logo.tsx component accepting variant prop (default, white, dark, icon)
  - Implement lazy-loading of SVG assets using dynamic import
  - Implement fallback UI for missing assets
  - Add support for size, className, alt props
  - Add TypeScript props interface (LogoProps)
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [ ]* 8.1 Write unit tests for Logo component
  - Test default variant renders
  - Test all variants (white, dark, icon) render
  - Test size and className props apply correctly
  - Test alt text sets accessibility
  - Test fallback renders when asset missing
  - _Requirements: 6.1, 6.4, 6.6_

- [ ] 9. Checkpoint - Ensure all core functionality tests pass
  - Run all unit tests: `npm test -- branding-assets`
  - Run all property tests: `npm test -- branding-assets --pbt`
  - Verify all generated SVG files exist in /public/
  - Confirm file sizes are < 2KB
  - Ask the user if questions arise

- [ ] 10. Integrate asset generator into build process
  - Create asset-generator.ts build script
  - Load asset definitions from configuration file
  - Call SVG generator for all variants
  - Write results to /public/
  - Add build step to package.json
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [ ]* 10.1 Write integration tests for build process
  - Test asset generation runs without errors
  - Test all variants generated successfully
  - Test build fails if validation fails
  - Test build is idempotent (same output on repeated runs)
  - _Requirements: 8.2, 8.3, 8.4, 8.5_

- [ ] 11. Integrate Logo component into key pages
  - Add Logo to landing page header
  - Add Logo to dashboard header
  - Test rendering in browser (manual check)
  - Verify responsive behavior on mobile/tablet/desktop
  - _Requirements: 6.1, 6.3, 7.5_

- [ ] 12. Error handling and edge cases
  - Implement error handling for missing color definitions
  - Add fallback for unavailable asset variants
  - Create clear error messages for validation failures (size, accessibility, XML)
  - Test error scenarios with provided test utilities
  - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [ ]* 12.1 Write unit tests for error scenarios
  - Test invalid color reference handling
  - Test oversized SVG rejection
  - Test missing accessibility elements detection
  - Test XML parsing error handling
  - _Requirements: 10.1, 10.2_

- [ ] 13. Final checkpoint - Ensure all tests pass
  - Run full test suite: `npm test`
  - Run type checking: `npm run type-check`
  - Run linting: `npm run lint`
  - Verify no console warnings or errors
  - Ask the user if questions arise

- [ ] 14. Documentation and export
  - Add JSDoc comments to all public interfaces and methods
  - Export AssetRegistry from main module
  - Create ASSETS.md documentation with variant guide
  - Document color mapping for future asset creators
  - _Requirements: 5.5, 1.1_

## Notes

- Tasks marked with `*` are optional test sub-tasks and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests validate universal correctness properties (should hold for 100+ random inputs)
- Unit tests validate specific examples and edge cases
- Checkpoints at tasks 9 and 13 ensure incremental validation
- Asset generation tasks (5, 6) use TypeScript with no external CLI tools
- React component requires TypeScript and React 18+

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2"] },
    { "id": 1, "tasks": ["2.1", "3"] },
    { "id": 2, "tasks": ["3.1", "4"] },
    { "id": 3, "tasks": ["4.1", "4.2", "5"] },
    { "id": 4, "tasks": ["6", "7"] },
    { "id": 5, "tasks": ["7.1", "7.2", "8"] },
    { "id": 6, "tasks": ["8.1", "10"] },
    { "id": 7, "tasks": ["10.1", "11"] },
    { "id": 8, "tasks": ["12"] },
    { "id": 9, "tasks": ["12.1", "14"] }
  ]
}
```

---

## 🎯 Summary

**Total Tasks**: 14 (including 8 optional test sub-tasks)
**Core Implementation Tasks**: 10
**Optional Test Tasks**: 8
**Estimated Implementation Time**: 4-6 hours (core), 8-10 hours (with full test coverage)

**Workflow**:

1. Types & config (Tasks 1-2)
2. SVG generation engine (Tasks 3-4)
3. Logo asset creation (Tasks 5-6)
4. Registry system (Task 7)
5. React component (Task 8)
6. Build integration (Task 10)
7. Testing & refinement (Tasks 11-14)

**Deliverables**:

- ✅ 4 SVG files in /public/ (already created in Paso 1)
- TypeScript interfaces and classes
- Asset registry system
- React Logo component
- Build integration
- Comprehensive test suite

You can now execute tasks by opening **tasks.md** and clicking "Start task" next to any task item.
