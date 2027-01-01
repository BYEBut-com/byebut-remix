//! Clean-room parametric 3D geometry primitives for ByeBut Kernel 3D.
//! All units are millimeters (mm) internally. All solids are oriented
//! outward (right-hand rule, counter-clockwise winding when viewed outside).

use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Vec3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

impl Vec3 {
    pub const ZERO: Self = Self { x: 0.0, y: 0.0, z: 0.0 };

    #[inline]
    pub fn new(x: f64, y: f64, z: f64) -> Self {
        Self { x, y, z }
    }

    #[inline]
    pub fn sub(self, o: Self) -> Self {
        Self::new(self.x - o.x, self.y - o.y, self.z - o.z)
    }

    #[inline]
    pub fn add(self, o: Self) -> Self {
        Self::new(self.x + o.x, self.y + o.y, self.z + o.z)
    }

    #[inline]
    pub fn scale(self, s: f64) -> Self {
        Self::new(self.x * s, self.y * s, self.z * s)
    }

    #[inline]
    pub fn cross(self, o: Self) -> Self {
        Self::new(
            self.y * o.z - self.z * o.y,
            self.z * o.x - self.x * o.z,
            self.x * o.y - self.y * o.x,
        )
    }

    #[inline]
    pub fn dot(self, o: Self) -> f64 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }

    #[inline]
    pub fn length(self) -> f64 {
        self.dot(self).sqrt()
    }

    #[inline]
    pub fn normalized(self) -> Self {
        let len = self.length();
        if len > 1e-12 {
            self.scale(1.0 / len)
        } else {
            Self::new(0.0, 0.0, 1.0)
        }
    }
}

/// Indexed triangle mesh with outward CCW winding.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TriMesh {
    pub name: String,
    pub vertices: Vec<Vec3>,
    pub indices: Vec<[u32; 3]>,
}

impl TriMesh {
    pub fn new(name: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            vertices: Vec::new(),
            indices: Vec::new(),
        }
    }

    #[inline]
    pub fn push_vertex(&mut self, v: Vec3) -> u32 {
        let idx = self.vertices.len() as u32;
        self.vertices.push(v);
        idx
    }

    #[inline]
    pub fn push_tri(&mut self, a: u32, b: u32, c: u32) {
        self.indices.push([a, b, c]);
    }

    /// Translates all vertices in place.
    pub fn translate(&mut self, dx: f64, dy: f64, dz: f64) {
        for v in &mut self.vertices {
            v.x += dx;
            v.y += dy;
            v.z += dz;
        }
    }

    /// Scales all vertices in place.
    pub fn scale(&mut self, sx: f64, sy: f64, sz: f64) {
        for v in &mut self.vertices {
            v.x *= sx;
            v.y *= sy;
            v.z *= sz;
        }
    }

    /// Rotates all vertices in place using Euler angles (degrees, applied X → Y → Z).
    pub fn rotate_deg(&mut self, deg_x: f64, deg_y: f64, deg_z: f64) {
        if deg_x != 0.0 {
            let r = deg_x.to_radians();
            let (s, c) = r.sin_cos();
            for v in &mut self.vertices {
                let y = v.y * c - v.z * s;
                let z = v.y * s + v.z * c;
                v.y = y;
                v.z = z;
            }
        }
        if deg_y != 0.0 {
            let r = deg_y.to_radians();
            let (s, c) = r.sin_cos();
            for v in &mut self.vertices {
                let x = v.x * c + v.z * s;
                let z = -v.x * s + v.z * c;
                v.x = x;
                v.z = z;
            }
        }
        if deg_z != 0.0 {
            let r = deg_z.to_radians();
            let (s, c) = r.sin_cos();
            for v in &mut self.vertices {
                let x = v.x * c - v.y * s;
                let y = v.x * s + v.y * c;
                v.x = x;
                v.y = y;
            }
        }
    }

    /// Appends another mesh into this one (offsets indices, keeps both parts watertight).
    pub fn merge(&mut self, other: &TriMesh) {
        let offset = self.vertices.len() as u32;
        self.vertices.extend_from_slice(&other.vertices);
        for &[a, b, c] in &other.indices {
            self.indices.push([a + offset, b + offset, c + offset]);
        }
    }

    /// Computes flat per-triangle unit normals.
    pub fn face_normals(&self) -> Vec<Vec3> {
        self.indices
            .iter()
            .map(|&[a, b, c]| {
                let v0 = self.vertices[a as usize];
                let v1 = self.vertices[b as usize];
                let v2 = self.vertices[c as usize];
                v1.sub(v0).cross(v2.sub(v0)).normalized()
            })
            .collect()
    }
}

