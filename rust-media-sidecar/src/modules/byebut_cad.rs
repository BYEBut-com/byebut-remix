//! byebut-sculpt Parametric CAD — Motor CAD paramétrico para piezas de precisión
//!
//! Genera piezas CAD paramétricas (engranajes, caños, soportes, gabinetes) con dimensiones exactas.
//! Export STEP (B-Rep exacto) para SolidWorks/AutoCAD/Fusion 360.

use serde::{Deserialize, Serialize};

/// Tipos de piezas CAD
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CADPartType {
    Gear,
    Pipe,
    Support,
    Cabinet,
    Shaft,
    Bearing,
    Spring,
    Screw,
}

/// Parámetros de engranaje
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GearParams {
    pub teeth: u32,
    pub module: f32,          // mm
    pub thickness: f32,       // mm
    pub bore_diameter: f32,   // mm
    pub helical_angle: f32,   // degrees
}

/// Parámetros de caño
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PipeParams {
    pub outer_diameter: f32,  // mm
    pub length: f32,          // mm
    pub wall_thickness: f32,  // mm
    pub bend_radius: f32,     // mm
    pub has_flanges: bool,
}

/// Parámetros de soporte
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SupportParams {
    pub width: f32,           // mm
    pub height: f32,          // mm
    pub depth: f32,           // mm
    pub hole_diameter: f32,   // mm
    pub hole_spacing: f32,    // mm
    pub material: String,     // "steel", "aluminum", "plastic"
}

/// Parámetros de gabinete
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CabinetParams {
    pub width: f32,           // mm
    pub height: f32,          // mm
    pub depth: f32,           // mm
    pub wall_thickness: f32,  // mm
    pub lid_type: String,     // "hinged", "removable", "fixed"
}

/// Parámetros de eje
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShaftParams {
    pub diameter: f32,        // mm
    pub length: f32,          // mm
    pub keyway_width: f32,    // mm
    pub keyway_depth: f32,    // mm
}

/// Parámetros de rodamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BearingParams {
    pub inner_diameter: f32,  // mm
    pub outer_diameter: f32,  // mm
    pub width: f32,           // mm
    pub bearing_type: String, // "ball", "roller", "thrust"
}

/// Parámetros de resorte
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpringParams {
    pub coil_diameter: f32,   // mm
    pub wire_diameter: f32,   // mm
    pub pitch: f32,           // mm
    pub turns: u32,
    pub spring_type: String,  // "compression", "extension", "torsion"
}

/// Parámetros de rosca
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThreadParams {
    pub external: bool,
    pub diameter: f32,        // mm
    pub pitch: f32,           // mm
    pub length: f32,          // mm
    pub thread_type: String,  // "metric", "imperial"
}

/// Restricción dimensional
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DimensionalConstraint {
    pub dimension: String,
    pub value: f32,
    pub operator: String,     // "=", ">", "<", ">=", "<="
}

/// Restricción geométrica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeometricConstraint {
    pub constraint_type: String, // "centered", "symmetric", "parallel", "perpendicular"
    pub elements: Vec<String>,
}

/// CAD part definition
#[derive(Debug, Serialize, Deserialize)]
pub struct CADPart {
    pub part_name: String,
    pub part_type: String,
    pub parameters: serde_json::Value,
    pub dimensional_constraints: Vec<DimensionalConstraint>,
    pub geometric_constraints: Vec<GeometricConstraint>,
    pub material: String,
    pub tolerance_class: String, // H7, h6, etc.
}

/// CAD generation request
#[derive(Debug, Deserialize)]
pub struct CADGenerationRequest {
    pub part_type: String,
    pub parameters: serde_json::Value,
    #[serde(default)]
    pub output_format: String, // "step", "glb", "obj"
    #[serde(default)]
    pub apply_tolerances: bool,
    #[serde(default)]
    pub generate_drawing: bool,
}

/// CAD generation response
#[derive(Debug, Serialize)]
pub struct CADGenerationResponse {
    pub part_name: String,
    pub part_type: String,
    pub byebut_script: String,
    pub vertex_count: usize,
    pub face_count: usize,
    pub output_format: String,
    pub file_path: Option<String>,
    pub tolerance_applied: bool,
}

