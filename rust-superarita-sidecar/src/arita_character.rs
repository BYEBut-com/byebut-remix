//! Personaje humanoide ARITA construido con primitivas Bevy.
//!
//! Sin assets GLB externos: cuerpo segmentado jerárquico (~1.74 m).
//! Las extremidades usan pivotes en la articulación (hombro/cadera) con
//! la malla desplazada hacia abajo, para que la animación procedural
//! rote desde el punto correcto. Partes marcadas con `PartKind`.

use crate::materials;
use bevy::pbr::PbrBundle;
use bevy::prelude::*;
use bevy::render::view::VisibilityBundle;

/// Altura total del personaje en metros.
pub const ARITA_HEIGHT_M: f32 = 1.74;

/// Identifica qué parte del cuerpo es cada entidad (para animar).
#[derive(Component, Debug, Clone, Copy, PartialEq, Eq)]
pub enum PartKind {
    Root,
    Pelvis,
    Torso,
    Neck,
    Head,
    Hair,
    EyeL,
    EyeR,
    BrowL,
    BrowR,
    Nose,
    Mouth,
    ArmL,
    ArmR,
    LegL,
    LegR,
    FootL,
    FootR,
    /// Malla hija de un pivote — no se anima directamente.
    Static,
}

/// Raíz del personaje — lleva el estado de degradación visual.
#[derive(Component)]
pub struct AritaCharacter {
    pub degraded: bool,
}

/// Bundle de una parte con malla (Bevy 0.14: `PbrBundle` = Handle<Mesh>
/// + Handle<StandardMaterial> + transform + visibilidad).
fn mesh_part(
    meshes: &mut Assets<Mesh>,
    mats: &mut Assets<StandardMaterial>,
    kind: PartKind,
    mesh: Mesh,
    material: &StandardMaterial,
    translation: Vec3,
    scale: Vec3,
) -> (PbrBundle, PartKind) {
    (
        PbrBundle {
            mesh: meshes.add(mesh),
            material: mats.add(material.clone()),
            transform: Transform::from_translation(translation).with_scale(scale),
            ..Default::default()
        },
        kind,
    )
}

/// Pivot de articulación: sin malla, solo transform + visibilidad + kind.
fn pivot(kind: PartKind, translation: Vec3) -> (Transform, GlobalTransform, VisibilityBundle, PartKind) {
    (
        Transform::from_translation(translation),
        GlobalTransform::default(),
        VisibilityBundle::default(),
        kind,
    )
}