/// A single part inside a composite assembly: a primitive plus TRS transform.
/// Units: translate in mm, rotate in degrees (Euler X→Y→Z), scale dimensionless.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompositePart {
    /// Optional label for the part (used in metrics/debug, not geometry).
    #[serde(default)]
    pub name: Option<String>,
    /// The primitive geometry of this part.
    pub primitive: PrimitiveSpec,
    /// Translation offset in mm applied after rotate+scale.
    #[serde(default)]
    pub translate: [f64; 3],
    /// Euler rotation in degrees (applied X → Y → Z about the part origin).
    #[serde(default)]
    pub rotate_deg: [f64; 3],
    /// Per-axis scale factors.
    #[serde(default = "default_part_scale")]
    pub scale: [f64; 3],
}

fn default_part_scale() -> [f64; 3] {
    [1.0, 1.0, 1.0]
}

/// Declarative parametric primitive specification (units: mm).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum PrimitiveSpec {
    Box3d {
        width: f64,
        depth: f64,
        height: f64,
    },
    HollowBox {
        width: f64,
        depth: f64,
        height: f64,
        wall_thickness: f64,
    },
    Cylinder {
        radius: f64,
        height: f64,
        #[serde(default = "default_segments")]
        segments: usize,
    },
    Cone {
        r_base: f64,
        r_tip: f64,
        height: f64,
        #[serde(default = "default_segments")]
        segments: usize,
    },
    Sphere {
        radius: f64,
        #[serde(default = "default_stacks")]
        stacks: usize,
        #[serde(default = "default_segments")]
        slices: usize,
    },
    Torus {
        r_major: f64,
        r_minor: f64,
        #[serde(default = "default_segments")]
        u_seg: usize,
        #[serde(default = "default_stacks")]
        v_seg: usize,
    },
    ExtrudedPolygon {
        /// Counter-clockwise 2D polygon vertices in mm.
        points: Vec<[f64; 2]>,
        height: f64,
    },
    Gear {
        teeth: usize,
        module_mm: f64,
        height: f64,
        #[serde(default)]
        bore_radius: f64,
    },
    /// Multi-part assembly: builds each part, applies TRS transform, merges into one mesh.
    Composite {
        parts: Vec<CompositePart>,
    },
}

fn default_segments() -> usize {
    32
}

fn default_stacks() -> usize {
    16
}