/// CAD Motor
pub struct CADEngine;

impl CADEngine {
    /// Genera parte CAD desde parámetros
    pub fn generate_part(req: &CADGenerationRequest) -> Result<CADGenerationResponse, String> {
        let byebut_script = match req.part_type.as_str() {
            "gear" => Self::generate_gear_script(req)?,
            "pipe" => Self::generate_pipe_script(req)?,
            "support" => Self::generate_support_script(req)?,
            "cabinet" => Self::generate_cabinet_script(req)?,
            "shaft" => Self::generate_shaft_script(req)?,
            "bearing" => Self::generate_bearing_script(req)?,
            "spring" => Self::generate_spring_script(req)?,
            "screw" => Self::generate_screw_script(req)?,
            _ => return Err(format!("Unknown part type: {}", req.part_type)),
        };

        // Estimar complejidad
        let (vert_est, face_est) = Self::estimate_mesh_complexity(&req.part_type, &req.parameters);

        Ok(CADGenerationResponse {
            part_name: format!("{}_part", req.part_type),
            part_type: req.part_type.clone(),
            byebut_script,
            vertex_count: vert_est,
            face_count: face_est,
            output_format: req.output_format.clone(),
            file_path: None,
            tolerance_applied: req.apply_tolerances,
        })
    }

    fn generate_gear_script(req: &CADGenerationRequest) -> Result<String, String> {
        let teeth = req.parameters.get("teeth").and_then(|v| v.as_u64()).unwrap_or(20) as u32;
        let module = req.parameters.get("module").and_then(|v| v.as_f64()).unwrap_or(2.0) as f32;
        let thickness = req.parameters.get("thickness").and_then(|v| v.as_f64()).unwrap_or(10.0) as f32;
        let bore = req.parameters.get("bore_diameter").and_then(|v| v.as_f64()).unwrap_or(10.0) as f32;
        let helical = req.parameters.get("helical_angle").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;

        // Pitch diameter = module * teeth
        let pitch_dia = module * teeth as f32;

        let script = format!(
            "// Gear: {} teeth, module {}\n\
             pitch_diameter = {};\n\
             addendum = {};\n\
             dedendum = {};\n\
             outer_diameter = pitch_diameter + 2*addendum;\n\
             root_diameter = pitch_diameter - 2*dedendum;\n\
             bore_hole = {};\n\
             thickness = {};\n\
             helical_angle = {};\n\n\
             gear = cylinder(outer_diameter/2, thickness)\n\
             | gear_teeth(teeth={}, module={}, helical_angle={})\n\
             | boolean_subtract(cylinder(bore_hole/2, thickness))\n\
             | mat(\"steel\")",
            teeth, module, pitch_dia, module * 1.0, module * 1.25,
            bore, thickness, helical,
            teeth, module, helical
        );

        Ok(script)
    }

    fn generate_pipe_script(req: &CADGenerationRequest) -> Result<String, String> {
        let outer_dia = req.parameters.get("outer_diameter").and_then(|v| v.as_f64()).unwrap_or(50.0) as f32;
        let length = req.parameters.get("length").and_then(|v| v.as_f64()).unwrap_or(100.0) as f32;
        let wall_thick = req.parameters.get("wall_thickness").and_then(|v| v.as_f64()).unwrap_or(2.0) as f32;
        let bend_radius = req.parameters.get("bend_radius").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
        let has_flanges = req.parameters.get("has_flanges").and_then(|v| v.as_bool()).unwrap_or(false);

        let inner_dia = outer_dia - 2.0 * wall_thick;

        let mut script = format!(
            "// Pipe: OD={} mm, ID={} mm, L={} mm\n\
             outer = cylinder({}, {});\n\
             inner = cylinder({}, {});\n\
             pipe = boolean_subtract(outer, inner)\n\
             | mat(\"steel\")",
            outer_dia, inner_dia, length,
            outer_dia / 2.0, length,
            inner_dia / 2.0, length
        );

        if has_flanges {
            let flange_dia = outer_dia * 1.4;
            let flange_thick = wall_thick * 1.5;
            script.push_str(&format!(
                ";\n\
                 flange_1 = cylinder({}, {}) | translate(0, 0, {});\n\
                 flange_2 = cylinder({}, {}) | translate(0, 0, -{});\n\
                 pipe = union([pipe, flange_1, flange_2])",
                flange_dia / 2.0, flange_thick, length / 2.0,
                flange_dia / 2.0, flange_thick, length / 2.0
            ));
        }

        if bend_radius > 0.0 {
            script.push_str(&format!(
                ";\n\
                 pipe = bend(pipe, radius={}, angle=90)",
                bend_radius
            ));
        }

        Ok(script)
    }

