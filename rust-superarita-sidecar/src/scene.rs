//! Escena 3D de SuperARITA — cámara, iluminación PBR y spawn del personaje.
//!
//! Iluminación diseñada para NO teñir el rostro: key light neutro,
//! fill fría sutil, rim fría de baja intensidad. La degradación del
//! sistema se expresa en materiales/emisivos (visor), nunca en la luz
//! que baña la cara — corrige el "rostro amarillo" del prototipo TS.

use crate::arita_character::spawn_arita;
use bevy::pbr::PbrBundle;
use bevy::prelude::*;

/// Plugin de escena: cámara orbital fija + luces + ground + ARITA.
#[derive(Debug, Default)]
pub struct ScenePlugin;

impl Plugin for ScenePlugin {
    fn build(&self, app: &mut App) {
        app.insert_resource(crate::animations::AnimationClock::default())
            .add_systems(Startup, setup_scene)
            .add_systems(Update, crate::animations::animate_arita);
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
