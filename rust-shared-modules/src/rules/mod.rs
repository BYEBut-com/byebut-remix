//! Rule-as-data — alloy I3.3/I3.4 (cluster 18 "todo es dato
//! interpretable"), FASE 5a del ALLOY_MASTER_PLAN.
//!
//! Motor de reglas donde **reglas Y contexto son datos**: la condición
//! se evalúa sobre un `serde_json::Value` arbitrario (path dotted
//! `"user.plan"`), la política es un enum serializable, y la decisión
//! es otro dato — nada de `match` esparcido por el call-site.
//!
//! Piezas:
//!
//! - [`Condition`]: árbol de expresiones booleanas — `And`/`Or`/`Not`,
//!   `Eq`/`Ne`/`Gt`/`Gte`/`Lt`/`Lte` (numérico si ambos lados lo son,
//!   string si no), `Contains` (substring en strings / elemento en
//!   arrays), `Exists`, `Matches` (glob simple `*`/`?`, sin regex crate).
//! - [`Policy`]: decisión serializable — `Allow`, `Deny`, `Throttle`,
//!   `Log`, `Ask` (cada una puede llevar `reason`/`metadata` JSON).
//! - [`Rule`]: `{id, priority, when, then}` — priority mayor gana;
//!   empate → orden de declaración.
//! - [`RuleEngine`]: `evaluate(&Value) -> Decision` — first-match-wins
//!   por prioridad; `default_policy` si ninguna regla matchea.
//! - [`combine`]: composición de decisiones — `DenyOverrides`
//!   (default seguro: cualquier Deny gana), `AllowOverrides`,
//!   `First` (orden de evaluación).
//!
//! Relación con lo existente: `rust-sidecar::api::rules` /
//! `intelligence_engine` ya tiene un motor de reglas de DOMINIO
//! (campos tipados wellness/DPI). Este módulo es el genérico: contexto
//! JSON arbitrario → sirve para policies de agentes, gates de billing,
//! reglas de evolución (5b las emite como datos). No reemplaza al
//! dominio-específico; lo complementa.
//!
//! std-only + serde/serde_json (ya deps del workspace). Sin regex:
//! `Matches` implementa glob `*`/`?` a mano.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::cmp::Ordering;

/// Expresión booleana sobre el contexto JSON.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum Condition {
    /// Todas las sub-condiciones verdaderas.
    And { all: Vec<Condition> },
    /// Al menos una sub-condición verdadera.
    Or { any: Vec<Condition> },
    /// Negación.
    Not { cond: Box<Condition> },
    /// Campo == valor (JSON equality; números comparan como f64).
    Eq { field: String, value: Value },
    /// Campo != valor.
    Ne { field: String, value: Value },
    /// Comparación ordenada: numérica si ambos son número, si no string.
    Gt { field: String, value: Value },
    Gte { field: String, value: Value },
    Lt { field: String, value: Value },
    Lte { field: String, value: Value },
    /// `field` contiene `value`: substring si string, membership si array,
    /// substring del string serializado en otros tipos.
    Contains { field: String, value: Value },
    /// El path existe y no es null.
    Exists { field: String },
    /// Glob simple sobre string del campo: `*` (cualquier seq) y `?`
    /// (un char). Case-sensitive.
    Matches { field: String, pattern: String },
}

impl Condition {
    /// Evalúa la condición contra un contexto JSON arbitrario.
    /// Fail-closed: field ausente → comparación false (salvo bajo `Not`).
    pub fn eval(&self, ctx: &Value) -> bool {
        eval_condition(self, ctx)
    }
}

/// Política/decisión — serializable, comutable entre motores.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(tag = "policy", rename_all = "snake_case")]
pub enum Policy {
    #[default]
    Allow,
    Deny,
    /// Throttle con hint de espera en segundos (opcional).
    Throttle { retry_after_secs: Option<u64> },
    /// Permite pero registra (audit).
    Log,
    /// Requiere aprobación humana antes de proceder.
    Ask,
}

impl Policy {
    /// Severidad para composición: Deny > Ask > Throttle > Log > Allow.
    /// `None` = neutro (no decide).
    fn rank(&self) -> u8 {
        match self {
            Self::Allow => 0,
            Self::Log => 1,
            Self::Throttle { .. } => 2,
            Self::Ask => 3,
            Self::Deny => 4,
        }
    }
}

/// Regla declarativa: si `when` matchea el contexto → `then`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Rule {
    pub id: String,
    /// Mayor prioridad gana; empate → orden de declaración (estable).
    #[serde(default)]
    pub priority: i64,
    pub when: Condition,
    pub then: Policy,
}