/// Validates and builds a watertight TriMesh from a PrimitiveSpec.
pub fn build_primitive(name: &str, spec: &PrimitiveSpec) -> Result<TriMesh, String> {
    match spec {
        PrimitiveSpec::Box3d { width, depth, height } => {
            check_pos("width", *width)?;
            check_pos("depth", *depth)?;
            check_pos("height", *height)?;
            Ok(make_box(name, *width, *depth, *height))
        }
        PrimitiveSpec::HollowBox {
            width,
            depth,
            height,
            wall_thickness,
        } => {
            check_pos("width", *width)?;
            check_pos("depth", *depth)?;
            check_pos("height", *height)?;
            check_pos("wall_thickness", *wall_thickness)?;
            if *wall_thickness * 2.0 >= *width || *wall_thickness * 2.0 >= *depth || *wall_thickness >= *height {
                return Err("wall_thickness is too large for given box dimensions".to_string());
            }
            Ok(make_open_hollow_box(name, *width, *depth, *height, *wall_thickness))
        }
        PrimitiveSpec::Cylinder { radius, height, segments } => {
            check_pos("radius", *radius)?;
            check_pos("height", *height)?;
            let segs = (*segments).max(3);
            Ok(make_frustum(name, *radius, *radius, *height, segs))
        }
        PrimitiveSpec::Cone {
            r_base,
            r_tip,
            height,
            segments,
        } => {
            if *r_base <= 0.0 && *r_tip <= 0.0 {
                return Err("at least one of r_base or r_tip must be > 0".to_string());
            }
            if *r_base < 0.0 || *r_tip < 0.0 {
                return Err("cone radii cannot be negative".to_string());
            }
            check_pos("height", *height)?;
            let segs = (*segments).max(3);
            Ok(make_frustum(name, *r_base, *r_tip, *height, segs))
        }
        PrimitiveSpec::Sphere { radius, stacks, slices } => {
            check_pos("radius", *radius)?;
            Ok(make_sphere(name, *radius, (*stacks).max(4), (*slices).max(6)))
        }
        PrimitiveSpec::Torus {
            r_major,
            r_minor,
            u_seg,
            v_seg,
        } => {
            check_pos("r_major", *r_major)?;
            check_pos("r_minor", *r_minor)?;
            if *r_minor >= *r_major {
                return Err("r_minor must be smaller than r_major for a non-self-intersecting torus".to_string());
            }
            Ok(make_torus(name, *r_major, *r_minor, (*u_seg).max(8), (*v_seg).max(6)))
        }
        PrimitiveSpec::ExtrudedPolygon { points, height } => {
            check_pos("height", *height)?;
            if points.len() < 3 {
                return Err("extruded polygon requires at least 3 points".to_string());
            }
            make_extruded_polygon(name, points, *height)
        }
        PrimitiveSpec::Gear {
            teeth,
            module_mm,
            height,
            bore_radius,
        } => {
            if *teeth < 4 {
                return Err("gear requires at least 4 teeth".to_string());
            }
            check_pos("module_mm", *module_mm)?;
            check_pos("height", *height)?;
            if *bore_radius < 0.0 {
                return Err("bore_radius cannot be negative".to_string());
            }
            make_gear(name, *teeth, *module_mm, *height, *bore_radius)
        }
        PrimitiveSpec::Composite { parts } => {
            if parts.is_empty() {
                return Err("composite requires at least one part".to_string());
            }
            make_composite(name, parts)
        }
    }
}

/// Builds a composite assembly: each part is generated, transformed (rotate → scale →
/// translate) and merged into a single TriMesh. Parts may be nested composites.
fn make_composite(name: &str, parts: &[CompositePart]) -> Result<TriMesh, String> {
    let mut merged = TriMesh::new(name);
    for (i, part) in parts.iter().enumerate() {
        let part_name = part
            .name
            .clone()
            .unwrap_or_else(|| format!("{name}_part_{i}"));
        let mut mesh = build_primitive(&part_name, &part.primitive)?;
        mesh.rotate_deg(part.rotate_deg[0], part.rotate_deg[1], part.rotate_deg[2]);
        mesh.scale(part.scale[0], part.scale[1], part.scale[2]);
        mesh.translate(part.translate[0], part.translate[1], part.translate[2]);
        merged.merge(&mesh);
    }
    Ok(merged)
}

fn check_pos(label: &str, v: f64) -> Result<(), String> {
    if !v.is_finite() || v <= 0.0 {
        return Err(format!("{label} must be a finite positive number"));
    }
    Ok(())
}

