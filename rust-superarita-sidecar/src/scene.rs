//! Escena 3D de SuperARITA — cámara, iluminación PBR y spawn del personaje.
//!
//! Iluminación diseñada para NO teñir el rostro: key light neutro,
//! fill fría sutil, rim fría de baja intensidad. La degradación del
//! sistema se expresa en materiales/emisivos (visor), nunca en la luz
//! que baña la cara — corrige el "rostro amarillo" del prototipo TS.

use crate::animations::AnimationClock;
use crate::arita_character::{spawn_arita, AritaCharacter, PartKind, ARITA_HEIGHT_M};
use crate::physics::SimulationAction;
use crate::SceneState;
use bevy::pbr::PbrBundle;
use bevy::prelude::*;
use std::sync::{Arc, Mutex};

/// Estado de escena compartido HTTP(Actix thread) ↔ Bevy(main thread).
/// `POST /api/scene` escribe en el Mutex; `sync_scene_bridge` lo aplica.
#[derive(Resource)]
pub struct SceneBridge(pub Arc<Mutex<SceneState>>);

/// Plugin de escena: cámara orbital fija + luces + ground + ARITA.
#[derive(Debug, Default)]
pub struct ScenePlugin;

impl Plugin for ScenePlugin {
    fn build(&self, app: &mut App) {
        app.insert_resource(AnimationClock::default())
            .add_systems(Startup, setup_scene)
            .add_systems(
                Update,
                (sync_scene_bridge, crate::animations::animate_arita).chain(),
            );
    }
}

/// Vuelca `SceneState` (POST /api/scene) al mundo Bevy:
/// action → AnimationClock.state, height_m → escala del root,
/// degraded → flag visual de AritaCharacter. `appearance` queda
/// API-only por ahora (no hay variante de modelo robot todavía).
fn sync_scene_bridge(
    bridge: Option<Res<SceneBridge>>,
    mut clock: ResMut<AnimationClock>,
    mut arita: Query<(&mut AritaCharacter, &mut Transform)>,
) {
    let Some(bridge) = bridge else { return };
    let Ok(scene) = bridge.0.lock() else { return };

    clock.state = parse_action(&scene.action);

    let scale = (scene.height_m / ARITA_HEIGHT_M).clamp(0.5, 2.5);
    for (mut c, mut t) in &mut arita {
        c.degraded = scene.degraded;
        t.scale = Vec3::splat(scale);
    }
}

/// String del API → SimulationAction. "run" mapea a Walk (no hay variante Run).
fn parse_action(action: &str) -> SimulationAction {
    match action.to_ascii_lowercase().as_str() {
        "walk" | "run" => SimulationAction::Walk,
        "jump" => SimulationAction::Jump,
        "dance" => SimulationAction::Dance,
        "climb" => SimulationAction::Climb,
        "fall" => SimulationAction::Fall,
        "standup" => SimulationAction::Standup,
        "balance" => SimulationAction::Balance,
        "recover" => SimulationAction::Recover,
        "fault" => SimulationAction::Fault,
        _ => SimulationAction::Idle,
    }
}

fn setup_scene(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut mats: ResMut<Assets<StandardMaterial>>,
) {
    // Cámara: perspectiva a ~1.6 m de altura, mirando al pecho de ARITA.
    commands.spawn((
        Camera3d::default(),
        Transform::from_xyz(0.0, 1.45, 3.2).looking_at(Vec3::new(0.0, 0.95, 0.0), Vec3::Y),
        GlobalTransform::default(),
    ));

    // Key light: blanca neutra, ligeramente cálida — NO amarilla.
    commands.spawn((
        DirectionalLight {
            illuminance: 12_000.0,
            shadows_enabled: true,
            color: Color::srgb(1.0, 0.98, 0.95),
            ..Default::default()
        },
        Transform::from_rotation(Quat::from_euler(
            EulerRot::XYZ,
            -0.9,
            0.6,
            0.0,
        )),
        GlobalTransform::default(),
    ));

    // Fill: fría y tenue desde el lado opuesto.
    commands.spawn((
        PointLight {
            color: Color::srgb(0.75, 0.85, 1.0),
            intensity: 40_000.0,
            range: 12.0,
            shadows_enabled: false,
            ..Default::default()
        },
        Transform::from_xyz(-2.5, 1.6, 1.5),
        GlobalTransform::default(),
    ));

    // Rim: contorno frío desde atrás — define silueta sin tocar la cara.
    commands.spawn((
        PointLight {
            color: Color::srgb(0.65, 0.75, 0.95),
            intensity: 25_000.0,
            range: 10.0,
            shadows_enabled: false,
            ..Default::default()
        },
        Transform::from_xyz(0.0, 1.7, -2.5),
        GlobalTransform::default(),
    ));

    // Ambient mínima para que las sombras no sean negras.
    commands.insert_resource(AmbientLight {
        color: Color::srgb(0.9, 0.92, 1.0),
        brightness: 60.0,
        ..Default::default()
    });

    // Ground: losa oscura mate.
    commands.spawn(PbrBundle {
        mesh: meshes.add(Cuboid::new(20.0, 0.1, 20.0)),
        material: mats.add(StandardMaterial {
            base_color: Color::srgb(0.07, 0.08, 0.11),
            perceptual_roughness: 0.95,
            metallic: 0.0,
            ..Default::default()
        }),
        transform: Transform::from_xyz(0.0, -0.05, 0.0),
        ..Default::default()
    });

    spawn_arita(&mut commands, &mut meshes, &mut mats);
}
