# Meshy Verticales Completas — Research

**Fecha**: 2026-12-27
**Fuente**: Meshy docs, pricing, GitHub meshy-3d-agent
**Propósito**: Mapeo completo de todas las verticales de generación 3D de Meshy para fusión híbrida con ByeBut

---

## Verticales de Meshy

### 1. 3D Generation

| Capability | Description | Credits |
|---|---|---|
| Text to 3D | Generate 3D models from text descriptions | 20-35 |
| Image to 3D | Convert single or multiple images to 3D | 20-35 |
| Multi-Image to 3D | Up to 4 images of one object | 20-35 |
| Mesh only (no texture) | Geometry only | 20 (dense), 5 (lite/T2) |
| + 2K/4K textures | Mesh + PBR textures | 30 |
| + 8K textures | Mesh + 8K PBR | 35 |

**Modelos**: Meshy 7.5 (2M+ faces), 7.1 (900K faces), 6 (678K faces), 6 Lite (30K faces), T2/T2.5 (Smart Topology, 30K faces), T3 Preview (game assets, quad/triangle).

### 2. AI Texturing / Retexturing

| Capability | Description | Credits |
|---|---|---|
| AI Texturing | Generate PBR textures from text or image | 10 (2K), 15 (8K) |
| Retexture | Replace existing textures | 10-15 |
| PBR Maps | Albedo, metallic, roughness, normal (+ emission on Meshy-6) | included with texturing |
| Meshy N1 | Stylized 2K base color from reference only | 10 |

**Textura models**: Meshy 7 (flagship, PBR), Meshy N1 (stylized), Meshy 6, Meshy 6 Lite.

### 3. Mesh Processing

| Capability | Description | Credits |
|---|---|---|
| Remesh | Rebuild topology, polycount, export format | 5 |
| Convert | Format conversion without remesh (GLB/FBX/OBJ/USDZ/3MF/BLEND) | 1 |
| Resize | Rescale to real-world size (height/longest-side/auto) | 1 |
| UV Unwrap | Generate clean UV layout (GLB, ≤40k faces) | 5 |
| Model Edit | Change shape from sentence | 20 |

**Remesh modes**: triangle vs quad topology, adaptive mode for batch optimization, target polycount 100-15K (Smart Topology), up to 300K (standard).

### 4. Auto-Rigging

| Capability | Description | Credits |
|---|---|---|
| Auto-Rigging | Add skeleton to humanoid/quadruped, ≤300k faces | 0 (web), 5 (API) |
| Rigging Check | Verify if model can be rigged | free |
| Basic animations | Walking + running included | free |

**Rig types**: Humanoid (Mixamo-compatible bones), Quadruped (dog/horse), Smart Rig (beta, no markers, any model). Output: GLB/FBX with skeleton + skinning weights.

### 5. Animation

| Capability | Description | Credits |
|---|---|---|
| Animation Library | 779+ preset clips (walk, combat, idle, etc.) | 3 per clip |
| Text to Motion | Generate animation from text prompt (2-10s) | 5-50 credits (5/sec) |
| Video to Motion | Extract motion from video (2-60s) | 5-300 credits (5/sec) |
| Batch animations | 2-10 clips in one file | charged per clip |

**Rig compatibility**: Biped animations for humanoid rigs, quadruped animations for animal rigs.

### 6. 3D Printing

| Capability | Description | Credits |
|---|---|---|
| Analyze Printability | Check watertight, non-manifold, holes, thin walls | free |
| Repair Printability | Auto-fix mesh issues | 10 |
| Multi-Color Print | 3MF with color data | varies |
| Base Addition | Add stable base | included |
| Split | Split model into parts | included |
| Resize to Print Size | Height/longest-side in cm/mm/m/in/ft | included |

**Printer types**: FDM (1.0mm min wall), SLA (0.8mm), full color (2.0mm). Output: STL (geometry only), 3MF (color).

### 7. Creative Lab Products

| Product | Prototype | Build | Output |
|---|---|---|---|
| Keychain | 6 | 30 | STL/3MF |
| Fridge Magnet | 6 | 30 | Color depth-relief |
| Figure (chibi/vinyl) | 6 | 30 | Full-color figurine |
| Brick Figure | 6 | 30 | Brick-style |
| Fidget Pixel | 6 | 30 | Pixel art fidget |
| Keycap | 12 | 50 | Keyboard cap |
| Lamp | 30 | 6 | Hollow shade + base |
| Collapsible Fidget | — | 6 | Single-stage |

