# FACtCHEC — Benchmark de Precisión

**Fecha**: 2026-11-13T19:20:52Z · **Claims evaluados**: 47 · **Tests de extracción**: 3

## Resultados por categoría

| Categoría     | Total | Correctos | Accuracy |
| ------------- | ----- | --------- | -------- |
| true_stats    | 12    | 12        | 100%     |
| true_stats_wb | 4     | 4         | 100%     |
| false_stats   | 16    | 16        | 100%     |
| tricky        | 5     | 5         | 100%     |
| non_numeric   | 7     | 7         | 100%     |
| multi_country | 3     | 3         | 100%     |
| overall       | 47    | 47        | 100%     |

## Distribución de veredictos

| Veredicto             | Count |
| --------------------- | ----- |
| contradicted          | 13    |
| insufficient_evidence | 8     |
| partially_supported   | 4     |
| supported             | 22    |

**Tasa de abstención** (`insufficient_evidence`): 17%
**Detección de claims falsos**: 16/16 (100%)

## Por fuente de evidencia

| Fuente         | Total | OK  | Accuracy |
| -------------- | ----- | --- | -------- |
| national_fresh | 28    | 28  | 100%     |
| world_bank     | 8     | 8   | 100%     |
| web            | 4     | 4   | 100%     |

## Tests de extracción

| Texto                                                 | Claims encontrados | Esperado mín | OK  |
| ----------------------------------------------------- | ------------------ | ------------ | --- |
| Me encanta este producto, es el mejor del mercado.... | 1                  | 0            | ✅  |
| La inflacion fue 5% y el desempleo 8% en 2024. Es ... | 2                  | 2            | ✅  |
| En Uruguay la inflacion fue 4.9% en 2026. En Argen... | 3                  | 3            | ✅  |

## Metodología

- Claims con ground truth conocido (valores oficiales verificados contra INE UY, BCRA AR, BCB BR, FRED US, Eurostat EU, World Bank).
- `expected` = conjunto de veredictos aceptables (el sistema puede abstenerse honestamente en casos ambiguos).
- `false_stats`: claims con valores claramente incorrectos — el sistema debe contradecir o abstenerse, nunca afirmar.
- `non_numeric`: claims sin dato numérico — abstención honesta es el comportamiento correcto.
- `insufficient_evidence` cuenta como 'OK' cuando el claim es ambiguo o sin datos — es la política conservadora del sistema.

## Limitaciones declaradas

- Claims numéricos contra stats oficiales son deterministas (alta accuracy esperada).
- Claims no-numéricos dependen de evidencia web — la abstención es alta por diseño.
- World Bank tiene ~1 año de lag para países sin fuente nacional.
- Este benchmark mide el pipeline actual, no la verdad absoluta — es una medida de consistencia contra fuentes oficiales.
