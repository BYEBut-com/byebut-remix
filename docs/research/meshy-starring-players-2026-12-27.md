# Meshy "Starring Your Players" Skill — Research

**Fecha**: 2026-12-27
**Fuente**: Paste de pantalla Meshy App (Skill marketplace)
**Propósito**: Análisis de patrón hero slot/UGC avatares para game-dev sidecar ByeBut

---

## Qué es

Skill del marketplace de Meshy (meshy.ai) que enseña al agente de Meshy a agregar un **"hero slot"** (espacio intercambiable para el personaje jugador) a juegos 3D generados. Cuando el juego se publica en meshy.ai, un visitante puede jugar con su propio avatar/hero en lugar del personaje original.

## Contenido del paquete

| Componente | Cantidad | Tamaño típico | Descripción |
|---|---|---|---|
| Instrucciones (SKILL.md) | 1 | ~10 KB | Contrato de la skill: cuándo aplicar, cómo integrar, reglas de publicación |
| Scripts `.mjs` | 16 | 4–47 KB c/u | `new-game.mjs`, `add-to-game.mjs`, `check.mjs` (47 KB, validador), `reference.mjs`, `hero-status.mjs` |
| SDK JS | 1 paquete | ~200 KB | Runtime del slot: `core/slots/` (retargeting animaciones, fit de cuerpo) + `core/sdk/` (bridge página↔juego) |
| Referencias | 10 | ~40 KB | API docs, hero settings, rooms (multiplayer), testing |
| Mini-demo "Gift Dash" | 1 juego completo | — | Ejemplo funcional: 45 seg, 8 regalos, slot ya puesto |
| Assets | 3 | — | `player.glb` (biped riggeado, 24 huesos), `hero-reference.png`, cover.jpg |

## Patrón técnico

### 1. Declaración del slot

`public/meshy-game.json` define:
- `slot.rig.kind`: `meshy-biped-24` (Meshy rigging, 24 huesos), `skin` (otro rig), `none` (sin huesos)
- `hero.look`: outfit default, height en metros, descripción del cuerpo
- `web.moves`: clips que el hero reproduce
- `web.hudCorner`: donde el badge del hero cubre controles del juego

### 2. Integración en código (src/game.js)

```javascript
import { meshySite } from "../core/slots/index.js";
const site = meshySite(); // antes de cargar modelos

const player = placeModel("models/player.glb", scene, { onReplace: bind });
player.ready.then((own) => {
  bind(own);
  site.slot("player", { kind: "character", holder: player.holder, own, bind });
});
// update(delta): …; site.update(); // cada frame
```

`bind({ model, animations, stride })` inyecta el cuerpo nuevo: mixer, clip del estado, stride para speed.

### 3. Botones sociales

```javascript
site.actions(({ share, makeHero, playWithFriends }) => …)
```
- Cada botón aparece solo si la página lo ofrece
- `playWithFriends` solo en juegos con rooms (se muestra en title/game-over screen)

### 4. Multiplayer por ref

- Cada jugador guarda su `ref` (token de share público) en snapshot del room
- View envía `site.ref()` mientras corre el match
- Cada otro jugador es `site.figure` con ese ref
- Sin share público o en `?room=dev` locales: jugador usa personaje original del juego

### 5. Workflow de desarrollo

**Juego nuevo**:
```bash
node "<Skill folder>/scripts/new-game.mjs" "<Packaged Skills folder>/meshy-web-games/templates/game" <new folder>
```
Copia mini-demo Gift Dash como base, reemplaza contenido según lo que pida el usuario.

**Juego existente**:
```bash
node "<Skill folder>/scripts/add-to-game.mjs" <game folder>
```
Copia SDK a `core/slots/` y `core/sdk/`, escribe `public/meshy-game.json` sin tocar nada del juego.

**Validación antes de empaquetar**:
```bash
node "<Skill folder>/scripts/check.mjs" <game folder>
```
Exit 2: corrige problemas listados, re-running hasta OK.

**Verificación post-publish**:
```bash
node "<Skill folder>/scripts/hero-status.mjs" "<page>" --wait 15
```
Meshy revisa el hero minutos después de publish; puede aprobar o rechazar. Rechazado: ofrecer un cambio, publicar solo si el usuario acuerda (una vez).

**Regenerar foto del hero** (cuando cambia el modelo):
```bash
node "<Skill folder>/scripts/reference.mjs" <game folder>
```

## Reglas de publicación

- El hero debe ser ASCII English, sin nombres de personajes/brands/marcas registradas
- `look.name` es un rol ("Young Lamplighter"), nunca un nombre propio
- Meshy checkea al publicar; hero que rompa reglas o sea rechazado por review queda fuera, el juego corre sin él
- Juego compartido solo por link nunca ofrece swap

## Relevancia para ByeBut

1. **UGC de avatares**: Patrón directamente aplicable al casino vertical y game-dev sidecar (`rust-game-dev-sidecar`)
2. **Bridge página↔juego**: `site.actions` para botones sociales (share, makeHero, playWithFriends) es un patrón reutilizable
3. **Multiplayer por ref**: Sistema de referencias públicas para avatares en salas — interesante para gaming responsable
4. **Gate de moderación**: Meshy revisa contenido post-publish, puede rechazar — patrón de compliance útil

## Notas

- Scripts leen solo la carpeta de la skill y escriben solo en la carpeta del juego
- El mini-demo Gift Dash es el starting point canonical (como dice design.md)
- El SDK mantiene el slot cuando se republisha el juego, con o sin la skill

---

**Estado**: Research completado, destilado a battery RAG (domain=gamedev:hero_slot_ugc)