    fn generate_support_script(req: &CADGenerationRequest) -> Result<String, String> {
        let width = req.parameters.get("width").and_then(|v| v.as_f64()).unwrap_or(100.0) as f32;
        let height = req.parameters.get("height").and_then(|v| v.as_f64()).unwrap_or(80.0) as f32;
        let depth = req.parameters.get("depth").and_then(|v| v.as_f64()).unwrap_or(50.0) as f32;
        let hole_dia = req.parameters.get("hole_diameter").and_then(|v| v.as_f64()).unwrap_or(10.0) as f32;
        let hole_spacing = req.parameters.get("hole_spacing").and_then(|v| v.as_f64()).unwrap_or(30.0) as f32;

        let script = format!(
            "// Support Bracket\n\
             body = box({}, {}, {}) | mat(\"aluminum\");\n\
             \n\
             // Mounting holes (centered, symmetric)\n\
             holes = [\n\
                 cylinder({}, {}) | translate({}, 0, {}),\n\
                 cylinder({}, {}) | translate({}, 0, {}),\n\
                 cylinder({}, {}) | translate({}, 0, {}),\n\
                 cylinder({}, {}) | translate({}, 0, {}),\n\
             ];\n\
             \n\
             support = boolean_subtract(body, holes)\n\
             | fillet(edges=[all], radius=2)",
            width, height, depth,
            hole_dia / 2.0, depth, -hole_spacing / 2.0, hole_spacing / 2.0,
            hole_dia / 2.0, depth, hole_spacing / 2.0, hole_spacing / 2.0,
            hole_dia / 2.0, depth, -hole_spacing / 2.0, -hole_spacing / 2.0,
            hole_dia / 2.0, depth, hole_spacing / 2.0, -hole_spacing / 2.0
        );

        Ok(script)
    }

    fn generate_cabinet_script(req: &CADGenerationRequest) -> Result<String, String> {
        let width = req.parameters.get("width").and_then(|v| v.as_f64()).unwrap_or(600.0) as f32;
        let height = req.parameters.get("height").and_then(|v| v.as_f64()).unwrap_or(800.0) as f32;
        let depth = req.parameters.get("depth").and_then(|v| v.as_f64()).unwrap_or(400.0) as f32;
        let wall_thick = req.parameters.get("wall_thickness").and_then(|v| v.as_f64()).unwrap_or(2.0) as f32;
        let lid_type = req.parameters.get("lid_type").and_then(|v| v.as_str()).unwrap_or("hinged");

        let inner_w = width - 2.0 * wall_thick;
        let inner_h = height - 2.0 * wall_thick;
        let inner_d = depth - 2.0 * wall_thick;

        let mut script = format!(
            "// Cabinet: W={}, H={}, D={}\n\
             outer = box({}, {}, {}) | mat(\"steel\");\n\
             inner = box({}, {}, {}) | translate(0, 0, {});\n\
             cabinet = boolean_subtract(outer, inner)",
            width, height, depth,
            width, height, depth,
            inner_w, inner_h, inner_d, wall_thick / 2.0
        );

        match lid_type {
            "hinged" => {
                let lid_w = width - 2.0 * wall_thick;
                let lid_d = depth - 2.0 * wall_thick;
                script.push_str(&format!(
                    ";\n\
                     lid = box({}, {}, {}) | translate(0, 0, {}) | mat(\"steel\");\n\
                     cabinet = union([cabinet, lid])",
                    lid_w, lid_d, wall_thick, height - wall_thick
                ));
            }
            "removable" => {
                script.push_str(";\n// Removable lid (not modeled)");
            }
            _ => {}
        }

        Ok(script)
    }