/// Resultado de evaluar: la policy ganadora + qué regla la produjo.
#[derive(Debug, Clone, PartialEq)]
pub struct Decision {
    pub policy: Policy,
    /// `None` = la `default_policy` del engine (ninguna regla matcheó).
    pub matched_rule: Option<String>,
}

/// Modo de composición de decisiones de varios engines/reglasets.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CombineMode {
    /// Gana la de mayor severidad (Deny > Ask > Throttle > Log > Allow).
    DenyOverrides,
    /// Gana la de menor severidad (optimista — solo si todas permiten).
    AllowOverrides,
    /// Gana la primera de la lista (orden = precedencia del caller).
    First,
}

/// Combina varias `Decision` en una sola.
pub fn combine(decisions: &[Decision], mode: CombineMode) -> Decision {
    match mode {
        CombineMode::First => decisions
            .first()
            .cloned()
            .unwrap_or_else(|| Decision {
                policy: Policy::Allow,
                matched_rule: None,
            }),
        CombineMode::DenyOverrides | CombineMode::AllowOverrides => {
            let want_max = mode == CombineMode::DenyOverrides;
            decisions
                .iter()
                .cloned()
                .reduce(|acc, d| {
                    let take_d = if want_max {
                        d.policy.rank() > acc.policy.rank()
                    } else {
                        d.policy.rank() < acc.policy.rank()
                    };
                    if take_d {
                        d
                    } else {
                        acc
                    }
                })
                .unwrap_or_else(|| Decision {
                    policy: Policy::Allow,
                    matched_rule: None,
                })
        }
    }
}

/// Motor: evalúa reglas ordenadas por prioridad (desc) contra contexto.
#[derive(Debug, Clone, Default)]
pub struct RuleEngine {
    rules: Vec<Rule>,
    default_policy: Policy,
}

impl RuleEngine {
    pub fn new() -> Self {
        Self::default()
    }

    /// Builder: agrega regla (el orden de declaración desempata
    /// prioridades iguales — el primero declarado gana).
    pub fn with_rule(mut self, rule: Rule) -> Self {
        self.rules.push(rule);
        self
    }

    pub fn with_default_policy(mut self, policy: Policy) -> Self {
        self.default_policy = policy;
        self
    }

    pub fn rules(&self) -> &[Rule] {
        &self.rules
    }

    /// Evalúa: primera regla (por prioridad desc, luego orden de
    /// declaración) cuya `when` es verdadera. `O(n_rules)` por eval —
    /// los rulesets son chicos por diseño; si crecen, indexar por
    /// campo (futuro, no ahora).
    pub fn evaluate(&self, context: &Value) -> Decision {
        // Índices ordenados: priority desc, estable por posición.
        let mut order: Vec<usize> = (0..self.rules.len()).collect();
        order.sort_by(|&a, &b| {
            self.rules[b]
                .priority
                .cmp(&self.rules[a].priority)
                .then(Ordering::Equal) // sort_by es estable → desempate = índice asc
        });
        for i in order {
            let rule = &self.rules[i];
            if eval_condition(&rule.when, context) {
                return Decision {
                    policy: rule.then.clone(),
                    matched_rule: Some(rule.id.clone()),
                };
            }
        }
        Decision {
            policy: self.default_policy.clone(),
            matched_rule: None,
        }
    }
}

/// Acceso a campo por path dotted: `"user.plan"` → `ctx["user"]["plan"]`.
/// Convención: los keys JSON no usan `.`; un key real con punto no es
/// direccionable por path (documentado, no silencioso).
fn get_field<'a>(ctx: &'a Value, field: &str) -> Option<&'a Value> {
    let mut cur = ctx;
    for part in field.split('.') {
        cur = cur.get(part)?;
    }
    Some(cur)
}

