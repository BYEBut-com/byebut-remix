//! Exact mesh integrity, physical properties, and cryptographic provenance.

use crate::geometry::{TriMesh, Vec3};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeshMetrics {
    pub vertex_count: usize,
    pub face_count: usize,
    /// Exact signed volume in mm^3 (positive for outward CCW closed meshes).
    pub volume_mm3: f64,
    pub volume_cm3: f64,
    /// Surface area in mm^2 / cm^2.
    pub surface_area_mm2: f64,
    pub surface_area_cm2: f64,
    pub bbox_min: [f64; 3],
    pub bbox_max: [f64; 3],
    pub bbox_size_mm: [f64; 3],
    /// Volume-weighted centroid (center of mass for uniform density).
    pub center_of_mass_mm: [f64; 3],
    /// True iff every directed edge has exactly one matching opposite edge.
    pub is_watertight: bool,
    pub non_manifold_edges: usize,
    pub open_edges: usize,
    /// Deterministic SHA-256 fingerprint of canonical quantized mesh geometry.
    pub geometry_sha256: String,
}

pub fn analyze_mesh(mesh: &TriMesh) -> MeshMetrics {
    let mut min_v = Vec3::new(f64::INFINITY, f64::INFINITY, f64::INFINITY);
    let mut max_v = Vec3::new(f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);

    for v in &mesh.vertices {
        min_v.x = min_v.x.min(v.x);
        min_v.y = min_v.y.min(v.y);
        min_v.z = min_v.z.min(v.z);
        max_v.x = max_v.x.max(v.x);
        max_v.y = max_v.y.max(v.y);
        max_v.z = max_v.z.max(v.z);
    }
    if mesh.vertices.is_empty() {
        min_v = Vec3::ZERO;
        max_v = Vec3::ZERO;
    }

    let mut signed_vol_6 = 0.0_f64;
    let mut area = 0.0_f64;
    let mut com_num = Vec3::ZERO;
    let mut edge_counts: HashMap<(u32, u32), usize> = HashMap::with_capacity(mesh.indices.len() * 3);

    for &[a, b, c] in &mesh.indices {
        let v0 = mesh.vertices[a as usize];
        let v1 = mesh.vertices[b as usize];
        let v2 = mesh.vertices[c as usize];

        let cross = v1.sub(v0).cross(v2.sub(v0));
        area += 0.5 * cross.length();

        let tet6 = v0.dot(v1.cross(v2));
        signed_vol_6 += tet6;
        com_num = com_num.add(v0.add(v1).add(v2).scale(tet6));

        for (u, v) in [(a, b), (b, c), (c, a)] {
            *edge_counts.entry((u, v)).or_insert(0) += 1;
        }
    }

    let mut open_edges = 0usize;
    let mut non_manifold_edges = 0usize;
    for (&(u, v), &cnt) in &edge_counts {
        if cnt != 1 {
            non_manifold_edges += 1;
        }
        let opp = edge_counts.get(&(v, u)).copied().unwrap_or(0);
        if opp == 0 {
            open_edges += 1;
        } else if opp != 1 {
            non_manifold_edges += 1;
        }
    }

    let vol_mm3 = signed_vol_6 / 6.0;
    let com = if signed_vol_6.abs() > 1e-12 {
        com_num.scale(1.0 / (4.0 * signed_vol_6))
    } else {
        min_v.add(max_v).scale(0.5)
    };

    let geometry_sha256 = compute_geometry_sha256(mesh);

    MeshMetrics {
        vertex_count: mesh.vertices.len(),
        face_count: mesh.indices.len(),
        volume_mm3: vol_mm3,
        volume_cm3: vol_mm3 / 1000.0,
        surface_area_mm2: area,
        surface_area_cm2: area / 100.0,
        bbox_min: [min_v.x, min_v.y, min_v.z],
        bbox_max: [max_v.x, max_v.y, max_v.z],
        bbox_size_mm: [max_v.x - min_v.x, max_v.y - min_v.y, max_v.z - min_v.z],
        center_of_mass_mm: [com.x, com.y, com.z],
        is_watertight: !mesh.indices.is_empty() && open_edges == 0 && non_manifold_edges == 0,
        non_manifold_edges,
        open_edges,
        geometry_sha256,
    }
}

/// Canonical SHA-256 over quantized vertices (1e-4 mm) and triangle indices.
pub fn compute_geometry_sha256(mesh: &TriMesh) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"BYEBUT-KERNEL3D-GEO-V1\0");
    hasher.update((mesh.vertices.len() as u64).to_le_bytes());
    hasher.update((mesh.indices.len() as u64).to_le_bytes());
    for v in &mesh.vertices {
        hasher.update(((v.x * 10_000.0).round() as i64).to_le_bytes());
        hasher.update(((v.y * 10_000.0).round() as i64).to_le_bytes());
        hasher.update(((v.z * 10_000.0).round() as i64).to_le_bytes());
    }
    for tri in &mesh.indices {
        hasher.update(tri[0].to_le_bytes());
        hasher.update(tri[1].to_le_bytes());
        hasher.update(tri[2].to_le_bytes());
    }
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(64);
    for b in digest {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{:02x}", b);
    }
    hex
}
