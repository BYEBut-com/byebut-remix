# Roulette Vintage — Paquete de juego ByeBut Games

**game_id**: `byebut-roulette-roulette-vintage` · **type**: `roulette` · **version**: `1.0.0`
**Licencia**: `byebut-games-playmoney-v1` — play-money/B2B. Uso comercial sujeto a acuerdo.
**RTP objetivo**: 97.3% · **Volatilidad**: low
**Apuestas**: 1–10000 · **Máx. win**: 36x

## Contenido del paquete

| Archivo         | Contenido                                                                            |
| --------------- | ------------------------------------------------------------------------------------ |
| `manifest.json` | Metadatos completos: tema (paleta, symbol_set), math spec, assets, flags de fairness |
| `math.json`     | Matemática ejecutable: paytable/symbols (slots) o crash config + spec de fairness    |
| `package.json`  | Ficha comercial: commit público, nonce inicial, fecha de exportación                 |

## Fairness verificable (provably fair)

El motor usa commit-reveal:

1. `server_seed_commit = blake3(server_seed)` — publicado en `package.json`
   y en `GET /api/v1/game-dev/casino/games/byebut-roulette-roulette-vintage` → `server_seed_commit`.
2. Cada round se deriva de `blake3(server_seed | client_seed | nonce)`
   (ChaCha20Rng). Mismo triple → mismo resultado, siempre.
3. Verificación: `POST /api/v1/game-dev/casino/games/byebut-roulette-roulette-vintage/verify`
   con `{nonce, bet, client_seed, bets?, cashout?}` reproduce el round
   sin mutar estado. Con `?reveal=true` en el GET se expone
   `server_seed_hex` para auditoría (rotar después).

## Integración (operador licencido)

- **Demo/API**: consumir `/api/v1/game-dev/casino/*` del sidecar
  (proxy Express en `/api/v1/game-dev/casino/*`).
- **Motor propio**: la matemática es determinista y portable — replicar
  `blake3(seed|client|nonce)` → ChaCha20Rng → algoritmo del juego
  (ver `math.json` para paytable/config exacta).
- **Assets**: `manifest.json → assets[]` referencia asset_ids generados
  por `/api/v1/assets/generate` con `genre:"casino"` (chroma magenta +
  trim, ver docs/GAME_GENRE_PLAYBOOKS.md).

## Disclaimer

Play-money/B2B: este paquete NO incluye operación de apuestas con dinero
real ni licencia de juego. El operador licenciado asume sus obligaciones
regulatorias (KYC/AML, geolocalización, límites, edad mínima) en su
jurisdicción. Ver docs/CASINO_GAMES.md §Limitaciones.