/// Evalúa la condición. Fail-closed: field ausente → predicados de
/// comparación false, `Exists` false, `Not(Exists)` true (lógico).
fn eval_condition(cond: &Condition, ctx: &Value) -> bool {
    match cond {
        Condition::And { all } => all.iter().all(|c| eval_condition(c, ctx)),
        Condition::Or { any } => any.iter().any(|c| eval_condition(c, ctx)),
        Condition::Not { cond } => !eval_condition(cond, ctx),
        Condition::Exists { field } => get_field(ctx, field).is_some_and(|v| !v.is_null()),
        Condition::Eq { field, value } => {
            get_field(ctx, field).is_some_and(|v| json_eq(v, value))
        }
        Condition::Ne { field, value } => {
            get_field(ctx, field).is_some_and(|v| !json_eq(v, value))
        }
        Condition::Gt { field, value } => cmp_field(ctx, field, value, |o| o == Ordering::Greater),
        Condition::Gte { field, value } => cmp_field(ctx, field, value, |o| o != Ordering::Less),
        Condition::Lt { field, value } => cmp_field(ctx, field, value, |o| o == Ordering::Less),
        Condition::Lte { field, value } => cmp_field(ctx, field, value, |o| o != Ordering::Greater),
        Condition::Contains { field, value } => contains_field(ctx, field, value),
        Condition::Matches { field, pattern } => {
            get_field(ctx, field)
                .and_then(|v| v.as_str())
                .is_some_and(|s| glob_match(pattern, s))
        }
    }
}

/// JSON equality: números comparan como f64 (1 == 1.0), el resto estricto.
fn json_eq(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            x.as_f64() == y.as_f64()
        }
        _ => a == b,
    }
}

/// Comparación ordenada: numérica si ambos son número; si no, string vs
/// string (serializa números/bool a su repr para comparar con strings).
fn field_as_ordered(v: &Value) -> Option<std::borrow::Cow<'_, str>> {
    match v {
        Value::Number(_) | Value::String(_) | Value::Bool(_) => {
            Some(std::borrow::Cow::Owned(v.to_string()))
        }
        _ => None,
    }
}

fn cmp_field(
    ctx: &Value,
    field: &str,
    expected: &Value,
    pred: impl Fn(Ordering) -> bool,
) -> bool {
    let (Some(fv), Some(ev)) = (get_field(ctx, field), field_as_ordered(expected)) else {
        return false;
    };
    // Numérico si AMBOS son número.
    if let (Some(a), Some(b)) = (fv.as_f64(), expected.as_f64()) {
        return pred(a.partial_cmp(&b).unwrap_or(Ordering::Equal));
    }
    let Some(av) = field_as_ordered(fv) else {
        return false;
    };
    pred(av.as_ref().cmp(ev.as_ref()))
}

fn contains_field(ctx: &Value, field: &str, needle: &Value) -> bool {
    let Some(fv) = get_field(ctx, field) else {
        return false;
    };
    match (fv, needle) {
        (Value::String(hay), Value::String(ndl)) => hay.contains(ndl.as_str()),
        (Value::Array(arr), n) => arr.iter().any(|item| json_eq(item, n)),
        (Value::String(hay), n) => hay.contains(&n.to_string()),
        _ => false,
    }
}

