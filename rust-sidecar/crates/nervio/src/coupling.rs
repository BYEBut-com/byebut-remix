use crate::commitment::paths_overlap;
use crate::config::NervioConfig;
use crate::graph::{Graph, Node, Status};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Coupling {
    Independent,
    Coupled,
}

#[derive(Debug, Clone)]
pub struct CouplingReport {
    pub coupling: Coupling,
    pub reasons: Vec<String>,
    pub clusters: Vec<Vec<String>>,
}

/// Classify whether the current open work can run in parallel.
pub fn classify(graph: &Graph, cfg: &NervioConfig) -> CouplingReport {
    let open: Vec<&Node> = graph
        .nodes
        .iter()
        .filter(|n| matches!(n.status, Status::Open | Status::Claimed | Status::Doing))
        .collect();

    if open.len() <= 1 {
        return CouplingReport {
            coupling: Coupling::Independent,
            reasons: vec!["at most one live node".into()],
            clusters: open.iter().map(|n| vec![n.id.clone()]).collect(),
        };
    }

    let n = open.len();
    let mut parent: Vec<usize> = (0..n).collect();

    fn find(p: &mut [usize], i: usize) -> usize {
        let mut x = i;
        while p[x] != x {
            p[x] = p[p[x]];
            x = p[x];
        }
        x
    }
    fn union(p: &mut [usize], a: usize, b: usize) {
        let pa = find(p, a);
        let pb = find(p, b);
        if pa != pb {
            p[pa] = pb;
        }
    }

    let mut reasons = Vec::new();
    for i in 0..n {
        for j in (i + 1)..n {
            let a = open[i];
            let b = open[j];
            if a.independent && b.independent {
                continue;
            }
            if depends(a, b) || depends(b, a) {
                union(&mut parent, i, j);
                reasons.push(format!("{} depends on {}", a.id, b.id));
                continue;
            }
            if paths_overlap(&a.paths, &b.paths) {
                union(&mut parent, i, j);
                reasons.push(format!("{} and {} share paths", a.id, b.id));
                continue;
            }
            if units_overlap(&a.units, &b.units) {
                union(&mut parent, i, j);
                reasons.push(format!("{} and {} share units", a.id, b.id));
                continue;
            }
            // Infer units from config if nodes didn't declare them.
            let ua = inferred_units(cfg, a);
            let ub = inferred_units(cfg, b);
            if units_overlap(&ua, &ub) && !ua.is_empty() {
                union(&mut parent, i, j);
                reasons.push(format!(
                    "{} and {} inferred same unit ({})",
                    a.id,
                    b.id,
                    ua.join(",")
                ));
            }
        }
    }

    let mut clusters_map: std::collections::BTreeMap<usize, Vec<String>> =
        std::collections::BTreeMap::new();
    for (i, node) in open.iter().enumerate().take(n) {
        clusters_map
            .entry(find(&mut parent, i))
            .or_default()
            .push(node.id.clone());
    }
    let clusters: Vec<Vec<String>> = clusters_map.into_values().collect();
    let coupled = clusters.iter().any(|c| c.len() > 1);
    CouplingReport {
        coupling: if coupled {
            Coupling::Coupled
        } else {
            Coupling::Independent
        },
        reasons,
        clusters,
    }
}

fn depends(a: &Node, b: &Node) -> bool {
    a.depends_on.iter().any(|d| d == &b.id)
}

fn units_overlap(a: &[String], b: &[String]) -> bool {
    a.iter().any(|x| b.iter().any(|y| x == y))
}

fn inferred_units(cfg: &NervioConfig, n: &Node) -> Vec<String> {
    if !n.units.is_empty() {
        return n.units.clone();
    }
    let mut u = Vec::new();
    for p in &n.paths {
        if let Some(name) = cfg.unit_for(p) {
            if !u.iter().any(|x| x == name) {
                u.push(name.to_string());
            }
        }
    }
    u
}