/// Axis-aligned closed box centered on XY, sitting on Z = 0..height.
fn make_box(name: &str, w: f64, d: f64, h: f64) -> TriMesh {
    let mut m = TriMesh::new(name);
    let hx = w * 0.5;
    let hy = d * 0.5;
    let v = [
        m.push_vertex(Vec3::new(-hx, -hy, 0.0)), // 0
        m.push_vertex(Vec3::new(hx, -hy, 0.0)),  // 1
        m.push_vertex(Vec3::new(hx, hy, 0.0)),   // 2
        m.push_vertex(Vec3::new(-hx, hy, 0.0)),  // 3
        m.push_vertex(Vec3::new(-hx, -hy, h)),   // 4
        m.push_vertex(Vec3::new(hx, -hy, h)),    // 5
        m.push_vertex(Vec3::new(hx, hy, h)),     // 6
        m.push_vertex(Vec3::new(-hx, hy, h)),    // 7
    ];
    // Bottom (-Z)
    m.push_tri(v[0], v[2], v[1]);
    m.push_tri(v[0], v[3], v[2]);
    // Top (+Z)
    m.push_tri(v[4], v[5], v[6]);
    m.push_tri(v[4], v[6], v[7]);
    // Front (-Y)
    m.push_tri(v[0], v[1], v[5]);
    m.push_tri(v[0], v[5], v[4]);
    // Back (+Y)
    m.push_tri(v[2], v[3], v[7]);
    m.push_tri(v[2], v[7], v[6]);
    // Right (+X)
    m.push_tri(v[1], v[2], v[6]);
    m.push_tri(v[1], v[6], v[5]);
    // Left (-X)
    m.push_tri(v[3], v[0], v[4]);
    m.push_tri(v[3], v[4], v[7]);
    m
}

/// Watertight open-top hollow box (ideal for packaging trays, enclosures, cabinets).
fn make_open_hollow_box(name: &str, w: f64, d: f64, h: f64, t: f64) -> TriMesh {
    let mut m = TriMesh::new(name);
    let ox = w * 0.5;
    let oy = d * 0.5;
    let ix = ox - t;
    let iy = oy - t;

    // Outer bottom (0..3) and top (4..7)
    let ob = [
        m.push_vertex(Vec3::new(-ox, -oy, 0.0)),
        m.push_vertex(Vec3::new(ox, -oy, 0.0)),
        m.push_vertex(Vec3::new(ox, oy, 0.0)),
        m.push_vertex(Vec3::new(-ox, oy, 0.0)),
    ];
    let ot = [
        m.push_vertex(Vec3::new(-ox, -oy, h)),
        m.push_vertex(Vec3::new(ox, -oy, h)),
        m.push_vertex(Vec3::new(ox, oy, h)),
        m.push_vertex(Vec3::new(-ox, oy, h)),
    ];
    // Inner floor (z=t) and inner top (z=h)
    let ib = [
        m.push_vertex(Vec3::new(-ix, -iy, t)),
        m.push_vertex(Vec3::new(ix, -iy, t)),
        m.push_vertex(Vec3::new(ix, iy, t)),
        m.push_vertex(Vec3::new(-ix, iy, t)),
    ];
    let it = [
        m.push_vertex(Vec3::new(-ix, -iy, h)),
        m.push_vertex(Vec3::new(ix, -iy, h)),
        m.push_vertex(Vec3::new(ix, iy, h)),
        m.push_vertex(Vec3::new(-ix, iy, h)),
    ];

    // Outer bottom (-Z)
    m.push_tri(ob[0], ob[2], ob[1]);
    m.push_tri(ob[0], ob[3], ob[2]);
    // Inner floor (+Z)
    m.push_tri(ib[0], ib[1], ib[2]);
    m.push_tri(ib[0], ib[2], ib[3]);

    for i in 0..4 {
        let j = (i + 1) % 4;
        // Outer wall (outward)
        m.push_tri(ob[i], ob[j], ot[j]);
        m.push_tri(ob[i], ot[j], ot[i]);
        // Inner wall (facing inward, reversed winding relative to outer)
        m.push_tri(ib[i], it[j], ib[j]);
        m.push_tri(ib[i], it[i], it[j]);
        // Top rim (+Z)
        m.push_tri(ot[i], ot[j], it[j]);
        m.push_tri(ot[i], it[j], it[i]);
    }
    m
}