/// Glob `*`/`?` sobre strings — DP iterativo, sin recursión.
/// `*` matchea cualquier secuencia (incl. vacía), `?` un solo char.
fn glob_match(pattern: &str, text: &str) -> bool {
    let p: Vec<char> = pattern.chars().collect();
    let t: Vec<char> = text.chars().collect();
    // dp[i][j] = pattern[..i] matchea text[..j]
    let mut dp = vec![vec![false; t.len() + 1]; p.len() + 1];
    dp[0][0] = true;
    for i in 1..=p.len() {
        if p[i - 1] == '*' {
            dp[i][0] = dp[i - 1][0];
        }
    }
    for i in 1..=p.len() {
        for j in 1..=t.len() {
            dp[i][j] = match p[i - 1] {
                '*' => dp[i - 1][j] || dp[i][j - 1],
                '?' => dp[i - 1][j - 1],
                c => dp[i - 1][j - 1] && c == t[j - 1],
            };
        }
    }
    dp[p.len()][t.len()]
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn ctx() -> Value {
        json!({
            "user": {"plan": "premium", "age": 30, "tags": ["beta", "vip"]},
            "request": {"path": "/api/v1/billing/charge", "method": "POST"},
            "score": 0.87,
            "disabled": false
        })
    }

    fn rule(id: &str, prio: i64, when: Condition, then: Policy) -> Rule {
        Rule {
            id: id.into(),
            priority: prio,
            when,
            then,
        }
    }

    #[test]
    fn eq_and_nested_path() {
        let engine = RuleEngine::new().with_rule(rule(
            "premium-only",
            10,
            Condition::Eq {
                field: "user.plan".into(),
                value: json!("premium"),
            },
            Policy::Allow,
        ));
        let d = engine.evaluate(&ctx());
        assert_eq!(d.policy, Policy::Allow);
        assert_eq!(d.matched_rule.as_deref(), Some("premium-only"));
    }

    #[test]
    fn priority_beats_declaration_order() {
        let engine = RuleEngine::new()
            .with_rule(rule(
                "low-prio-deny",
                1,
                Condition::Exists {
                    field: "user".into(),
                },
                Policy::Deny,
            ))
            .with_rule(rule(
                "high-prio-allow",
                100,
                Condition::Eq {
                    field: "user.plan".into(),
                    value: json!("premium"),
                },
                Policy::Allow,
            ));
        let d = engine.evaluate(&ctx());
        assert_eq!(d.policy, Policy::Allow);
        assert_eq!(d.matched_rule.as_deref(), Some("high-prio-allow"));
    }

    #[test]
    fn default_policy_when_no_match() {
        let engine = RuleEngine::new()
            .with_default_policy(Policy::Deny)
            .with_rule(rule(
                "never",
                1,
                Condition::Eq {
                    field: "nope".into(),
                    value: json!(1),
                },
                Policy::Allow,
            ));
        let d = engine.evaluate(&ctx());
        assert_eq!(d.policy, Policy::Deny);
        assert_eq!(d.matched_rule, None);
    }

    #[test]
    fn numeric_comparison_and_bool() {
        let engine = RuleEngine::new().with_rule(rule(
            "adult-high-score",
            5,
            Condition::And {
                all: vec![
                    Condition::Gt {
                        field: "user.age".into(),
                        value: json!(18),
                    },
                    Condition::Gte {
                        field: "score".into(),
                        value: json!(0.8),
                    },
                    Condition::Eq {
                        field: "disabled".into(),
                        value: json!(false),
                    },
                ],
            },
            Policy::Log,
        ));
        assert_eq!(engine.evaluate(&ctx()).policy, Policy::Log);
    }

    #[test]
    fn contains_string_array_and_glob() {
        let engine = RuleEngine::new()
            .with_rule(rule(
                "vip-glob",
                1,
                Condition::And {
                    all: vec![
                        Condition::Contains {
                            field: "user.tags".into(),
                            value: json!("vip"),
                        },
                        Condition::Matches {
                            field: "request.path".into(),
                            pattern: "/api/v1/billing/*".into(),
                        },
                    ],
                },
                Policy::Ask,
            ));
        assert_eq!(engine.evaluate(&ctx()).policy, Policy::Ask);
    }

    #[test]
    fn not_and_missing_field() {
        let engine = RuleEngine::new().with_rule(rule(
            "no-kyc",
            1,
            Condition::Not {
                cond: Box::new(Condition::Exists {
                    field: "user.kyc_level".into(),
                }),
            },
            Policy::Throttle {
                retry_after_secs: Some(30),
            },
        ));
        let d = engine.evaluate(&ctx());
        assert_eq!(
            d.policy,
            Policy::Throttle {
                retry_after_secs: Some(30)
            }
        );
    }

    #[test]
    fn combine_deny_overrides() {
        let allow = Decision {
            policy: Policy::Allow,
            matched_rule: Some("a".into()),
        };
        let deny = Decision {
            policy: Policy::Deny,
            matched_rule: Some("b".into()),
        };
        let d = combine(&[allow.clone(), deny.clone()], CombineMode::DenyOverrides);
        assert_eq!(d.policy, Policy::Deny);
        let d = combine(&[allow.clone(), deny], CombineMode::AllowOverrides);
        assert_eq!(d.policy, Policy::Allow);
        let d = combine(&[allow, Decision {
            policy: Policy::Ask,
            matched_rule: None,
        }], CombineMode::First);
        assert_eq!(d.policy, Policy::Allow); // first gana
    }

    #[test]
    fn rules_serialize_as_data() {
        // Regla ↔ JSON roundtrip: el formato ES el contrato (5b la emite).
        let r = rule(
            "r1",
            7,
            Condition::Or {
                any: vec![
                    Condition::Eq {
                        field: "a.b".into(),
                        value: json!(1),
                    },
                    Condition::Exists {
                        field: "c".into(),
                    },
                ],
            },
            Policy::Deny,
        );
        let j = serde_json::to_string(&r).unwrap();
        let back: Rule = serde_json::from_str(&j).unwrap();
        assert_eq!(r, back);
        assert!(j.contains("\"op\":\"or\""));
    }

    #[test]
    fn glob_edge_cases() {
        assert!(glob_match("*.rs", "main.rs"));
        assert!(glob_match("a?c", "abc"));
        assert!(!glob_match("a?c", "ac"));
        assert!(glob_match("*", "anything"));
        assert!(glob_match("", ""));
        assert!(!glob_match("", "x"));
        assert!(glob_match("a*b*c", "aXbYc"));
    }
}
