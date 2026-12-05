//! Baccarat (punto y banca) — el juego de cartas clásico de los casinos.
//!
//! Shoe de 8 mazos (416 cartas) barajado con Fisher-Yates sobre el
//! `ChaCha20Rng` del round (mismo stream commit-reveal que el resto del
//! catálogo — NUNCA `thread_rng` para resultados). Reparto estándar:
//! Player 2 cartas, Banker 2 cartas; si no hay natural (8-9) se aplican
//! las reglas oficiales de tercera carta (player saca con 0-5, banker
//! según tabla completa según el valor de la tercera del player).
//!
//! Valores de carta: A=1, 2-9 face, 10/J/Q/K=0. Total = suma mod 10.
//!
//! Apuestas (todas opcionales, se evalúan independientemente):
//! - `player`     paga 1:1   → retorna 2×amount (stake incluido)
//! - `banker`     paga 0.95:1 → amount + floor(amount*95/100), math entera
//! - `tie`        paga 8:1   → retorna 9×amount
//! - `player_pair`/`banker_pair` (side) pagan 11:1 si las dos cartas
//!   iniciales de esa mano son del mismo rank → 12×amount
//!
//! Determinismo total: mismo (server_seed, client_seed, nonce, bets) →
//! mismo shoe, mismas cartas, mismos payouts. `/verify` reproduce todo.

use rand::Rng;
use rand_chacha::ChaCha20Rng;
use serde::{Deserialize, Serialize};
use std::fmt;

/// Mazos por shoe (baccarat estándar de casino: 8).
pub const DECKS: usize = 8;
/// Cartas por mazo.
pub const CARDS_PER_DECK: usize = 52;
/// Tamaño del shoe.
pub const SHOE_SIZE: usize = DECKS * CARDS_PER_DECK; // 416

/// Suits canónicos (orden de construcción del shoe).
const SUIT_CHARS: [char; 4] = ['S', 'H', 'D', 'C'];

/// Una carta del shoe. `rank` 1=A, 11=J, 12=Q, 13=K; `suit` 0..=3
/// (índice en SUIT_CHARS). Solo el rank define el valor baccarat y los
/// pairs — el suit es metadata de display/auditoría.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Card {
    pub rank: u8,
    pub suit: u8,
}

impl Card {
    pub fn new(rank: u8, suit: u8) -> Self {
        Self { rank, suit }
    }

    /// Valor baccarat de la carta: A=1, 2-9 face, 10/J/Q/K=0.
    pub fn value(&self) -> u8 {
        match self.rank {
            1 => 1,
            2..=9 => self.rank,
            _ => 0,
        }
    }

    /// Representación corta "AS", "10H", "KC" para el frontend.
    pub fn as_str(&self) -> String {
        let rank = match self.rank {
            1 => "A".to_string(),
            11 => "J".to_string(),
            12 => "Q".to_string(),
            13 => "K".to_string(),
            r => r.to_string(),
        };
        let suit = SUIT_CHARS.get(self.suit as usize).copied().unwrap_or('?');
        format!("{rank}{suit}")
    }
}

impl fmt::Display for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.as_str())
    }
}

impl Serialize for Card {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.as_str())
    }
}

/// Kinds de apuesta baccarat.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BaccaratBetKind {
    Player,
    Banker,
    Tie,
    /// Side bet: las 2 cartas iniciales del Player son mismo rank. 11:1.
    PlayerPair,
    /// Side bet: las 2 cartas iniciales del Banker son mismo rank. 11:1.
    BankerPair,
}

/// Una apuesta colocada: `{kind:"player", amount:100}`.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct BaccaratBet {
    pub kind: BaccaratBetKind,
    /// Monto apostado (unidades del integrador).
    pub amount: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum BaccaratWinner {
    Player,
    Banker,
    Tie,
}