/// Closed cylinder, frustum, or cone sitting on Z = 0..height.
fn make_frustum(name: &str, r_base: f64, r_tip: f64, h: f64, segs: usize) -> TriMesh {
    let mut m = TriMesh::new(name);
    let has_base = r_base > 1e-9;
    let has_tip = r_tip > 1e-9;

    if has_base && has_tip {
        let mut bot = Vec::with_capacity(segs);
        let mut top = Vec::with_capacity(segs);
        for i in 0..segs {
            let a = 2.0 * PI * (i as f64) / (segs as f64);
            let (ca, sa) = (a.cos(), a.sin());
            bot.push(m.push_vertex(Vec3::new(r_base * ca, r_base * sa, 0.0)));
            top.push(m.push_vertex(Vec3::new(r_tip * ca, r_tip * sa, h)));
        }
        let cb = m.push_vertex(Vec3::new(0.0, 0.0, 0.0));
        let ct = m.push_vertex(Vec3::new(0.0, 0.0, h));
        for i in 0..segs {
            let j = (i + 1) % segs;
            m.push_tri(bot[i], bot[j], top[j]);
            m.push_tri(bot[i], top[j], top[i]);
            m.push_tri(cb, bot[j], bot[i]);
            m.push_tri(ct, top[i], top[j]);
        }
    } else if has_base {
        let mut bot = Vec::with_capacity(segs);
        for i in 0..segs {
            let a = 2.0 * PI * (i as f64) / (segs as f64);
            bot.push(m.push_vertex(Vec3::new(r_base * a.cos(), r_base * a.sin(), 0.0)));
        }
        let cb = m.push_vertex(Vec3::new(0.0, 0.0, 0.0));
        let apex = m.push_vertex(Vec3::new(0.0, 0.0, h));
        for i in 0..segs {
            let j = (i + 1) % segs;
            m.push_tri(bot[i], bot[j], apex);
            m.push_tri(cb, bot[j], bot[i]);
        }
    } else {
        // Inverted cone (r_base == 0, r_tip > 0)
        let mut top = Vec::with_capacity(segs);
        for i in 0..segs {
            let a = 2.0 * PI * (i as f64) / (segs as f64);
            top.push(m.push_vertex(Vec3::new(r_tip * a.cos(), r_tip * a.sin(), h)));
        }
        let ct = m.push_vertex(Vec3::new(0.0, 0.0, h));
        let apex = m.push_vertex(Vec3::new(0.0, 0.0, 0.0));
        for i in 0..segs {
            let j = (i + 1) % segs;
            m.push_tri(apex, top[j], top[i]);
            m.push_tri(ct, top[i], top[j]);
        }
    }
    m
}

/// Watertight UV sphere centered at origin.
fn make_sphere(name: &str, r: f64, stacks: usize, slices: usize) -> TriMesh {
    let mut m = TriMesh::new(name);
    let south = m.push_vertex(Vec3::new(0.0, 0.0, -r));
    let mut rings = Vec::with_capacity(stacks - 1);
    for st in 1..stacks {
        let phi = -0.5 * PI + PI * (st as f64) / (stacks as f64);
        let z = r * phi.sin();
        let rc = r * phi.cos();
        let mut ring = Vec::with_capacity(slices);
        for sl in 0..slices {
            let theta = 2.0 * PI * (sl as f64) / (slices as f64);
            ring.push(m.push_vertex(Vec3::new(rc * theta.cos(), rc * theta.sin(), z)));
        }
        rings.push(ring);
    }
    let north = m.push_vertex(Vec3::new(0.0, 0.0, r));

    // South cap
    for sl in 0..slices {
        let next = (sl + 1) % slices;
        m.push_tri(south, rings[0][next], rings[0][sl]);
    }
    // Middle bands
    for st in 0..(rings.len() - 1) {
        for sl in 0..slices {
            let next = (sl + 1) % slices;
            let a = rings[st][sl];
            let b = rings[st][next];
            let c = rings[st + 1][next];
            let d = rings[st + 1][sl];
            m.push_tri(a, b, c);
            m.push_tri(a, c, d);
        }
    }
    // North cap
    let last = &rings[rings.len() - 1];
    for sl in 0..slices {
        let next = (sl + 1) % slices;
        m.push_tri(last[sl], last[next], north);
    }
    m
}

