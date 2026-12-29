//! byebut-sculpt Scene Compositor — Compositor de escenas 3D complejas multi-parte
//!
//! Genera escenas 3D (habitaciones, edificios, ambientes) desde descripciones estructuradas.
//! Primitivas de escena, colocación de objetos, grafo de escena, transformaciones.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Primitivas de escena
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ScenePrimitive {
    Room {
        width: f32,
        depth: f32,
        height: f32,
        wall_material: String,
        floor_material: String,
        ceil_material: Option<String>,
    },
    Building {
        floors: u32,
        width: f32,
        depth: f32,
        height: f32,
        style: String, // "modern", "classic", "industrial"
    },
    FurnitureSet {
        set_type: String, // "sala", "dormitorio", "cocina", "oficina", "exterior"
    },
    Garden {
        size: f32,
        style: String, // "zen", "english", "modern"
    },
    CityBlock {
        num_blocks: u32,
        width: f32,
        depth: f32,
        height: f32,
    },
}

/// Patrón de colocación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PlacementPattern {
    Grid {
        quantity_x: u32,
        quantity_y: u32,
        spacing_x: f32,
        spacing_y: f32,
    },
    Circle {
        radius: f32,
        quantity: u32,
        angle_offset: f32,
    },
    Random {
        seed: u64,
        quantity: u32,
        bounds: (f32, f32, f32), // (x, y, z) extent
    },
    AlongPath {
        path_points: Vec<(f32, f32, f32)>,
        spacing: f32,
    },
}

/// Nodo de escena
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SceneNode {
    pub id: String,
    pub name: String,
    pub position: (f32, f32, f32),
    pub rotation: (f32, f32, f32), // euler angles in degrees
    pub scale: (f32, f32, f32),
    pub primitive: Option<ScenePrimitive>,
    pub mesh_path: Option<String>, // path to .obj/.glb
    pub children: Vec<String>,     // IDs de nodos hijo
    pub instancing_count: Option<u32>, // reutilizar objeto N veces
}

/// Grafo de escena
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SceneGraph {
    pub root_id: String,
    pub nodes: HashMap<String, SceneNode>,
    pub total_instances: u32,
}

impl SceneGraph {
    pub fn new() -> Self {
        SceneGraph {
            root_id: "root".to_string(),
            nodes: HashMap::new(),
            total_instances: 0,
        }
    }

    pub fn add_node(&mut self, node: SceneNode) {
        self.total_instances += node.instancing_count.unwrap_or(1);
        self.nodes.insert(node.id.clone(), node);
    }
}

/// Scene composition request
#[derive(Debug, Deserialize)]
pub struct SceneCompositionRequest {
    pub description: String,
    pub primitives: Vec<ScenePrimitive>,
    #[serde(default)]
    pub placement: Option<PlacementPattern>,
    #[serde(default)]
    pub use_instancing: bool,
}

/// Scene composition response
#[derive(Debug, Serialize)]
pub struct SceneCompositionResponse {
    pub scene_graph: SceneGraph,
    pub byebut_script: String,
    pub total_parts: u32,
    pub total_instances: u32,
    pub bounds: ((f32, f32, f32), (f32, f32, f32)), // min, max
}

/// Scene compositor
pub struct SceneCompositor;

impl SceneCompositor {
    /// Compone una escena multi-parte
    pub fn compose(req: &SceneCompositionRequest) -> Result<SceneCompositionResponse, String> {
        let mut graph = SceneGraph::new();

        // Crear root node
        let root = SceneNode {
            id: "root".to_string(),
            name: "Scene Root".to_string(),
            position: (0.0, 0.0, 0.0),
            rotation: (0.0, 0.0, 0.0),
            scale: (1.0, 1.0, 1.0),
            primitive: None,
            mesh_path: None,
            children: vec![],
            instancing_count: None,
        };
        graph.add_node(root);

        // Parsear descripción simple
        let parsed = Self::parse_scene_description(&req.description);

        // Agregar primitivas a grafo
        let mut node_ids = vec![];
        for (i, prim) in req.primitives.iter().enumerate() {
            let id = format!("prim_{}", i);
            let node = Self::primitive_to_node(&id, prim, i as f32);
            graph.add_node(node);
            node_ids.push(id);
        }

        // Aplicar patrón de colocación
        if let Some(placement) = &req.placement {
            Self::apply_placement_pattern(&mut graph, &node_ids, placement)?;
        }

        // Generar script
        let script = Self::graph_to_script(&graph);

        // Calcular bounds
        let bounds = Self::calculate_bounds(&graph);

        Ok(SceneCompositionResponse {
            scene_graph: graph.clone(),
            byebut_script: script,
            total_parts: req.primitives.len() as u32,
            total_instances: graph.total_instances,
            bounds,
        })
    }