**Workflow**: Prototype (low-res concept) → Build (print-ready). Photo or text input.

### 8. Plugins & Integrations

| Tool | Integration Type | Purpose |
|---|---|---|
| Unity | Native plugin (.unitypackage) | Bridge assets from Meshy web app to Unity |
| Unreal Engine | Native plugin (per engine version) | Bridge to Unreal Editor |
| Blender | Native plugin + MCP | Generate from agent inside Blender |
| Godot | Native plugin | Bridge to Godot |
| 3ds Max | Native plugin | Bridge to 3ds Max |
| Maya | Native plugin | Bridge to Maya |
| Roblox Studio | Native plugin | Bridge to Roblox |
| Bambu Studio | Native plugin | Direct send to slicer |
| OrcaSlicer | Native plugin | Direct send to slicer |
| Creality Print | Native plugin | Direct send to slicer |
| Cura | Native plugin | Direct send to slicer |

**Meshy DCC Core**: Local service that connects agents to all DCC apps through one MCP server, skills on demand (scene, import, materials).

---

## Formatos de Export

| Format | Use Case | Textures |
|---|---|---|
| GLB | Web, AR, universal exchange | ✅ Embedded |
| FBX | Unity, Unreal, DCC tools | ✅ Separate files |
| OBJ | Legacy workflows, DCC tools | ✅ MTL + textures |
| BLEND | Blender, open and edit directly | ✅ Embedded |
| STL | 3D printing | ❌ Geometry only |
| 3MF | 3D printing (color) | ✅ Embedded |
| USDZ | Apple AR Quick Look | ✅ Embedded |
| DXF | CAD tools, CNC, laser cutting | ❌ Geometry only |

---

## Stack Técnico

### API
- **Base URL**: `https://api.meshy.ai/openapi/v2/`
- **Authentication**: Bearer token (API key) or OAuth (MCP server)
- **Model**: REST asíncrono, tasks con status PENDING → IN_PROGRESS → SUCCEEDED/FAILED/CANCELED
- **Rate limits**: 20 req/s (100 Enterprise), concurrent tasks: Pro 10, Studio 60, Enterprise 100

### CLI
- **Package**: `meshy-cli` (npm install -g meshy-cli@1)
- **Commands**: `meshy make`, `meshy texture`, `meshy remesh`, `meshy rig`, `meshy animate`, `meshy print`
- **Requires**: Pro plan or higher for generation

### MCP Server
- **Remote**: `https://mcp.meshy.ai/mcp` (Streamable HTTP, OAuth)
- **Local**: `@meshy-ai/meshy-mcp-server` (deprecated 2027-03-15)
- **Tools**: image_to_3d, text_to_3d, retexture, remesh, rig, animate, print_analyze, print_repair

### AI Models
- **Meshy 7.5**: Latest, high detail, 2M+ faces
- **Meshy 7.1**: High detail, close to input, 900K faces
- **Meshy 6**: Stable structure, 678K faces
- **Meshy 6 Lite**: Fastest, 30K faces
- **Meshy T2/T2.5**: Smart Topology, low-poly game assets, 30K faces
- **Meshy T3 Preview**: Newest for game assets, quad/triangle topology
- **Meshy N1**: Stylized texturing, 2K only

---

## Relevancia para ByeBut

1. **Hero Slot / UGC Avatares**: Auto-rigging Mixamo-compatible + Animation Library directamente aplicable al game-dev sidecar
2. **Low-Poly Game Assets**: Smart Topology (T2/T2.5/T3) con control de polycount y quad topology para Unity/Godot
3. **3D Printing Workflow**: Analysis + repair automatizado para productos físicos
4. **PBR Texturing Pipeline**: Maps estándar (albedo, metallic, roughness, normal) compatibles con todos los engines
5. **DCC Integration**: Patrones de bridge directo (Unity/Unreal plugins) para integrar en `unity-plugin` de ByeBut

---

**Estado**: Research completado, destilado a battery RAG (domain=research:meshy_verticals)