/// Watertight torus centered at origin, lying in XY plane.
fn make_torus(name: &str, r_major: f64, r_minor: f64, u_seg: usize, v_seg: usize) -> TriMesh {
    let mut m = TriMesh::new(name);
    let mut grid = Vec::with_capacity(u_seg);
    for iu in 0..u_seg {
        let u = 2.0 * PI * (iu as f64) / (u_seg as f64);
        let (cu, su) = (u.cos(), u.sin());
        let mut ring = Vec::with_capacity(v_seg);
        for iv in 0..v_seg {
            let v = 2.0 * PI * (iv as f64) / (v_seg as f64);
            let (cv, sv) = (v.cos(), v.sin());
            let x = (r_major + r_minor * cv) * cu;
            let y = (r_major + r_minor * cv) * su;
            let z = r_minor * sv;
            ring.push(m.push_vertex(Vec3::new(x, y, z)));
        }
        grid.push(ring);
    }
    for iu in 0..u_seg {
        let nu = (iu + 1) % u_seg;
        for iv in 0..v_seg {
            let nv = (iv + 1) % v_seg;
            let a = grid[iu][iv];
            let b = grid[nu][iv];
            let c = grid[nu][nv];
            let d = grid[iu][nv];
            m.push_tri(a, b, c);
            m.push_tri(a, c, d);
        }
    }
    m
}

/// Ear-clipping triangulation + extrusion for arbitrary simple CCW 2D polygons.
fn make_extruded_polygon(name: &str, pts: &[[f64; 2]], h: f64) -> Result<TriMesh, String> {
    // Ensure CCW orientation
    let area2: f64 = (0..pts.len())
        .map(|i| {
            let j = (i + 1) % pts.len();
            pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]
        })
        .sum();
    if area2.abs() < 1e-9 {
        return Err("polygon has zero area".to_string());
    }
    let ordered: Vec<[f64; 2]> = if area2 > 0.0 {
        pts.to_vec()
    } else {
        pts.iter().rev().copied().collect()
    };

    let tris_2d = ear_clip_triangulate(&ordered)?;
    let mut m = TriMesh::new(name);
    let n = ordered.len();
    let bot: Vec<u32> = ordered
        .iter()
        .map(|p| m.push_vertex(Vec3::new(p[0], p[1], 0.0)))
        .collect();
    let top: Vec<u32> = ordered
        .iter()
        .map(|p| m.push_vertex(Vec3::new(p[0], p[1], h)))
        .collect();

    for [a, b, c] in tris_2d {
        // Bottom (-Z)
        m.push_tri(bot[a], bot[c], bot[b]);
        // Top (+Z)
        m.push_tri(top[a], top[b], top[c]);
    }
    for i in 0..n {
        let j = (i + 1) % n;
        m.push_tri(bot[i], bot[j], top[j]);
        m.push_tri(bot[i], top[j], top[i]);
    }
    Ok(m)
}

fn ear_clip_triangulate(pts: &[[f64; 2]]) -> Result<Vec<[usize; 3]>, String> {
    let mut rem: Vec<usize> = (0..pts.len()).collect();
    let mut out = Vec::with_capacity(pts.len().saturating_sub(2));
    let mut guard = pts.len() * pts.len() + 10;

    while rem.len() > 3 {
        guard = guard.saturating_sub(1);
        if guard == 0 {
            return Err("polygon triangulation failed (possibly self-intersecting)".to_string());
        }
        let mut clipped = false;
        let len = rem.len();
        for i in 0..len {
            let prev = rem[(i + len - 1) % len];
            let curr = rem[i];
            let next = rem[(i + 1) % len];
            let a = pts[prev];
            let b = pts[curr];
            let c = pts[next];
            if cross2(a, b, c) <= 1e-12 {
                continue;
            }
            let mut inside = false;
            for &k in &rem {
                if k == prev || k == curr || k == next {
                    continue;
                }
                if point_in_triangle(pts[k], a, b, c) {
                    inside = true;
                    break;
                }
            }
            if !inside {
                out.push([prev, curr, next]);
                rem.remove(i);
                clipped = true;
                break;
            }
        }
        if !clipped {
            return Err("polygon has no valid ear (possibly self-intersecting)".to_string());
        }
    }
    if rem.len() == 3 {
        out.push([rem[0], rem[1], rem[2]]);
    }
    Ok(out)
}

