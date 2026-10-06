# Configuration Loader - Manual Attribution Overrides

**Implements Task 4.4:** Load and apply manual attribution configuration  
**Validates:** Requirements 2.3 (manual override precedence)

## Overview

The `configLoader.ts` module handles loading manual code attribution overrides from `valuation_config.yaml` and applying them to replace heuristic estimates. This implements the precedence rule that manual configuration always takes priority over automated analysis.

## API

### `cargarSobrescrituras(rutaConfig: string): SobrescrituraDeAtribución[]`

Loads manual attribution overrides from the `attributions.manual` section of a YAML config file.

**Parameters:**

- `rutaConfig` - Path to `valuation_config.yaml`

**Returns:** Array of attribution overrides, empty if none configured

**Throws:** Error if config file not found or YAML is invalid

**Example:**

```typescript
const overrides = cargarSobrescrituras('./config/valuation_config.yaml');
// Returns:
// [
//   {
//     archivo: 'src/components/Scanner.ts',
//     códigoDeFundador: 90,
//     códigoAsistidoPorIA: 10,
//     códigoDeScaffolding: 0
//   }
// ]
```

### `validarSobrescritura(override: SobrescrituraDeAtribución): void`

Validates a single override has percentages that sum to exactly 100.

**Parameters:**

- `override` - Attribution override to validate

**Throws:** Error if:

- Any percentage is outside 0-100 range
- Percentages don't sum to exactly 100
- Values are not numbers

**Example:**

```typescript
validarSobrescritura({
  archivo: 'test.ts',
  códigoDeFundador: 50,
  códigoAsistidoPorIA: 30,
  códigoDeScaffolding: 20,
}); // ✅ No error

validarSobrescritura({
  archivo: 'test.ts',
  códigoDeFundador: 100,
  códigoAsistidoPorIA: 100,
  códigoDeScaffolding: 0,
}); // ❌ Throws: "percentages sum to 200, must be exactly 100"
```

### `aplicarSobrescrituras(atribuciones, sobrescrituras): Map<string, AtribuciónEstimada>`

Applies manual overrides to an attribution map, completely replacing heuristic values.

**Parameters:**

- `atribuciones` - Map of file paths to estimated attributions
- `sobrescrituras` - Array of manual overrides from config

**Returns:** New map with overrides applied (does not mutate original)

**Important:**

- Handles path normalization (forward/backward slashes, case-insensitive)
- Non-existent files in overrides are logged as warnings but don't crash
- Original map is never mutated

**Example:**

```typescript
const estimates = new Map([
  ['src/test.ts', { códigoDeFundador: 50, ... }],
  ['src/other.ts', { códigoDeFundador: 40, ... }]
]);

const overrides = [
  {
    archivo: 'src/test.ts',
    códigoDeFundador: 85,
    códigoAsistidoPorIA: 15,
    códigoDeScaffolding: 0
  }
];

const result = aplicarSobrescrituras(estimates, overrides);
// result.get('src/test.ts') → { códigoDeFundador: 85, ... }
// result.get('src/other.ts') → { códigoDeFundador: 40, ... } (unchanged)
```

### `generarResumenDeOverrides(sobrescrituras): string`

Generates a human-readable summary of configured overrides for logging.

**Parameters:**

- `sobrescrituras` - Array of overrides

**Returns:** Summary string

**Example:**

```typescript
const summary = generarResumenDeOverrides([
  {
    archivo: 'src/a.ts',
    códigoDeFundador: 80,
    códigoAsistidoPorIA: 20,
    códigoDeScaffolding: 0,
  },
]);

console.log(summary);
// Manual Attribution Overrides (1 files):
//   - src/a.ts: 80% founder, 20% IA, 0% scaffolding
```

## YAML Configuration Format

Add manual attribution overrides to `config/valuation_config.yaml`:

```yaml
attributions:
  manual:
    - archivo: 'src/components/ScannerDeWorkspace.ts'
      códigoDeFundador: 90
      códigoAsistidoPorIA: 10
      códigoDeScaffolding: 0

    - archivo: 'src/components/AnalizadorDeCodebase.ts'
      códigoDeFundador: 75
      códigoAsistidoPorIA: 15
      códigoDeScaffolding: 10

    - archivo: 'src/types/attribution.ts'
      códigoDeFundador: 100
      códigoAsistidoPorIA: 0
      códigoDeScaffolding: 0
```

**Important Rules:**

1. Each override must have exactly three percentage fields
2. Percentages must be integers between 0 and 100
3. Percentages must sum to **exactly 100**
4. File paths use forward slashes (case-insensitive matching)

## Integration with AttributionAnalyzer

The `AttributionAnalyzer` component provides an async wrapper function:

```typescript
import { aplicarConfiguración } from './components/AttributionAnalyzer';

// After computing heuristic attributions:
const estimations = new Map(); // populated with estimates
const configPath = './config/valuation_config.yaml';

const final = await aplicarConfiguración(estimations, configPath);
// Returns: estimations with overrides applied
```

## Property 7: Manual Override Precedence

**Validates Requirement 2.3**

For any file with both a heuristic estimate and a manual override:

- The final attribution **must** use values from the override
- All three categories must be completely replaced
- No partial overwrites or blending of values

**Test:** `Property 7: Manual overrides completely replace estimates`

## Error Handling

- **File not found:** Throws descriptive error
- **Invalid YAML:** Throws parse error
- **Invalid percentages:** Throws validation error with details
- **Non-existent file in override:** Logs warning, continues processing
- **Missing config sections:** Returns empty array (default behavior)

## Performance Considerations

- Path normalization uses lowercase string comparison (O(n) per lookup)
- For large projects (1000+ files), consider caching normalized paths
- YAML parsing is done once at startup
- Override application is O(n × m) where n = estimates, m = overrides

## Testing

Full test suite in `configLoader.test.ts`:

- Load empty/missing/invalid YAML
- Validate percentages
- Apply overrides with path variations
- Test property 7 (override precedence)
- Edge cases: non-existent files, case sensitivity, rounding

Run tests:

```bash
npm test -- configLoader.test.ts
```

## Troubleshooting

### "Percentages sum to X, must be exactly 100"

Check your override configuration - the three percentages must total exactly 100.

### "Archivo en sobrescritura no encontrado"

The file path in your override doesn't match any file analyzed. Verify:

- File path is correct
- Use forward slashes: `src/components/File.ts` not `src\components\File.ts`
- File was actually included in the analysis

### No overrides applied

Verify `attributions.manual` exists and is a non-empty array in your YAML config.
