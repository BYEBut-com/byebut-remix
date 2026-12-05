//! Genre playbooks → ops de postproceso recomendadas (advisory).
//!
//! Espejo runtime de `docs/GAME_GENRE_PLAYBOOKS.md`: devuelve las ops
//! deterministas seguras por género cuando el caller no pasó `postprocess`
//! explícito. Regla del doc: "el playbook es advisory — el resultado
//! siempre pasa por las mismas ops deterministas".
//!
//! Alcance honesto: solo ops que NO dependen de parámetros del juego.
//! `slice_grid` (cols/rows), `resize` a tile size y quantize quedan
//! explícitos — el playbook no puede inventar el tamaño del tile del
//! engine. Ver docs/ASSET_FORGE.md §Integración game-dev.

use crate::modules::asset_generator::PostOp;

/// Ops advisory para un género. Género desconocido → vec vacío (sin
/// postproceso — nunca se aplican ops no pedidas ni inferidas).
pub fn recommended_ops(genre: &str) -> Vec<PostOp> {
    let g = genre.to_lowercase();
    let has = |keys: &[&str]| keys.iter().any(|k| g.contains(k));

    // Playbook 2D Pixel Art / Indie: chroma verde + trim.
    // El prompt del generador debe pedir fondo verde sólido para que la
    // op tenga efecto; si no hay verde, chroma_key es no-op determinista.
    if has(&["pixel", "2d", "indie", "retro", "snes"]) {
        return vec![
            PostOp::ChromaKey {
                color: Some("#00FF00".to_string()),
                tolerance: Some(40),
                despill: Some(true),
            },
            PostOp::Trim,
        ];
    }

    // Visual Novel / Story-driven: sprites sobre magenta + trim.
    if has(&["visual novel", "visual_novel", "story", "vn", "adventure"]) {
        return vec![
            PostOp::ChromaKey {
                color: Some("#FF00FF".to_string()),
                tolerance: Some(60),
                despill: Some(true),
            },
            PostOp::Trim,
        ];
    }

    // Casino games: fondos/UI sobre chroma magenta + trim. Los symbol
    // sheets van con slice_grid EXPLÍCITO del caller (el playbook no
    // inventa cols/rows — mismo criterio que tiles).
    if has(&["casino", "slot", "slots", "roulette", "crash", "gambling"]) {
        return vec![
            PostOp::ChromaKey {
                color: Some("#FF00FF".to_string()),
                tolerance: Some(60),
                despill: Some(true),
            },
            PostOp::Trim,
        ];
    }

    // Platformer / Roguelike / Card / UI / Isometric: el playbook solo
    // garantiza assets limpios (trim de alpha residual). Tiles, slices y
    // resizes son decisión del engine/caller → ops explícitas.
    if has(&[
        "platformer",
        "metroidvania",
        "roguelike",
        "dungeon",
        "card",
        "ui",
        "isometric",
        "3d-lite",
        "puzzle",
        "racing",
        "shooter",
        "rpg",
        "strategy",
    ]) {
        return vec![PostOp::Trim];
    }

    Vec::new()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pixel_genre_gets_chroma_and_trim() {
        let ops = recommended_ops("2d pixel art indie");
        assert_eq!(ops.len(), 2);
    }

    #[test]
    fn visual_novel_gets_magenta() {
        let ops = recommended_ops("visual novel");
        assert_eq!(ops.len(), 2);
        match &ops[0] {
            PostOp::ChromaKey { color, .. } => {
                assert_eq!(color.as_deref(), Some("#FF00FF"));
            }
            _ => panic!("expected chroma_key"),
        }
    }

    #[test]
    fn platformer_gets_trim_only() {
        let ops = recommended_ops("platformer");
        assert_eq!(ops.len(), 1);
        assert!(matches!(ops[0], PostOp::Trim));
    }

    #[test]
    fn casino_genre_gets_magenta_chroma_and_trim() {
        for g in [
            "casino slots",
            "roulette table",
            "crash game",
            "gambling ui",
        ] {
            let ops = recommended_ops(g);
            assert_eq!(ops.len(), 2, "{g}");
            match &ops[0] {
                PostOp::ChromaKey { color, .. } => {
                    assert_eq!(color.as_deref(), Some("#FF00FF"));
                }
                _ => panic!("expected chroma_key for {g}"),
            }
        }
    }

    #[test]
    fn unknown_genre_gets_nothing() {
        assert!(recommended_ops("underwater basket weaving").is_empty());
    }

    #[test]
    fn post_op_serializes_like_media_sidecar() {
        let op = PostOp::ChromaKey {
            color: Some("#00FF00".into()),
            tolerance: Some(40),
            despill: Some(true),
        };
        let v = serde_json::to_value(&op).unwrap();
        assert_eq!(v["op"], "chroma_key");
        assert_eq!(v["color"], "#00FF00");
        assert_eq!(v["tolerance"], 40);
        let back: PostOp = serde_json::from_value(v).unwrap();
        assert!(matches!(back, PostOp::ChromaKey { .. }));
    }
}