#[inline]
fn cross2(a: [f64; 2], b: [f64; 2], c: [f64; 2]) -> f64 {
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

#[inline]
fn point_in_triangle(p: [f64; 2], a: [f64; 2], b: [f64; 2], c: [f64; 2]) -> bool {
    let c1 = cross2(a, b, p);
    let c2 = cross2(b, c, p);
    let c3 = cross2(c, a, p);
    c1 >= -1e-12 && c2 >= -1e-12 && c3 >= -1e-12
}

/// Parametric spur gear with optional center bore (clean-room involute-style profile).
fn make_gear(name: &str, teeth: usize, module_mm: f64, h: f64, bore_radius: f64) -> Result<TriMesh, String> {
    let pitch_r = 0.5 * module_mm * (teeth as f64);
    let addendum = 1.0 * module_mm;
    let dedendum = 1.25 * module_mm;
    let outer_r = pitch_r + addendum;
    let root_r = (pitch_r - dedendum).max(0.2 * module_mm);

    if bore_radius >= root_r * 0.85 {
        return Err("bore_radius is too large relative to gear root radius".to_string());
    }

    // 4 points per tooth around the circumference
    let mut profile = Vec::with_capacity(teeth * 4);
    let step = 2.0 * PI / (teeth as f64);
    for i in 0..teeth {
        let base = (i as f64) * step;
        let angles_radii = [
            (base + step * 0.00, root_r),
            (base + step * 0.18, outer_r),
            (base + step * 0.42, outer_r),
            (base + step * 0.60, root_r),
        ];
        for (a, r) in angles_radii {
            profile.push([r * a.cos(), r * a.sin()]);
        }
    }

    if bore_radius <= 1e-9 {
        // Fan triangulation around origin is exact because gear profile is star-shaped
        let mut m = TriMesh::new(name);
        let n = profile.len();
        let cb = m.push_vertex(Vec3::new(0.0, 0.0, 0.0));
        let ct = m.push_vertex(Vec3::new(0.0, 0.0, h));
        let bot: Vec<u32> = profile
            .iter()
            .map(|p| m.push_vertex(Vec3::new(p[0], p[1], 0.0)))
            .collect();
        let top: Vec<u32> = profile
            .iter()
            .map(|p| m.push_vertex(Vec3::new(p[0], p[1], h)))
            .collect();
        for i in 0..n {
            let j = (i + 1) % n;
            m.push_tri(cb, bot[j], bot[i]);
            m.push_tri(ct, top[i], top[j]);
            m.push_tri(bot[i], bot[j], top[j]);
            m.push_tri(bot[i], top[j], top[i]);
        }
        Ok(m)
    } else {
        // Annular ring connecting outer tooth profile to circular bore
        let mut m = TriMesh::new(name);
        let n = profile.len();
        let mut ob = Vec::with_capacity(n);
        let mut ot = Vec::with_capacity(n);
        let mut ib = Vec::with_capacity(n);
        let mut it = Vec::with_capacity(n);
        for p in &profile {
            let a = p[1].atan2(p[0]);
            ob.push(m.push_vertex(Vec3::new(p[0], p[1], 0.0)));
            ot.push(m.push_vertex(Vec3::new(p[0], p[1], h)));
            ib.push(m.push_vertex(Vec3::new(bore_radius * a.cos(), bore_radius * a.sin(), 0.0)));
            it.push(m.push_vertex(Vec3::new(bore_radius * a.cos(), bore_radius * a.sin(), h)));
        }
        for i in 0..n {
            let j = (i + 1) % n;
            // Outer wall
            m.push_tri(ob[i], ob[j], ot[j]);
            m.push_tri(ob[i], ot[j], ot[i]);
            // Inner bore wall (facing inward)
            m.push_tri(ib[i], it[j], ib[j]);
            m.push_tri(ib[i], it[i], it[j]);
            // Top annular face (+Z)
            m.push_tri(it[i], ot[i], ot[j]);
            m.push_tri(it[i], ot[j], it[j]);
            // Bottom annular face (-Z)
            m.push_tri(ib[i], ob[j], ob[i]);
            m.push_tri(ib[i], ib[j], ob[j]);
        }
        Ok(m)
    }
}