#[derive(Debug, Clone, Serialize)]
pub struct BaccaratBetResult {
    pub kind: BaccaratBetKind,
    pub amount: u64,
    /// true si la apuesta ganó (hubo profit).
    pub won: bool,
    /// true si la apuesta empujó (stake devuelto sin profit ni pérdida).
    /// En baccarat estándar, player/banker bets hacen push en tie.
    #[serde(default)]
    pub push: bool,
    /// Total retornado (incluye stake). En push = amount; en win > amount;
    /// en lose = 0.
    pub payout: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct BaccaratRound {
    /// Cartas del Player en orden de reparto (2 o 3).
    pub player_cards: Vec<Card>,
    /// Cartas del Banker en orden de reparto (2 o 3).
    pub banker_cards: Vec<Card>,
    /// Totales finales mod 10.
    pub player_total: u8,
    pub banker_total: u8,
    /// true si hubo natural (alguna mano inicial 8-9) → no hubo 3ras cartas.
    pub natural: bool,
    pub winner: BaccaratWinner,
    pub bets: Vec<BaccaratBetResult>,
    /// Suma total apostada (saturante).
    pub total_bet: u64,
    /// Suma total retornada (saturante).
    pub total_return: u64,
}

/// Construye el shoe canónico (8×52, orden fijo deck→suit→rank) y lo
/// baraja con Fisher-Yates sobre el stream del round. Determinista:
/// mismo RNG → mismo orden. Consume 415 u64 del stream (i = 415..=1).
pub fn build_shoe(rng: &mut ChaCha20Rng) -> Vec<Card> {
    let mut shoe = Vec::with_capacity(SHOE_SIZE);
    for _ in 0..DECKS {
        for suit in 0..4u8 {
            for rank in 1..=13u8 {
                shoe.push(Card::new(rank, suit));
            }
        }
    }
    debug_assert_eq!(shoe.len(), SHOE_SIZE);
    // Fisher-Yates descendente: j ∈ [0, i] vía gen_range (muestreo
    // uniforme sin sesgo de módulo). Mismo RNG → mismo shuffle.
    for i in (1..shoe.len()).rev() {
        let j = rng.gen_range(0..=(i as u64)) as usize;
        shoe.swap(i, j);
    }
    shoe
}

/// Valor de una mano: suma de valores mod 10.
pub fn hand_value(cards: &[Card]) -> u8 {
    cards.iter().fold(0u8, |acc, c| (acc + c.value()) % 10)
}

/// Regla del Player: saca tercera carta con total 0-5, se planta con 6-7.
/// (Naturales 8-9 nunca llegan acá — la ronda termina antes.)
pub fn player_draws(total: u8) -> bool {
    total <= 5
}

/// Regla del Banker (tabla oficial completa). `player_third` = valor
/// (0-9) de la tercera carta del Player, o None si el Player se plantó.
/// El Banker solo llega acá con total ≤ 7 (naturales ya resolvieron).
pub fn banker_draws(bank_total: u8, player_third: Option<u8>) -> bool {
    match player_third {
        // Player se plantó (6-7): banker saca solo con 0-5.
        None => bank_total <= 5,
        Some(v) => match bank_total {
            0..=2 => true, // siempre saca
            3 => v != 8,   // no saca si player third = 8
            4 => (2..=7).contains(&v),
            5 => (4..=8).contains(&v),
            6 => v == 6 || v == 7,
            _ => false, // 7+ se planta (8-9 no llegan acá)
        },
    }
}

/// Retorno total (stake incluido) si la apuesta gana, en matemática
/// entera sin floats. Banker 0.95:1 → amount + floor(amount*95/100).
/// u128 intermedio + saturación a u64 — nunca wrappea.
pub fn win_payout(kind: BaccaratBetKind, amount: u64) -> u64 {
    let total = match kind {
        BaccaratBetKind::Player => amount as u128 * 2,
        BaccaratBetKind::Banker => amount as u128 + (amount as u128 * 95) / 100,
        BaccaratBetKind::Tie => amount as u128 * 9,
        BaccaratBetKind::PlayerPair | BaccaratBetKind::BankerPair => amount as u128 * 12,
    };
    u64::try_from(total).unwrap_or(u64::MAX)
}

/// Juega una ronda completa: baraja shoe, reparte y evalúa apuestas.
/// Determinista — mismo RNG + mismos bets → mismo resultado.
pub fn play(rng: &mut ChaCha20Rng, bets: &[BaccaratBet]) -> BaccaratRound {
    let mut shoe = build_shoe(rng);
    deal(&mut shoe, bets)
}

/// Reparte sobre un shoe ya barajado (pop desde el final — el shuffle lo
/// dejó en orden uniforme). Separado de `play` para testear reglas de
/// tercera carta con shoes rigged en tests.
fn deal(shoe: &mut Vec<Card>, bets: &[BaccaratBet]) -> BaccaratRound {
    let mut draw = || shoe.pop().expect("shoe exhausted");

    // Orden de reparto real del casino: P1, B1, P2, B2.
    let p1 = draw();
    let b1 = draw();
    let p2 = draw();
    let b2 = draw();
    let mut player_cards = vec![p1, p2];
    let mut banker_cards = vec![b1, b2];

    let mut player_total = hand_value(&player_cards);
    let mut banker_total = hand_value(&banker_cards);
    let natural = player_total >= 8 || banker_total >= 8;

    // Terceras cartas (reglas oficiales). Orden de consumo: player
    // third primero, banker third después — aunque el banker pueda
    // decidir sin la third del player, el pop del player ya ocurrió.
    if !natural {
        let player_third_value = if player_draws(player_total) {
            let c = draw();
            player_cards.push(c);
            player_total = hand_value(&player_cards);
            Some(c.value())
        } else {
            None
        };
        if banker_draws(banker_total, player_third_value) {
            banker_cards.push(draw());
            banker_total = hand_value(&banker_cards);
        }
    }

    let winner = if player_total > banker_total {
        BaccaratWinner::Player
    } else if banker_total > player_total {
        BaccaratWinner::Banker
    } else {
        BaccaratWinner::Tie
    };

    // Player/Banker pair: las 2 primeras cartas del mismo rank.
    let player_pair = player_cards[0].rank == player_cards[1].rank;
    let banker_pair = banker_cards[0].rank == banker_cards[1].rank;

    let mut results = Vec::with_capacity(bets.len());
    let mut total_bet = 0u64;
    let mut total_return = 0u64;
    for b in bets {
        total_bet = total_bet.saturating_add(b.amount);
        // (won, push, payout): player/banker hacen push (stake back) en
        // tie — regla estándar del juego, no una pérdida.
        let (won, push, payout) = match b.kind {
            BaccaratBetKind::Player => match winner {
                BaccaratWinner::Player => (true, false, win_payout(b.kind, b.amount)),
                BaccaratWinner::Tie => (false, true, b.amount),
                _ => (false, false, 0),
            },
            BaccaratBetKind::Banker => match winner {
                BaccaratWinner::Banker => (true, false, win_payout(b.kind, b.amount)),
                BaccaratWinner::Tie => (false, true, b.amount),
                _ => (false, false, 0),
            },
            BaccaratBetKind::Tie => match winner {
                BaccaratWinner::Tie => (true, false, win_payout(b.kind, b.amount)),
                _ => (false, false, 0),
            },
            BaccaratBetKind::PlayerPair => {
                if player_pair {
                    (true, false, win_payout(b.kind, b.amount))
                } else {
                    (false, false, 0)
                }
            }
            BaccaratBetKind::BankerPair => {
                if banker_pair {
                    (true, false, win_payout(b.kind, b.amount))
                } else {
                    (false, false, 0)
                }
            }
        };
        total_return = total_return.saturating_add(payout);
        results.push(BaccaratBetResult {
            kind: b.kind,
            amount: b.amount,
            won,
            push,
            payout,
        });
    }

    BaccaratRound {
        player_cards,
        banker_cards,
        player_total,
        banker_total,
        natural,
        winner,
        bets: results,
        total_bet,
        total_return,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::casino::rng::game_rng;

    fn c(rank: u8, suit: u8) -> Card {
        Card::new(rank, suit)
    }

    /// Shoe rigged para `deal` (pop desde el final): `seq` = cartas en
    /// orden de reparto p1,b1,p2,b2,... → la última del vec es la 1ra.
    fn rigged_shoe(seq: &[Card]) -> Vec<Card> {
        let mut v = vec![c(2, 0); SHOE_SIZE];
        for (i, card) in seq.iter().enumerate() {
            v[SHOE_SIZE - 1 - i] = *card;
        }
        v
    }

    fn bet(kind: BaccaratBetKind, amount: u64) -> BaccaratBet {
        BaccaratBet { kind, amount }
    }

    #[test]
    fn card_values_baccarat() {
        assert_eq!(c(1, 0).value(), 1); // A = 1
        assert_eq!(c(5, 0).value(), 5);
        assert_eq!(c(9, 0).value(), 9);
        assert_eq!(c(10, 0).value(), 0); // 10/J/Q/K = 0
        assert_eq!(c(13, 0).value(), 0);
    }

    #[test]
    fn hand_value_mod10() {
        assert_eq!(hand_value(&[c(13, 0), c(7, 1)]), 7); // K+7
        assert_eq!(hand_value(&[c(1, 0), c(9, 1)]), 0); // A+9=10→0
        assert_eq!(hand_value(&[c(9, 0), c(9, 1)]), 8); // natural
    }

    #[test]
    fn card_serializes_as_string() {
        assert_eq!(
            serde_json::to_value(c(1, 0)).unwrap(),
            serde_json::json!("AS")
        );
        assert_eq!(
            serde_json::to_value(c(10, 2)).unwrap(),
            serde_json::json!("10D")
        );
        assert_eq!(
            serde_json::to_value(c(13, 3)).unwrap(),
            serde_json::json!("KC")
        );
    }

    #[test]
    fn shoe_has_416_cards_8_of_each() {
        let mut rng = game_rng(b"s", "c", 0);
        let shoe = build_shoe(&mut rng);
        assert_eq!(shoe.len(), SHOE_SIZE);
        assert_eq!(SHOE_SIZE, 416);
        let mut counts = std::collections::HashMap::new();
        for card in &shoe {
            *counts.entry((card.rank, card.suit)).or_insert(0u32) += 1;
        }
        assert_eq!(counts.len(), 52);
        assert!(counts.values().all(|&n| n == 8));
    }

    #[test]
    fn shoe_shuffle_is_deterministic() {
        let mut r1 = game_rng(b"srv", "cli", 42);
        let mut r2 = game_rng(b"srv", "cli", 42);
        assert_eq!(build_shoe(&mut r1), build_shoe(&mut r2));
    }

    #[test]
    fn player_draws_on_0_to_5_stands_6_7() {
        for t in 0..=5u8 {
            assert!(player_draws(t));
        }
        for t in 6..=9u8 {
            assert!(!player_draws(t));
        }
    }

    #[test]
    fn banker_table_when_player_stands() {
        for t in 0..=5u8 {
            assert!(banker_draws(t, None));
        }
        for t in 6..=9u8 {
            assert!(!banker_draws(t, None));
        }
    }

    #[test]
    fn banker_table_official_full() {
        for v in 0..=9u8 {
            assert!(banker_draws(0, Some(v)));
            assert!(banker_draws(2, Some(v)));
        }
        assert!(!banker_draws(3, Some(8)));
        for v in [0u8, 1, 2, 3, 4, 5, 6, 7, 9] {
            assert!(banker_draws(3, Some(v)), "bank3 vs {v}");
        }
        for v in 2..=7u8 {
            assert!(banker_draws(4, Some(v)));
        }
        for v in [0u8, 1, 8, 9] {
            assert!(!banker_draws(4, Some(v)), "bank4 vs {v}");
        }
        for v in 4..=8u8 {
            assert!(banker_draws(5, Some(v)));
        }
        for v in [0u8, 1, 2, 3, 9] {
            assert!(!banker_draws(5, Some(v)), "bank5 vs {v}");
        }
        assert!(banker_draws(6, Some(6)));
        assert!(banker_draws(6, Some(7)));
        for v in [0u8, 1, 2, 3, 4, 5, 8, 9] {
            assert!(!banker_draws(6, Some(v)), "bank6 vs {v}");
        }
        for v in 0..=9u8 {
            assert!(!banker_draws(7, Some(v)));
        }
    }

    #[test]
    fn deal_player_draws_banker_stands_on_third_value() {
        // Player 2+3=5 → saca (third=9 → player 14→4).
        // Banker K+4=4; banker_draws(4, Some(9)) → 9∉2..=7 → planta.
        // Resultado 4-4 tie.
        let mut shoe = rigged_shoe(&[
            c(2, 0),  // p1
            c(13, 0), // b1 = K = 0
            c(3, 1),  // p2 → player 5
            c(4, 1),  // b2 → banker 4
            c(9, 2),  // p3 → player 14 mod10 = 4
        ]);
        let r = deal(&mut shoe, &[]);
        assert_eq!(r.player_cards.len(), 3);
        assert_eq!(r.banker_cards.len(), 2);
        assert_eq!(r.player_total, 4);
        assert_eq!(r.banker_total, 4);
        assert_eq!(r.winner, BaccaratWinner::Tie);
        assert!(!r.natural);
    }

    #[test]
    fn deal_banker_draws_third_when_table_requires() {
        // Player A+K=1 → saca third=4 → player 5, third value 4.
        // Banker 2+A=3 → banker_draws(3, Some(4)) → 4≠8 → saca.
        // Banker third=9 → banker 3+9=12→2. Player 5 > 2 → player gana.
        let mut shoe = rigged_shoe(&[
            c(1, 0),  // p1 = A
            c(2, 0),  // b1 = 2
            c(13, 1), // p2 = K = 0 → player 1
            c(1, 1),  // b2 = A → banker 3
            c(4, 2),  // p3 = 4 → player 5
            c(9, 3),  // b3 = 9 → banker 12→2
        ]);
        let r = deal(&mut shoe, &[]);
        assert_eq!(r.player_cards.len(), 3);
        assert_eq!(r.banker_cards.len(), 3);
        assert_eq!(r.player_total, 5);
        assert_eq!(r.banker_total, 2);
        assert_eq!(r.winner, BaccaratWinner::Player);
    }

    #[test]
    fn deal_natural_no_third_cards() {
        // Player 9+9=8 natural; banker K+Q=0.
        let mut shoe = rigged_shoe(&[
            c(9, 0),  // p1
            c(13, 0), // b1 = K
            c(9, 1),  // p2 → player 8
            c(12, 1), // b2 = Q → banker 0
            c(5, 2),  // spare: no debe consumirse
        ]);
        let r = deal(&mut shoe, &[]);
        assert!(r.natural);
        assert_eq!(r.player_cards.len(), 2);
        assert_eq!(r.banker_cards.len(), 2);
        assert_eq!(r.player_total, 8);
        assert_eq!(r.winner, BaccaratWinner::Player);
    }

    #[test]
    fn banker_stands_when_player_draws_and_bank_6_7() {
        // Player 3+3=6 → NO saca (stands 6-7). Banker 2+5=7 →
        // banker_draws(7, None) → false. Manos 6 vs 7, banker gana.
        let mut shoe = rigged_shoe(&[
            c(3, 0), // p1
            c(2, 0), // b1
            c(3, 1), // p2 → player 6
            c(5, 1), // b2 → banker 7
            c(9, 2), // spare
        ]);
        let r = deal(&mut shoe, &[]);
        assert_eq!(r.player_cards.len(), 2);
        assert_eq!(r.banker_cards.len(), 2);
        assert_eq!(r.player_total, 6);
        assert_eq!(r.banker_total, 7);
        assert_eq!(r.winner, BaccaratWinner::Banker);
    }

    #[test]
    fn win_payouts_correct() {
        assert_eq!(win_payout(BaccaratBetKind::Player, 100), 200); // 1:1
        assert_eq!(win_payout(BaccaratBetKind::Banker, 100), 195); // 0.95:1
        assert_eq!(win_payout(BaccaratBetKind::Banker, 20), 39); // 20+19
        assert_eq!(win_payout(BaccaratBetKind::Banker, 1), 1); // floor
        assert_eq!(win_payout(BaccaratBetKind::Tie, 10), 90); // 8:1
        assert_eq!(win_payout(BaccaratBetKind::PlayerPair, 10), 120); // 11:1
        assert_eq!(win_payout(BaccaratBetKind::BankerPair, 10), 120);
    }

    #[test]
    fn banker_win_pays_095() {
        // Natural banker 8 vs player 0.
        let mut shoe = rigged_shoe(&[
            c(13, 0), // p1 K = 0
            c(5, 0),  // b1 = 5
            c(13, 1), // p2 K → player 0
            c(3, 1),  // b2 = 3 → banker 8 natural
        ]);
        let bets = [bet(BaccaratBetKind::Banker, 100)];
        let r = deal(&mut shoe, &bets);
        assert_eq!(r.winner, BaccaratWinner::Banker);
        assert!(r.natural);
        assert_eq!(r.bets[0].payout, 195);
        assert_eq!(r.total_return, 195);
    }

    #[test]
    fn player_win_pays_2x() {
        // Player natural 9 vs banker 5.
        let mut shoe = rigged_shoe(&[
            c(4, 0),  // p1
            c(5, 0),  // b1
            c(5, 1),  // p2 → player 9
            c(12, 1), // b2 = Q = 0 → banker 5... wait banker 5+Q(0)=5
        ]);
        // player 9 natural, banker 5 → player gana. banker bet pierde,
        // player bet paga 2×.
        let bets = [
            bet(BaccaratBetKind::Player, 100),
            bet(BaccaratBetKind::Banker, 100),
            bet(BaccaratBetKind::Tie, 10),
        ];
        let r = deal(&mut shoe, &bets);
        assert_eq!(r.winner, BaccaratWinner::Player);
        assert!(r.natural);
        assert_eq!(r.bets[0].payout, 200);
        assert_eq!(r.bets[1].payout, 0);
        assert_eq!(r.bets[2].payout, 0);
        assert_eq!(r.total_bet, 210);
        assert_eq!(r.total_return, 200);
    }

    #[test]
    fn tie_pushes_main_bets_and_pays_tie_bet() {
        // 7-7 sin natural: P 4+3=7, B 5+2=7 → ambos plantan.
        let mut shoe = rigged_shoe(&[
            c(4, 0), // p1
            c(5, 0), // b1
            c(3, 1), // p2 → player 7
            c(2, 1), // b2 → banker 7
        ]);
        let bets = [
            bet(BaccaratBetKind::Player, 100),
            bet(BaccaratBetKind::Banker, 100),
            bet(BaccaratBetKind::Tie, 10),
        ];
        let r = deal(&mut shoe, &bets);
        assert_eq!(r.winner, BaccaratWinner::Tie);
        assert_eq!(r.bets[0].payout, 100); // push
        assert!(r.bets[0].push);
        assert!(!r.bets[0].won);
        assert_eq!(r.bets[1].payout, 100); // push
        assert!(r.bets[1].push);
        assert_eq!(r.bets[2].payout, 90); // 9×10
        assert!(r.bets[2].won);
        assert_eq!(r.total_bet, 210);
        assert_eq!(r.total_return, 290);
    }

    #[test]
    fn pair_side_bets() {
        // Player pair K+K; banker no pair (9 vs 8).
        // Player K+K=0 → saca third=5 → player 5. Banker 9+8=17→7,
        // banker_draws(7, _) → planta. Banker 7 > 5 → banker gana.
        let mut shoe = rigged_shoe(&[
            c(13, 0), // p1 K
            c(9, 0),  // b1 = 9
            c(13, 1), // p2 K → pair!
            c(8, 1),  // b2 = 8 → banker 17→7
            c(5, 2),  // p3 = 5 → player 5
        ]);
        let bets = [
            bet(BaccaratBetKind::PlayerPair, 10),
            bet(BaccaratBetKind::BankerPair, 10),
            bet(BaccaratBetKind::Banker, 10),
        ];
        let r = deal(&mut shoe, &bets);
        assert_eq!(r.winner, BaccaratWinner::Banker);
        assert_eq!(r.bets[0].payout, 120); // pair paga 12×10
        assert!(r.bets[0].won);
        assert_eq!(r.bets[1].payout, 0);
        assert_eq!(r.bets[2].payout, win_payout(BaccaratBetKind::Banker, 10));
    }

    #[test]
    fn play_is_deterministic() {
        let bets = [
            bet(BaccaratBetKind::Player, 100),
            bet(BaccaratBetKind::Tie, 5),
        ];
        let mut r1 = game_rng(b"s", "c", 7);
        let mut r2 = game_rng(b"s", "c", 7);
        let a = play(&mut r1, &bets);
        let b = play(&mut r2, &bets);
        assert_eq!(a.player_cards, b.player_cards);
        assert_eq!(a.banker_cards, b.banker_cards);
        assert_eq!(a.winner, b.winner);
        assert_eq!(a.total_return, b.total_return);
    }

    #[test]
    fn different_nonce_different_shoe() {
        let bets = [bet(BaccaratBetKind::Player, 10)];
        let mut r1 = game_rng(b"s", "c", 1);
        let mut r2 = game_rng(b"s", "c", 2);
        assert_ne!(
            play(&mut r1, &bets).player_cards,
            play(&mut r2, &bets).player_cards
        );
    }

    #[test]
    fn verify_reproduces_identical_round() {
        let bets = [
            bet(BaccaratBetKind::Banker, 250),
            bet(BaccaratBetKind::PlayerPair, 10),
        ];
        let server = [9u8; 32];
        let mut prng = game_rng(&server, "player-1", 42);
        let played = play(&mut prng, &bets);

        let mut vrng = game_rng(&server, "player-1", 42);
        let verified = play(&mut vrng, &bets);

        assert_eq!(played.player_cards, verified.player_cards);
        assert_eq!(played.banker_cards, verified.banker_cards);
        assert_eq!(played.player_total, verified.player_total);
        assert_eq!(played.banker_total, verified.banker_total);
        assert_eq!(played.winner, verified.winner);
        assert_eq!(played.natural, verified.natural);
        assert_eq!(played.total_bet, verified.total_bet);
        assert_eq!(played.total_return, verified.total_return);
        for (a, b) in played.bets.iter().zip(verified.bets.iter()) {
            assert_eq!(a.won, b.won);
            assert_eq!(a.payout, b.payout);
            assert_eq!(a.push, b.push);
        }
    }

    #[test]
    fn totals_always_mod10_and_cards_valid() {
        let bets = [bet(BaccaratBetKind::Player, 1)];
        let mut rng = game_rng(b"s", "c", 0);
        for _ in 0..200 {
            let r = play(&mut rng, &bets);
            assert!(r.player_total <= 9 && r.banker_total <= 9);
            for card in r.player_cards.iter().chain(r.banker_cards.iter()) {
                assert!((1..=13).contains(&card.rank));
                assert!(card.suit < 4);
            }
            assert!((2..=3).contains(&r.player_cards.len()));
            assert!((2..=3).contains(&r.banker_cards.len()));
        }
    }

    #[test]
    fn empty_bets_still_plays_round() {
        let mut rng = game_rng(b"s", "c", 0);
        let r = play(&mut rng, &[]);
        assert!(r.player_cards.len() >= 2);
        assert_eq!(r.total_bet, 0);
        assert_eq!(r.total_return, 0);
    }
}