    fn parse_scene_description(desc: &str) -> HashMap<String, usize> {
        let mut counts = HashMap::new();
        let lower = desc.to_lowercase();

        // Buscar patrones "N mesa", "4 sillas", etc.
        if lower.contains("habitación") || lower.contains("room") {
            counts.insert("room".to_string(), 1);
        }
        if lower.contains("mesa") || lower.contains("table") {
            if let Some(pos) = lower.find("mesa") {
                if let Some(num) = extract_number_before(&lower, pos) {
                    counts.insert("table".to_string(), num as usize);
                }
            }
            counts.entry("table".to_string()).or_insert(1);
        }
        if lower.contains("silla") || lower.contains("chair") {
            if let Some(pos) = lower.find("silla") {
                if let Some(num) = extract_number_before(&lower, pos) {
                    counts.insert("chair".to_string(), num as usize);
                }
            }
            counts.entry("chair".to_string()).or_insert(1);
        }
        if lower.contains("lámpara") || lower.contains("lamp") {
            counts.entry("lamp".to_string()).or_insert(1);
        }
        if lower.contains("estantería") || lower.contains("shelf") {
            counts.entry("shelf".to_string()).or_insert(1);
        }

        counts
    }

    fn primitive_to_node(id: &str, prim: &ScenePrimitive, index: f32) -> SceneNode {
        let (name, pos) = match prim {
            ScenePrimitive::Room { .. } => ("Room".to_string(), (0.0, 0.0, 0.0)),
            ScenePrimitive::Building { .. } => ("Building".to_string(), (0.0, 0.0, 0.0)),
            ScenePrimitive::FurnitureSet { set_type } => {
                (format!("Furniture Set: {}", set_type), (index * 2.0, 0.0, 0.0))
            }
            ScenePrimitive::Garden { .. } => ("Garden".to_string(), (0.0, 0.0, -5.0)),
            ScenePrimitive::CityBlock { .. } => ("City Block".to_string(), (0.0, 0.0, 0.0)),
        };

        SceneNode {
            id: id.to_string(),
            name,
            position: pos,
            rotation: (0.0, 0.0, 0.0),
            scale: (1.0, 1.0, 1.0),
            primitive: Some(prim.clone()),
            mesh_path: None,
            children: vec![],
            instancing_count: None,
        }
    }

