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

fn param_f64(params: &serde_json::Value, key: &str, default: f32) -> f32 {
    params
        .get(key)
        .and_then(|v| v.as_f64())
        .unwrap_or(default as f64) as f32
}

fn param_u32(params: &serde_json::Value, key: &str, default: u32) -> u32 {
    params
        .get(key)
        .and_then(|v| v.as_u64())
        .unwrap_or(default as u64) as u32
}

fn param_bool(params: &serde_json::Value, key: &str, default: bool) -> bool {
    params.get(key).and_then(|v| v.as_bool()).unwrap_or(default)
}

fn param_str<'a>(params: &'a serde_json::Value, key: &str, default: &'a str) -> &'a str {
    params.get(key).and_then(|v| v.as_str()).unwrap_or(default)
}

impl std::str::FromStr for CADPartType {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Ok(match s {
            "gear" => Self::Gear,
            "pipe" => Self::Pipe,
            "support" => Self::Support,
            "cabinet" => Self::Cabinet,
            "shaft" => Self::Shaft,
            "bearing" => Self::Bearing,
            "spring" => Self::Spring,
            "screw" => Self::Screw,
            _ => return Err(format!("Unknown part type: {s}")),
        })
    }
}

impl GearParams {
    fn from_json(v: &serde_json::Value) -> Self {
        Self {
            teeth: param_u32(v, "teeth", 20),
            module: param_f64(v, "module", 2.0),
            thickness: param_f64(v, "thickness", 10.0),
            bore_diameter: param_f64(v, "bore_diameter", 10.0),
            helical_angle: param_f64(v, "helical_angle", 0.0),
        }
    }
}

impl PipeParams {
    fn from_json(v: &serde_json::Value) -> Self {
        Self {
            outer_diameter: param_f64(v, "outer_diameter", 50.0),
            length: param_f64(v, "length", 100.0),
            wall_thickness: param_f64(v, "wall_thickness", 2.0),
            bend_radius: param_f64(v, "bend_radius", 0.0),
            has_flanges: param_bool(v, "has_flanges", false),
        }
    }
}

impl SupportParams {
    fn from_json(v: &serde_json::Value) -> Self {
        Self {
            width: param_f64(v, "width", 100.0),
            height: param_f64(v, "height", 80.0),
            depth: param_f64(v, "depth", 50.0),
            hole_diameter: param_f64(v, "hole_diameter", 10.0),
            hole_spacing: param_f64(v, "hole_spacing", 30.0),
            material: param_str(v, "material", "aluminum").to_string(),
        }
    }
}

impl CabinetParams {
    fn from_json(v: &serde_json::Value) -> Self {
        Self {
            width: param_f64(v, "width", 600.0),
            height: param_f64(v, "height", 800.0),
            depth: param_f64(v, "depth", 400.0),
            wall_thickness: param_f64(v, "wall_thickness", 2.0),
            lid_type: param_str(v, "lid_type", "hinged").to_string(),
        }
    }
}

impl ShaftParams {
    fn from_json(v: &serde_json::Value) -> Self {
        Self {
            diameter: param_f64(v, "diameter", 30.0),
            length: param_f64(v, "length", 100.0),
            keyway_width: param_f64(v, "keyway_width", 0.0),
            keyway_depth: param_f64(v, "keyway_depth", 0.0),
        }
    }
}

impl BearingParams {
    fn from_json(v: &serde_json::Value) -> Self {
        Self {
            inner_diameter: param_f64(v, "inner_diameter", 20.0),
            outer_diameter: param_f64(v, "outer_diameter", 47.0),
            width: param_f64(v, "width", 14.0),
            bearing_type: param_str(v, "bearing_type", "ball").to_string(),
        }
    }
}

impl SpringParams {
    fn from_json(v: &serde_json::Value) -> Self {
        Self {
            coil_diameter: param_f64(v, "coil_diameter", 30.0),
            wire_diameter: param_f64(v, "wire_diameter", 3.0),
            pitch: param_f64(v, "pitch", 10.0),
            turns: param_u32(v, "turns", 10),
            spring_type: param_str(v, "spring_type", "compression").to_string(),
        }
    }
}

impl ThreadParams {
    fn from_json(v: &serde_json::Value) -> Self {
        Self {
            external: param_bool(v, "external", false),
            diameter: param_f64(v, "diameter", 10.0),
            pitch: param_f64(v, "pitch", 1.5),
            length: param_f64(v, "length", 50.0),
            thread_type: param_str(v, "thread_type", "metric").to_string(),
        }
    }
}

impl From<CADPart> for CADGenerationRequest {
    fn from(part: CADPart) -> Self {
        Self {
            part_type: part.part_type,
            parameters: part.parameters,
            output_format: "step".to_string(),
            apply_tolerances: !part.tolerance_class.trim().is_empty(),
            generate_drawing: false,
        }
    }
}

/// CAD Motor
pub struct CADEngine;

