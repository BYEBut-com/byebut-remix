//! Animación procedural de ARITA — sin clips GLB.
//!
//! `AnimationClock` guarda el estado (espejo de `SimulationAction` de la
//! física) y el tiempo; `animate_arita` aplica rotaciones/bobbing por
//! `PartKind` cada frame. Determinista y barato.

use crate::arita_character::PartKind;
use crate::physics::SimulationAction;
use bevy::prelude::*;

/// Estado de animación actual + reloj interno.
#[derive(Resource)]
pub struct AnimationClock {
    pub state: SimulationAction,
    pub time: f32,
}

impl Default for AnimationClock {
    fn default() -> Self {
        Self {
            state: SimulationAction::Idle,
            time: 0.0,
        }
    }
}

/// Avanza el reloj y aplica la pose según el estado.
pub fn animate_arita(
    time: Res<Time>,
    mut clock: ResMut<AnimationClock>,
    mut query: Query<(&PartKind, &mut Transform)>,
) {
    clock.time += time.delta_seconds();
    let t = clock.time;
    let state = clock.state;

    // Parámetros por estado: (freq, amp_legs, amp_arms, torso_pitch, root_bob)
    let (freq, leg_amp, arm_amp, pitch, bob) = match state {
        SimulationAction::Idle => (0.0, 0.0, 0.02, 0.0, 0.004),
        SimulationAction::Walk => (5.2, 0.45, 0.35, 0.06, 0.02),
        SimulationAction::Jump => (0.0, 0.0, -1.2, -0.15, 0.0),
        SimulationAction::Dance => (4.0, 0.15, 0.9, 0.0, 0.05),
        SimulationAction::Climb => (3.0, 0.5, 0.6, 0.35, 0.0),
        SimulationAction::Fall => (0.0, 0.3, 1.4, 0.8, 0.0),
        SimulationAction::Standup => (0.0, 0.2, 0.4, -0.5, 0.0),
        SimulationAction::Balance => (2.0, 0.2, 0.5, 0.1, 0.01),
        SimulationAction::Recover => (3.5, 0.3, 0.5, 0.15, 0.0),
        SimulationAction::Fault => (8.0, 0.05, 0.1, 0.0, 0.0),
    };

    let swing = if freq > 0.0 { (t * freq).sin() } else { 0.0 };
    let swing2 = if freq > 0.0 { (t * freq + std::f32::consts::PI).sin() } else { 0.0 };
    // Idle: respiración lenta
    let breath = (t * 1.6).sin() * 0.015;
    // Parpadeo cada ~3.7s: ventana corta de cierre
    let blink_phase = (t % 3.7) / 3.7;
    let blink = if blink_phase > 0.96 { ((blink_phase - 0.96) / 0.04 * std::f32::consts::PI).sin() } else { 0.0 };

    for (kind, mut transform) in &mut query {
        let rot = transform.rotation;
        let mut euler = rot.to_euler(EulerRot::XYZ);
        let base_y = transform.translation.y;

        match kind {
            PartKind::LegL => euler.0 = swing * leg_amp,
            PartKind::LegR => euler.0 = swing2 * leg_amp,
            PartKind::ArmL => euler.0 = swing2 * arm_amp - 0.1,
            PartKind::ArmR => euler.0 = swing * arm_amp - 0.1,
            PartKind::Torso => {
                euler.0 = pitch + breath;
                transform.translation.y = base_y + bob * (t * 2.0).sin().abs();
            }
            PartKind::Head | PartKind::Neck => {
                euler.0 = pitch * 0.6 + swing * 0.03;
                euler.2 = (t * 0.5).sin() * 0.02;
            }
            PartKind::EyeL | PartKind::EyeR => {
                let s = transform.scale;
                transform.scale = Vec3::new(s.x, (1.0 - blink * 0.85).max(0.05), s.z);
                continue;
            }
            PartKind::Root => {
                transform.translation.y = bob * (t * 2.0).sin().abs();
            }
            _ => {}
        }
        transform.rotation = Quat::from_euler(EulerRot::XYZ, euler.0, euler.1, euler.2);
    }
}