    fn apply_placement_pattern(
        graph: &mut SceneGraph,
        node_ids: &[String],
        pattern: &PlacementPattern,
    ) -> Result<(), String> {
        match pattern {
            PlacementPattern::Grid {
                quantity_x,
                quantity_y,
                spacing_x,
                spacing_y,
            } => {
                let mut idx = 0;
                for x in 0..*quantity_x {
                    for y in 0..*quantity_y {
                        if idx >= node_ids.len() {
                            break;
                        }
                        let pos = (
                            x as f32 * spacing_x,
                            0.0,
                            y as f32 * spacing_y,
                        );
                        if let Some(node) = graph.nodes.get_mut(&node_ids[idx]) {
                            node.position = pos;
                        }
                        idx += 1;
                    }
                }
            }
            PlacementPattern::Circle {
                radius,
                quantity,
                angle_offset,
            } => {
                for i in 0..*quantity {
                    if i >= node_ids.len() as u32 {
                        break;
                    }
                    let angle = (i as f32 / *quantity as f32) * std::f32::consts::TAU + angle_offset;
                    let pos = (
                        angle.cos() * radius,
                        0.0,
                        angle.sin() * radius,
                    );
                    if let Some(node) = graph.nodes.get_mut(&node_ids[i as usize]) {
                        node.position = pos;
                    }
                }
            }
            PlacementPattern::Random {
                seed,
                quantity,
                bounds,
            } => {
                // Simple pseudo-random usando seed
                let mut rng = *seed;
                for i in 0..*quantity {
                    if i >= node_ids.len() as u32 {
                        break;
                    }
                    rng = rng.wrapping_mul(1664525).wrapping_add(1013904223);
                    let x = ((rng as f32 / u64::MAX as f32) * bounds.0) - bounds.0 / 2.0;
                    rng = rng.wrapping_mul(1664525).wrapping_add(1013904223);
                    let z = ((rng as f32 / u64::MAX as f32) * bounds.2) - bounds.2 / 2.0;

                    if let Some(node) = graph.nodes.get_mut(&node_ids[i as usize]) {
                        node.position = (x, 0.0, z);
                    }
                }
            }
            PlacementPattern::AlongPath {
                path_points,
                spacing,
            } => {
                let mut node_idx = 0;
                let mut dist_along_path = 0.0;

                for window in path_points.windows(2) {
                    if node_idx >= node_ids.len() {
                        break;
                    }
                    let p0 = window[0];
                    let p1 = window[1];

                    let segment_len = (
                        (p1.0 - p0.0).powi(2) +
                        (p1.1 - p0.1).powi(2) +
                        (p1.2 - p0.2).powi(2)
                    ).sqrt();

                    let mut along_segment = 0.0;
                    while along_segment < segment_len && node_idx < node_ids.len() {
                        let t = along_segment / segment_len;
                        let pos = (
                            p0.0 + (p1.0 - p0.0) * t,
                            p0.1 + (p1.1 - p0.1) * t,
                            p0.2 + (p1.2 - p0.2) * t,
                        );
                        if let Some(node) = graph.nodes.get_mut(&node_ids[node_idx]) {
                            node.position = pos;
                        }
                        node_idx += 1;
                        along_segment += spacing;
                    }
                }
            }
        }
        Ok(())
    }

    fn graph_to_script(graph: &SceneGraph) -> String {
        let mut script = String::from("// byebut-sculpt Scene Compositor\n");
        script.push_str("scene = {};\n\n");

        for (id, node) in &graph.nodes {
            if id == &graph.root_id {
                continue; // skip root
            }

            let transform = format!(
                "translate({}, {}, {}) | rotate({}, {}, {}) | scale({}, {}, {})",
                node.position.0, node.position.1, node.position.2,
                node.rotation.0, node.rotation.1, node.rotation.2,
                node.scale.0, node.scale.1, node.scale.2
            );

            if let Some(prim) = &node.primitive {
                let prim_script = Self::primitive_to_script(prim);
                script.push_str(&format!(
                    "{}_{} = {} | {};\n",
                    node.name.to_lowercase().replace(" ", "_"),
                    node.id,
                    prim_script,
                    transform
                ));

                if let Some(count) = node.instancing_count {
                    script.push_str(&format!(
                        "scene[\"{}_{}\"] = instance({}, {});\n",
                        node.name.to_lowercase().replace(" ", "_"),
                        node.id,
                        node.name,
                        count
                    ));
                } else {
                    script.push_str(&format!(
                        "scene[\"{}_{}\"] = {}_{};\\n",
                        node.name.to_lowercase().replace(" ", "_"),
                        node.id,
                        node.name.to_lowercase().replace(" ", "_"),
                        node.id
                    ));
                }
            }
        }

        script.push_str("\nscene");
        script
    }

