# Benchmarks reales — ByeBut

Esto no mide al modelo. Mide el repo.

```powershell
python .kiro/harness/sensors/bench.py --suite smoke
python .kiro/harness/sensors/bench.py --suite claims
python .kiro/harness/sensors/bench.py --suite all
```

Resultado: `.kiro/trace/benches/latest.json`

## Cómo agregar un bench de verdad (cuando el repo lo tenga)

Editá `bench.py` y `suites.json`. Ejemplos que vas a querer apenas existan scripts estables:

- `npm test -- --changed`
- `cargo test -p agent-core`
- Playwright smoke del header
- Lighthouse CI de la landing estática (score performance/SEO, no “bonito”)

Regla: un bench que no se puede correr en frío en esta máquina se marca `skip` con razón. Nunca se finge `pass`.