    fn generate_shaft_script(req: &CADGenerationRequest) -> Result<String, String> {
        let diameter = req.parameters.get("diameter").and_then(|v| v.as_f64()).unwrap_or(30.0) as f32;
        let length = req.parameters.get("length").and_then(|v| v.as_f64()).unwrap_or(100.0) as f32;
        let keyway_w = req.parameters.get("keyway_width").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
        let keyway_d = req.parameters.get("keyway_depth").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;

        let mut script = format!(
            "// Shaft: diameter={}, length={}\n\
             shaft = cylinder({}, {}) | mat(\"steel\")",
            diameter, length, diameter / 2.0, length
        );

        if keyway_w > 0.0 && keyway_d > 0.0 {
            let keyway_x = diameter / 2.0 - keyway_d;
            script.push_str(&format!(
                ";\n\
                 keyway = box({}, {}, {}) | translate({}, 0, 0);\n\
                 shaft = boolean_subtract(shaft, keyway)",
                keyway_w, length, keyway_d, keyway_x
            ));
        }

        Ok(script)
    }

    fn generate_bearing_script(req: &CADGenerationRequest) -> Result<String, String> {
        let inner_dia = req.parameters.get("inner_diameter").and_then(|v| v.as_f64()).unwrap_or(20.0) as f32;
        let outer_dia = req.parameters.get("outer_diameter").and_then(|v| v.as_f64()).unwrap_or(47.0) as f32;
        let width = req.parameters.get("width").and_then(|v| v.as_f64()).unwrap_or(14.0) as f32;
        let bearing_type = req.parameters.get("bearing_type").and_then(|v| v.as_str()).unwrap_or("ball");

        let script = match bearing_type {
            "ball" => {
                let ball_dia = (outer_dia - inner_dia) / 4.0;
                format!(
                    "// Ball Bearing: {} ID, {} OD\n\
                     inner_race = cylinder({}, {}) | mat(\"steel\");\n\
                     outer_race = cylinder({}, {}) | mat(\"steel\");\n\
                     balls = [sphere({}) | translate({}*cos(i*TAU/8), {}*sin(i*TAU/8), 0) for i in range(8)];\n\
                     bearing = union([inner_race, outer_race, *balls])",
                    inner_dia, outer_dia,
                    inner_dia / 2.0, width,
                    outer_dia / 2.0, width,
                    ball_dia / 2.0,
                    (outer_dia + inner_dia) / 4.0,
                    (outer_dia + inner_dia) / 4.0
                )
            }
            "roller" => {
                format!(
                    "// Roller Bearing: {} ID, {} OD\n\
                     inner_race = cylinder({}, {}) | mat(\"steel\");\n\
                     outer_race = cylinder({}, {}) | mat(\"steel\");\n\
                     rollers = [cylinder({}, {}) | translate({}*cos(i*TAU/4), {}*sin(i*TAU/4), 0) | rotate(90) for i in range(4)];\n\
                     bearing = union([inner_race, outer_race, *rollers])",
                    inner_dia, outer_dia,
                    inner_dia / 2.0, width,
                    outer_dia / 2.0, width,
                    (outer_dia - inner_dia) / 8.0, width * 0.7,
                    (outer_dia + inner_dia) / 4.0,
                    (outer_dia + inner_dia) / 4.0
                )
            }
            _ => format!("cylinder({}, {})", outer_dia / 2.0, width),
        };

        Ok(script)
    }