impl CADEngine {
    /// Genera parte CAD desde parámetros
    pub fn generate_part(req: &CADGenerationRequest) -> Result<CADGenerationResponse, String> {
        let part_type: CADPartType = req.part_type.parse()?;

        let byebut_script = match part_type {
            CADPartType::Gear => Self::generate_gear_script(&GearParams::from_json(&req.parameters)),
            CADPartType::Pipe => Self::generate_pipe_script(&PipeParams::from_json(&req.parameters)),
            CADPartType::Support => {
                Self::generate_support_script(&SupportParams::from_json(&req.parameters))
            }
            CADPartType::Cabinet => {
                Self::generate_cabinet_script(&CabinetParams::from_json(&req.parameters))
            }
            CADPartType::Shaft => Self::generate_shaft_script(&ShaftParams::from_json(&req.parameters)),
            CADPartType::Bearing => {
                Self::generate_bearing_script(&BearingParams::from_json(&req.parameters))
            }
            CADPartType::Spring => {
                Self::generate_spring_script(&SpringParams::from_json(&req.parameters))
            }
            CADPartType::Screw => Self::generate_screw_script(&ThreadParams::from_json(&req.parameters)),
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

    fn generate_gear_script(p: &GearParams) -> String {
        // Pitch diameter = module * teeth
        let pitch_dia = p.module * p.teeth as f32;

        format!(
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
            p.teeth,
            p.module,
            pitch_dia,
            p.module * 1.0,
            p.module * 1.25,
            p.bore_diameter,
            p.thickness,
            p.helical_angle,
            p.teeth,
            p.module,
            p.helical_angle
        )
    }

    fn generate_pipe_script(p: &PipeParams) -> String {
        let inner_dia = p.outer_diameter - 2.0 * p.wall_thickness;

        let mut script = format!(
            "// Pipe: OD={} mm, ID={} mm, L={} mm\n\
             outer = cylinder({}, {});\n\
             inner = cylinder({}, {});\n\
             pipe = boolean_subtract(outer, inner)\n\
             | mat(\"steel\")",
            p.outer_diameter,
            inner_dia,
            p.length,
            p.outer_diameter / 2.0,
            p.length,
            inner_dia / 2.0,
            p.length
        );

        if p.has_flanges {
            let flange_dia = p.outer_diameter * 1.4;
            let flange_thick = p.wall_thickness * 1.5;
            script.push_str(&format!(
                ";\n\
                 flange_1 = cylinder({}, {}) | translate(0, 0, {});\n\
                 flange_2 = cylinder({}, {}) | translate(0, 0, -{});\n\
                 pipe = union([pipe, flange_1, flange_2])",
                flange_dia / 2.0,
                flange_thick,
                p.length / 2.0,
                flange_dia / 2.0,
                flange_thick,
                p.length / 2.0
            ));
        }

        if p.bend_radius > 0.0 {
            script.push_str(&format!(
                ";\n\
                 pipe = bend(pipe, radius={}, angle=90)",
                p.bend_radius
            ));
        }

        script
    }

    fn generate_support_script(p: &SupportParams) -> String {
        format!(
            "// Support Bracket\n\
             body = box({}, {}, {}) | mat(\"{}\");\n\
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
            p.width,
            p.height,
            p.depth,
            p.material,
            p.hole_diameter / 2.0,
            p.depth,
            -p.hole_spacing / 2.0,
            p.hole_spacing / 2.0,
            p.hole_diameter / 2.0,
            p.depth,
            p.hole_spacing / 2.0,
            p.hole_spacing / 2.0,
            p.hole_diameter / 2.0,
            p.depth,
            -p.hole_spacing / 2.0,
            -p.hole_spacing / 2.0,
            p.hole_diameter / 2.0,
            p.depth,
            p.hole_spacing / 2.0,
            -p.hole_spacing / 2.0
        )
    }

    fn generate_cabinet_script(p: &CabinetParams) -> String {
        let inner_w = p.width - 2.0 * p.wall_thickness;
        let inner_h = p.height - 2.0 * p.wall_thickness;
        let inner_d = p.depth - 2.0 * p.wall_thickness;

        let mut script = format!(
            "// Cabinet: W={}, H={}, D={}\n\
             outer = box({}, {}, {}) | mat(\"steel\");\n\
             inner = box({}, {}, {}) | translate(0, 0, {});\n\
             cabinet = boolean_subtract(outer, inner)",
            p.width,
            p.height,
            p.depth,
            p.width,
            p.height,
            p.depth,
            inner_w,
            inner_h,
            inner_d,
            p.wall_thickness / 2.0
        );

        match p.lid_type.as_str() {
            "hinged" => {
                let lid_w = p.width - 2.0 * p.wall_thickness;
                let lid_d = p.depth - 2.0 * p.wall_thickness;
                script.push_str(&format!(
                    ";\n\
                     lid = box({}, {}, {}) | translate(0, 0, {}) | mat(\"steel\");\n\
                     cabinet = union([cabinet, lid])",
                    lid_w,
                    lid_d,
                    p.wall_thickness,
                    p.height - p.wall_thickness
                ));
            }
            "removable" => {
                script.push_str(";\n// Removable lid (not modeled)");
            }
            _ => {}
        }

        script
    }

    fn generate_shaft_script(p: &ShaftParams) -> String {
        let mut script = format!(
            "// Shaft: diameter={}, length={}\n\
             shaft = cylinder({}, {}) | mat(\"steel\")",
            p.diameter,
            p.length,
            p.diameter / 2.0,
            p.length
        );

        if p.keyway_width > 0.0 && p.keyway_depth > 0.0 {
            let keyway_x = p.diameter / 2.0 - p.keyway_depth;
            script.push_str(&format!(
                ";\n\
                 keyway = box({}, {}, {}) | translate({}, 0, 0);\n\
                 shaft = boolean_subtract(shaft, keyway)",
                p.keyway_width, p.length, p.keyway_depth, keyway_x
            ));
        }

        script
    }

    fn generate_bearing_script(p: &BearingParams) -> String {
        match p.bearing_type.as_str() {
            "ball" => {
                let ball_dia = (p.outer_diameter - p.inner_diameter) / 4.0;
                format!(
                    "// Ball Bearing: {} ID, {} OD\n\
                     inner_race = cylinder({}, {}) | mat(\"steel\");\n\
                     outer_race = cylinder({}, {}) | mat(\"steel\");\n\
                     balls = [sphere({}) | translate({}*cos(i*TAU/8), {}*sin(i*TAU/8), 0) for i in range(8)];\n\
                     bearing = union([inner_race, outer_race, *balls])",
                    p.inner_diameter,
                    p.outer_diameter,
                    p.inner_diameter / 2.0,
                    p.width,
                    p.outer_diameter / 2.0,
                    p.width,
                    ball_dia / 2.0,
                    (p.outer_diameter + p.inner_diameter) / 4.0,
                    (p.outer_diameter + p.inner_diameter) / 4.0
                )
            }
            "roller" => {
                format!(
                    "// Roller Bearing: {} ID, {} OD\n\
                     inner_race = cylinder({}, {}) | mat(\"steel\");\n\
                     outer_race = cylinder({}, {}) | mat(\"steel\");\n\
                     rollers = [cylinder({}, {}) | translate({}*cos(i*TAU/4), {}*sin(i*TAU/4), 0) | rotate(90) for i in range(4)];\n\
                     bearing = union([inner_race, outer_race, *rollers])",
                    p.inner_diameter,
                    p.outer_diameter,
                    p.inner_diameter / 2.0,
                    p.width,
                    p.outer_diameter / 2.0,
                    p.width,
                    (p.outer_diameter - p.inner_diameter) / 8.0,
                    p.width * 0.7,
                    (p.outer_diameter + p.inner_diameter) / 4.0,
                    (p.outer_diameter + p.inner_diameter) / 4.0
                )
            }
            _ => format!("cylinder({}, {})", p.outer_diameter / 2.0, p.width),
        }
    }

    fn generate_spring_script(p: &SpringParams) -> String {
        match p.spring_type.as_str() {
            "compression" => format!(
                "// Compression Spring: {} mm coil, {} mm wire, {} turns\n\
                 spring = helix(coil_diameter={}, wire_diameter={}, pitch={}, turns={}) | mat(\"steel\")",
                p.coil_diameter, p.wire_diameter, p.turns, p.coil_diameter, p.wire_diameter, p.pitch,
                p.turns
            ),
            "extension" => format!(
                "// Extension Spring: {} mm coil, {} mm wire, {} turns\n\
                 spring = helix(coil_diameter={}, wire_diameter={}, pitch={}, turns={}) | mat(\"steel\");\n\
                 // hooks at ends (simplified)",
                p.coil_diameter, p.wire_diameter, p.turns, p.coil_diameter, p.wire_diameter, p.pitch,
                p.turns
            ),
            "torsion" => format!(
                "// Torsion Spring: {} mm coil, {} mm wire, {} turns\n\
                 spring = helix(coil_diameter={}, wire_diameter={}, pitch={}, turns={}) | mat(\"steel\")",
                p.coil_diameter, p.wire_diameter, p.turns, p.coil_diameter, p.wire_diameter, p.pitch,
                p.turns
            ),
            _ => format!(
                "cylinder({}, {})",
                p.coil_diameter / 2.0,
                p.pitch * p.turns as f32
            ),
        }
    }

    fn generate_screw_script(p: &ThreadParams) -> String {
        let kind = if p.external { "external" } else { "internal" };
        format!(
            "// Screw: {} mm dia, {} mm long, {} pitch ({}, {})\n\
             shaft = cylinder({}, {}) | mat(\"steel\");\n\
             thread = threaded_cylinder({}, {}, pitch={}, type=\"{}\") | mat(\"steel\");\n\
             head = cylinder({}, {}) | translate(0, 0, {}) | mat(\"steel\");\n\
             screw = union([thread, head])",
            p.diameter,
            p.length,
            p.pitch,
            p.thread_type,
            kind,
            p.diameter / 2.0,
            p.length,
            p.diameter / 2.0,
            p.length,
            p.pitch,
            p.thread_type,
            p.diameter * 1.2,
            p.diameter * 0.4,
            p.length + p.diameter * 0.2
        )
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