/// Spawnea el personaje completo. Devuelve el Entity del root.
pub fn spawn_arita(
    commands: &mut Commands,
    meshes: &mut Assets<Mesh>,
    mats: &mut Assets<StandardMaterial>,
) -> Entity {
    let skin = materials::skin_material();
    let cloth = materials::cloth_material();
    let hair = materials::hair_material();
    let metal = materials::metal_material();
    let visor = materials::visor_material();
    let shoe = materials::shoe_material();

    let root = commands
        .spawn((
            Transform::from_xyz(0.0, 0.0, 0.0),
            GlobalTransform::default(),
            VisibilityBundle::default(),
            AritaCharacter { degraded: false },
            PartKind::Root,
        ))
        .id();

    commands.entity(root).with_children(|p| {
        // ── Piernas: pivote en la cadera (y≈0.9), malla colgando ────
        for (side, x) in [("l", -0.11), ("r", 0.11)] {
            let (leg_kind, foot_kind) = if side == "l" {
                (PartKind::LegL, PartKind::FootL)
            } else {
                (PartKind::LegR, PartKind::FootR)
            };
            p.spawn(pivot(leg_kind, Vec3::new(x, 0.90, 0.0)))
                .with_children(|leg| {
                    leg.spawn(mesh_part(
                        meshes,
                        mats,
                        PartKind::Static,
                        Capsule3d::new(0.085, 0.72).into(),
                        &cloth,
                        Vec3::new(0.0, -0.45, 0.0),
                        Vec3::ONE,
                    ));
                    leg.spawn(mesh_part(
                        meshes,
                        mats,
                        foot_kind,
                        Cuboid::new(0.16, 0.09, 0.28).into(),
                        &shoe,
                        Vec3::new(0.0, -0.86, 0.05),
                        Vec3::ONE,
                    ));
                });
        }

        // ── Pelvis ─────────────────────────────────────────────────
        p.spawn(mesh_part(
            meshes,
            mats,
            PartKind::Pelvis,
            Capsule3d::new(0.15, 0.18).into(),
            &cloth,
            Vec3::new(0.0, 0.93, 0.0),
            Vec3::ONE,
        ));

        // ── Torso ──────────────────────────────────────────────────
        p.spawn(mesh_part(
            meshes,
            mats,
            PartKind::Torso,
            Capsule3d::new(0.19, 0.42).into(),
            &cloth,
            Vec3::new(0.0, 1.22, 0.0),
            Vec3::new(1.15, 1.0, 0.75),
        ))
        .with_children(|torso| {
            // Brazos: pivote en hombro (local y≈0.33), malla colgando
            for (x, kind) in [(-0.26, PartKind::ArmL), (0.26, PartKind::ArmR)] {
                torso.spawn(pivot(kind, Vec3::new(x, 0.33, 0.0)))
                    .with_children(|arm| {
                        arm.spawn(mesh_part(
                            meshes,
                            mats,
                            PartKind::Static,
                            Capsule3d::new(0.055, 0.55).into(),
                            &skin,
                            Vec3::new(0.0, -0.27, 0.0),
                            Vec3::ONE,
                        ));
                    });
            }

            // Cuello + cabeza
            torso.spawn(mesh_part(
                meshes,
                mats,
                PartKind::Neck,
                Capsule3d::new(0.05, 0.08).into(),
                &skin,
                Vec3::new(0.0, 0.40, 0.0),
                Vec3::ONE,
            ))
            .with_children(|neck| {
                neck.spawn(mesh_part(
                    meshes,
                    mats,
                    PartKind::Head,
                    Sphere::new(0.115).into(),
                    &skin,
                    Vec3::new(0.0, 0.15, 0.0),
                    Vec3::new(0.95, 1.12, 1.0),
                ))
                .with_children(|head| {
                    // Cara: ojos visor, cejas, nariz, boca, pelo
                    for (x, kind) in [(-0.042, PartKind::EyeL), (0.042, PartKind::EyeR)] {
                        head.spawn(mesh_part(
                            meshes,
                            mats,
                            kind,
                            Sphere::new(0.016).into(),
                            &visor,
                            Vec3::new(x, 0.02, 0.105),
                            Vec3::new(1.0, 0.7, 0.5),
                        ));
                    }
                    for (x, kind) in [(-0.045, PartKind::BrowL), (0.045, PartKind::BrowR)] {
                        head.spawn(mesh_part(
                            meshes,
                            mats,
                            kind,
                            Cuboid::new(0.05, 0.008, 0.02).into(),
                            &hair,
                            Vec3::new(x, 0.065, 0.10),
                            Vec3::ONE,
                        ));
                    }
                    head.spawn(mesh_part(
                        meshes,
                        mats,
                        PartKind::Nose,
                        Sphere::new(0.014).into(),
                        &skin,
                        Vec3::new(0.0, -0.01, 0.115),
                        Vec3::new(0.7, 1.0, 0.7),
                    ));
                    head.spawn(mesh_part(
                        meshes,
                        mats,
                        PartKind::Mouth,
                        Cuboid::new(0.05, 0.01, 0.015).into(),
                        &metal,
                        Vec3::new(0.0, -0.06, 0.105),
                        Vec3::ONE,
                    ));
                    head.spawn(mesh_part(
                        meshes,
                        mats,
                        PartKind::Hair,
                        Sphere::new(0.118).into(),
                        &hair,
                        Vec3::new(0.0, 0.035, -0.015),
                        Vec3::new(1.0, 0.85, 1.0),
                    ));
                });
            });
        });
    });

    root
}