    fn generate_spring_script(req: &CADGenerationRequest) -> Result<String, String> {
        let coil_dia = req.parameters.get("coil_diameter").and_then(|v| v.as_f64()).unwrap_or(30.0) as f32;
        let wire_dia = req.parameters.get("wire_diameter").and_then(|v| v.as_f64()).unwrap_or(3.0) as f32;
        let pitch = req.parameters.get("pitch").and_then(|v| v.as_f64()).unwrap_or(10.0) as f32;
        let turns = req.parameters.get("turns").and_then(|v| v.as_u64()).unwrap_or(10) as u32;
        let spring_type = req.parameters.get("spring_type").and_then(|v| v.as_str()).unwrap_or("compression");

        let total_length = pitch * turns as f32;

        let script = match spring_type {
            "compression" => format!(
                "// Compression Spring: {} mm coil, {} mm wire, {} turns\n\
                 spring = helix(coil_diameter={}, wire_diameter={}, pitch={}, turns={}) | mat(\"steel\")",
                coil_dia, wire_dia, turns,
                coil_dia, wire_dia, pitch, turns
            ),
            "extension" => format!(
                "// Extension Spring: {} mm coil, {} mm wire, {} turns\n\
                 spring = helix(coil_diameter={}, wire_diameter={}, pitch={}, turns={}) | mat(\"steel\");\n\
                 // hooks at ends (simplified)",
                coil_dia, wire_dia, turns,
                coil_dia, wire_dia, pitch, turns
            ),
            "torsion" => format!(
                "// Torsion Spring: {} mm coil, {} mm wire, {} turns\n\
                 spring = helix(coil_diameter={}, wire_diameter={}, pitch={}, turns={}) | mat(\"steel\")",
                coil_dia, wire_dia, turns,
                coil_dia, wire_dia, pitch, turns
            ),
            _ => format!("cylinder({}, {})", coil_dia / 2.0, total_length),
        };

        Ok(script)
    }

    fn generate_screw_script(req: &CADGenerationRequest) -> Result<String, String> {
        let diameter = req.parameters.get("diameter").and_then(|v| v.as_f64()).unwrap_or(10.0) as f32;
        let length = req.parameters.get("length").and_then(|v| v.as_f64()).unwrap_or(50.0) as f32;
        let pitch = req.parameters.get("pitch").and_then(|v| v.as_f64()).unwrap_or(1.5) as f32;
        let thread_type = req.parameters.get("thread_type").and_then(|v| v.as_str()).unwrap_or("metric");

        let script = format!(
            "// Screw: {} mm dia, {} mm long, {} pitch ({})\n\
             shaft = cylinder({}, {}) | mat(\"steel\");\n\
             thread = threaded_cylinder({}, {}, pitch={}, type=\"{}\") | mat(\"steel\");\n\
             head = cylinder({}, {}) | translate(0, 0, {}) | mat(\"steel\");\n\
             screw = union([thread, head])",
            diameter, length, pitch, thread_type,
            diameter / 2.0, length,
            diameter / 2.0, length, pitch, thread_type,
            diameter * 1.2, diameter * 0.4, length + diameter * 0.2
        );

        Ok(script)
    }

    fn estimate_mesh_complexity(part_type: &str, params: &serde_json::Value) -> (usize, usize) {
        match part_type {
            "gear" => {
                let teeth = params.get("teeth").and_then(|v| v.as_u64()).unwrap_or(20);
                ((teeth as usize * 20), (teeth as usize * 40))
            }
            "pipe" => (500, 1000),
            "support" => (1000, 2000),
            "cabinet" => (2000, 4000),
            "shaft" => (300, 600),
            "bearing" => (1500, 3000),
            "spring" => (1000, 2000),
            "screw" => (500, 1000),
            _ => (200, 400),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_gear_generation() {
        let mut params = serde_json::json!({});
        params["teeth"] = 20.into();
        params["module"] = 2.0.into();
        params["thickness"] = 10.0.into();

        let req = CADGenerationRequest {
            part_type: "gear".to_string(),
            parameters: params,
            output_format: "step".to_string(),
            apply_tolerances: true,
            generate_drawing: false,
        };

        let resp = CADEngine::generate_part(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert!(r.byebut_script.contains("gear"));
    }

    #[test]
    fn test_pipe_generation() {
        let mut params = serde_json::json!({});
        params["outer_diameter"] = 50.0.into();
        params["length"] = 100.0.into();
        params["wall_thickness"] = 2.0.into();

        let req = CADGenerationRequest {
            part_type: "pipe".to_string(),
            parameters: params,
            output_format: "glb".to_string(),
            apply_tolerances: false,
            generate_drawing: false,
        };

        let resp = CADEngine::generate_part(&req);
        assert!(resp.is_ok());
    }
}