    fn primitive_to_script(prim: &ScenePrimitive) -> String {
        match prim {
            ScenePrimitive::Room {
                width,
                depth,
                height,
                wall_material,
                floor_material,
                ceil_material,
            } => {
                let ceil_mat = ceil_material.as_deref().unwrap_or("drywall");
                format!(
                    "union([\
                        box({}, {}, {}) | mat(\"{}\"),\
                        box({}, {}, 0.1) | translate(0, 0, -{}) | mat(\"{}\"),\
                        box({}, {}, 0.1) | translate(0, 0, {}) | mat(\"{}\")\
                    ])",
                    width, depth, height, wall_material,
                    width, depth, height / 2.0, floor_material,
                    width, depth, height / 2.0, ceil_mat
                )
            }
            ScenePrimitive::Building {
                floors,
                width,
                depth,
                height,
                style,
            } => {
                let floor_height = height / *floors as f32;
                format!(
                    "union([box({}, {}, {}) | translate(0, 0, {}*i) for i in range({})] | mat(\"concrete\")",
                    width, depth, floor_height, floor_height, floors
                )
            }
            ScenePrimitive::FurnitureSet { set_type } => {
                match set_type.as_str() {
                    "sala" => "union([box(2, 0.8, 0.8), box(1.2, 0.8, 0.8), sphere(0.3)])".to_string(),
                    "dormitorio" => "union([box(1.5, 2, 0.5), box(1.2, 0.8, 0.8)])".to_string(),
                    "cocina" => "union([box(1.5, 0.6, 0.9), box(0.6, 0.6, 1.5)])".to_string(),
                    "oficina" => "union([box(1.5, 0.8, 0.8), box(0.4, 0.4, 1.2)])".to_string(),
                    "exterior" => "union([box(1.2, 1.2, 0.5), cylinder(0.3, 1.0)])".to_string(),
                    _ => "box(1, 1, 1)".to_string(),
                }
            }
            ScenePrimitive::Garden { size, style } => {
                match style.as_str() {
                    "zen" => format!("union([box({}, {}, 0.1), cylinder(0.3, 0.5)])", size, size),
                    "english" => format!("union([cylinder(0.5, 1.0) for i in range(5)])", ),
                    "modern" => format!("box({}, {}, 0.1)", size, size),
                    _ => format!("box({}, {}, 0.1)", size, size),
                }
            }
            ScenePrimitive::CityBlock {
                num_blocks,
                width,
                depth,
                height,
            } => {
                format!(
                    "union([box({}, {}, {}) | translate({}*i, 0, 0) for i in range({})]",
                    width, depth, height, width * 1.1, num_blocks
                )
            }
        }
    }

    fn calculate_bounds(graph: &SceneGraph) -> ((f32, f32, f32), (f32, f32, f32)) {
        let mut min = (f32::INFINITY, f32::INFINITY, f32::INFINITY);
        let mut max = (f32::NEG_INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY);

        for node in graph.nodes.values() {
            min.0 = min.0.min(node.position.0 - node.scale.0);
            min.1 = min.1.min(node.position.1 - node.scale.1);
            min.2 = min.2.min(node.position.2 - node.scale.2);

            max.0 = max.0.max(node.position.0 + node.scale.0);
            max.1 = max.1.max(node.position.1 + node.scale.1);
            max.2 = max.2.max(node.position.2 + node.scale.2);
        }

        (min, max)
    }
}

fn extract_number_before(text: &str, keyword_pos: usize) -> Option<f32> {
    let part = &text[..keyword_pos];
    let mut num_str = String::new();
    for ch in part.chars().rev() {
        if ch.is_numeric() || ch == '.' {
            num_str.insert(0, ch);
        } else if !num_str.is_empty() {
            break;
        }
    }
    num_str.parse::<f32>().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scene_graph_creation() {
        let graph = SceneGraph::new();
        assert_eq!(graph.root_id, "root");
        assert_eq!(graph.nodes.len(), 0);
    }

    #[test]
    fn test_scene_composition() {
        let req = SceneCompositionRequest {
            description: "sala con mesa, 4 sillas, lámpara".to_string(),
            primitives: vec![
                ScenePrimitive::Room {
                    width: 4.0,
                    depth: 5.0,
                    height: 3.0,
                    wall_material: "drywall".to_string(),
                    floor_material: "wood".to_string(),
                    ceil_material: None,
                },
                ScenePrimitive::FurnitureSet {
                    set_type: "sala".to_string(),
                },
            ],
            placement: Some(PlacementPattern::Grid {
                quantity_x: 2,
                quantity_y: 1,
                spacing_x: 1.0,
                spacing_y: 1.0,
            }),
            use_instancing: false,
        };
        let resp = SceneCompositor::compose(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert!(r.byebut_script.contains("scene"));
    }
}
