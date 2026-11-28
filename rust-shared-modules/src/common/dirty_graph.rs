//! DirtyGraph — alloy E1.2 + E1.4 (cluster 14 "estado incremental"),
//! FASE 4a/4b del ALLOY_MASTER_PLAN.
//!
//! DAG de dependencias con **invalidación selectiva** y **revisions
//! salsa-lite**: cada nodo tiene una `revision` que se incrementa cuando
//! cambia; un nodo está `dirty` si cambió él mismo o si alguna dep tiene
//! una revision distinta a la que él verificó por última vez (o si la dep
//! está dirty y aún no se recomputó).
//!
//! La idea (minería E1.x): en vez de recomputar TODO el pipeline cuando
//! cambia una entrada, solo se recalculan los nodos alcanzables por el
//! DAG desde las fuentes modificadas — memoización estructural por
//! dependencias, no por tiempo (eso ya lo hace `cached_report` con TTL
//! donde la firma de corpus no sirve porque los appends son constantes).
//!
//! Piezas:
//!
//! - [`DirtyGraph<N>`]: nodos + aristas `node depends_on dep` (reusa la
//!   semántica de [`crate::common::dep_graph::DependencyGraph`] para el
//!   orden topológico — una sola verdad del grafo).
//! - `mark_changed(n)`: bump de revision + self-dirty. NO propaga eager:
//!   `is_dirty` resuelve transitividad lazy con memo por llamada.
//! - `is_dirty(n)`: `self_dirty` || ∃ dep con `revision != snapshot` ||
//!   dep `is_dirty` (recursivo, ciclo-safe vía visited-set — el DAG lo
//!   garantiza `topo_order`, pero `depends_on` no rechaza ciclos: el
//!   visited-set lo hace no-terminal igual).
//! - `verify(n)`: tras recomputar, snapshot de revisions de deps +
//!   clear self-dirty. Devuelve si estaba dirty.
//! - `dirty_in_order()`: nodos dirty en orden topológico (deps primero)
//!   — la lista exacta de lo que hay que recomputar.
//!
//! El grafo NO guarda valores: el caller mapea `N -> valor cacheado`.
//! Patrón de uso: `if graph.is_dirty(node) { let v = compute(node); cache.insert(node, v); graph.verify(node); }`.
//!
//! std-only, sin locks. `N: Eq + Hash + Clone`.

use crate::common::dep_graph::{DependencyGraph, TopoError};
use std::collections::{HashMap, HashSet};
use std::hash::Hash;

/// Grafo DAG con dirty-propagation por revisions.
#[derive(Debug, Clone)]
pub struct DirtyGraph<N> {
    /// Grafo de deps (orden topológico + adjacencia). Sus `depends_on`
    /// re-declara las aristas acá para mantener una sola estructura.
    graph: DependencyGraph<N>,
    /// Revision por nodo — sube en `mark_changed`.
    revisions: HashMap<N, u64>,
    /// self-dirty explícito por nodo.
    self_dirty: HashSet<N>,
    /// Snapshot: `verified_deps[n][dep]` = revision de `dep` vista en el
    /// último `verify(n)` exitoso. Una dep que cambió después → dirty.
    verified_deps: HashMap<N, HashMap<N, u64>>,
}

impl<N: Eq + Hash + Clone> Default for DirtyGraph<N> {
    fn default() -> Self {
        Self::new()
    }
}

impl<N: Eq + Hash + Clone> DirtyGraph<N> {
    pub fn new() -> Self {
        Self {
            graph: DependencyGraph::new(),
            revisions: HashMap::new(),
            self_dirty: HashSet::new(),
            verified_deps: HashMap::new(),
        }
    }

    /// Registra un nodo (idempotente). Revision inicial = 0.
    pub fn add_node(&mut self, node: N) -> bool {
        if !self.graph.add_node(node.clone()) {
            return false;
        }
        self.revisions.entry(node.clone()).or_insert(0);
        true
    }

    /// Declara `node depends_on deps` — mismas reglas que
    /// `DependencyGraph::depends_on` (deps no registradas se resuelven
    /// al `add_node` posterior o fallan en `topo_order`).
    pub fn depends_on(
        &mut self,
        node: &N,
        deps: impl IntoIterator<Item = N>,
    ) -> bool {
        // Deps en el snapshot de verify arrancan "desconocidas": si el
        // nodo nunca verificó, cualquier dep con revision > 0 lo dirty.
        // Para no requerir verify previo, inicializamos el snapshot con
        // las revisions ACTUALES de las deps al declarar la arista —
        // "nació al día"; cambios posteriores sí lo dirtyan.
        let deps_vec: Vec<N> = deps.into_iter().collect();
        if !self.graph.depends_on(node, deps_vec.iter().cloned()) {
            return false;
        }
        let snap = self.verified_deps.entry(node.clone()).or_default();
        for dep in deps_vec {
            if let Some(&r) = self.revisions.get(&dep) {
                snap.insert(dep, r);
            }
        }
        true
    }

    /// Marca `node` como cambiado: revision+1 y self-dirty. Los
    /// dependientes se detectan lazy en `is_dirty`/`dirty_in_order`.
    /// Nodo inexistente → false.
    pub fn mark_changed(&mut self, node: &N) -> bool {
        if !self.graph.contains(node) {
            return false;
        }
        *self.revisions.entry(node.clone()).or_insert(0) += 1;
        self.self_dirty.insert(node.clone());
        true
    }

    /// Revision actual del nodo (0 si no existe).
    pub fn revision(&self, node: &N) -> u64 {
        self.revisions.get(node).copied().unwrap_or(0)
    }

    /// ¿`node` necesita recomputo? Memo por llamada (visited-set) para
    /// no re-explorar subgrafos compartidos ni loopear en ciclos
    /// (depends_on admite declararlos; topo_order los rechaza).
    pub fn is_dirty(&self, node: &N) -> bool {
        let mut memo: HashMap<N, bool> = HashMap::new();
        let mut visiting: HashSet<N> = HashSet::new();
        self.is_dirty_rec(node, &mut memo, &mut visiting)
    }

    fn is_dirty_rec(
        &self,
        node: &N,
        memo: &mut HashMap<N, bool>,
        visiting: &mut HashSet<N>,
    ) -> bool {
        if let Some(&d) = memo.get(node) {
            return d;
        }
        if !visiting.insert(node.clone()) {
            // Ciclo: rompemos la recursión tratándolo como no-dirty en
            // este camino (el ciclo real lo reporta topo_order).
            return false;
        }
        let mut dirty = self.self_dirty.contains(node);
        if !dirty {
            if let Some(snap) = self.verified_deps.get(node) {
                for (dep, &seen_rev) in snap {
                    if self.revision(dep) != seen_rev {
                        dirty = true;
                        break;
                    }
                }
            }
            // Deps declaradas que aún no están en el snapshot (edge
            // agregada después del último verify) cuentan por revision.
            if !dirty {
                for dep in self.graph.dependencies_of(node) {
                    let in_snap = self
                        .verified_deps
                        .get(node)
                        .is_some_and(|s| s.contains_key(&dep));
                    if !in_snap && self.revision(&dep) > 0 {
                        dirty = true;
                        break;
                    }
                }
            }
        }
        if !dirty {
            for dep in self.graph.dependencies_of(node) {
                if self.is_dirty_rec(&dep, memo, visiting) {
                    dirty = true;
                    break;
                }
            }
        }
        visiting.remove(node);
        memo.insert(node.clone(), dirty);
        dirty
    }

    /// El caller recomputó `node`: snapshot de revisions de deps +
    /// clear self-dirty. Devuelve si estaba dirty antes del verify
    /// (false si el nodo no existe).
    pub fn verify(&mut self, node: &N) -> bool {
        if !self.graph.contains(node) {
            return false;
        }
        let was = self.is_dirty(node);
        let deps = self.graph.dependencies_of(node);
        // Snapshot revision de cada dep ANTES de tomar el entry mutable.
        let snap_entries: Vec<(N, u64)> = deps
            .into_iter()
            .map(|dep| {
                let r = self.revision(&dep);
                (dep, r)
            })
            .collect();
        let snap = self.verified_deps.entry(node.clone()).or_default();
        snap.clear();
        for (dep, rev) in snap_entries {
            snap.insert(dep, rev);
        }
        self.self_dirty.remove(node);
        was
    }

    /// Nodos que necesitan recomputo, en orden topológico (deps primero).
    /// `Err(TopoError)` si el grafo tiene deps faltantes o ciclo — mismo
    /// contrato que `DependencyGraph::topo_order`.
    pub fn dirty_in_order(&self) -> Result<Vec<N>, TopoError<N>> {
        let order = self.graph.topo_order()?;
        Ok(order.into_iter().filter(|n| self.is_dirty(n)).collect())
    }

    /// Todos los nodos en orden topológico (para iteración completa).
    pub fn topo_order(&self) -> Result<Vec<N>, TopoError<N>> {
        self.graph.topo_order()
    }

    pub fn contains(&self, node: &N) -> bool {
        self.graph.contains(node)
    }

    pub fn len(&self) -> usize {
        self.graph.len()
    }

    pub fn is_empty(&self) -> bool {
        self.graph.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn fresh_graph_nothing_dirty() {
        let mut g = DirtyGraph::new();
        for n in ["a", "b", "c"] {
            g.add_node(n.to_string());
        }
        assert!(g.depends_on(&"b".to_string(), names(&["a"])));
        assert!(g.depends_on(&"c".to_string(), names(&["b"])));
        assert!(!g.is_dirty(&"a".to_string()));
        assert!(!g.is_dirty(&"c".to_string()));
        assert!(g.dirty_in_order().unwrap().is_empty());
    }

    #[test]
    fn change_propagates_to_transitive_dependents() {
        let mut g = DirtyGraph::new();
        for n in ["src", "mid", "leaf"] {
            g.add_node(n.to_string());
        }
        g.depends_on(&"mid".to_string(), names(&["src"]));
        g.depends_on(&"leaf".to_string(), names(&["mid"]));
        // Todo verifica limpio al inicio.
        for n in ["src", "mid", "leaf"] {
            g.verify(&n.to_string());
        }
        g.mark_changed(&"src".to_string());
        assert!(g.is_dirty(&"src".to_string()));
        assert!(g.is_dirty(&"mid".to_string()));
        assert!(g.is_dirty(&"leaf".to_string()));
        let dirty = g.dirty_in_order().unwrap();
        assert_eq!(dirty, names(&["src", "mid", "leaf"]));
    }

    #[test]
    fn verify_stops_dirty_until_next_change() {
        let mut g = DirtyGraph::new();
        g.add_node("a".to_string());
        g.add_node("b".to_string());
        g.depends_on(&"b".to_string(), names(&["a"]));
        g.mark_changed(&"a".to_string());
        assert!(g.verify(&"a".to_string())); // estaba dirty
        assert!(g.is_dirty(&"b".to_string())); // dep cambió → b dirty
        assert!(g.verify(&"b".to_string()));
        assert!(!g.is_dirty(&"b".to_string()));
        assert!(g.dirty_in_order().unwrap().is_empty());
        // Nuevo cambio en a → b dirty otra vez.
        g.mark_changed(&"a".to_string());
        assert!(g.is_dirty(&"b".to_string()));
    }

    #[test]
    fn diamond_only_dirty_paths() {
        let mut g = DirtyGraph::new();
        for n in ["base", "l", "r", "top"] {
            g.add_node(n.to_string());
        }
        g.depends_on(&"l".to_string(), names(&["base"]));
        g.depends_on(&"r".to_string(), names(&["base"]));
        g.depends_on(&"top".to_string(), names(&["l", "r"]));
        for n in ["base", "l", "r", "top"] {
            g.verify(&n.to_string());
        }
        g.mark_changed(&"l".to_string());
        let dirty = g.dirty_in_order().unwrap();
        // r no depende de l → limpio; base limpio; l y top dirty.
        assert_eq!(dirty, names(&["l", "top"]));
        assert!(!g.is_dirty(&"r".to_string()));
        assert!(!g.is_dirty(&"base".to_string()));
    }

    #[test]
    fn revision_monotonic() {
        let mut g = DirtyGraph::new();
        g.add_node("a".to_string());
        assert_eq!(g.revision(&"a".to_string()), 0);
        g.mark_changed(&"a".to_string());
        g.mark_changed(&"a".to_string());
        assert_eq!(g.revision(&"a".to_string()), 2);
        assert!(!g.mark_changed(&"ghost".to_string()));
    }

    #[test]
    fn dep_added_after_verify_with_revision_dirty() {
        let mut g = DirtyGraph::new();
        g.add_node("a".to_string());
        g.add_node("b".to_string());
        // a cambia y se recomputa: queda limpio con revision=1.
        g.mark_changed(&"a".to_string());
        assert!(g.verify(&"a".to_string()));
        assert!(!g.is_dirty(&"a".to_string()));
        // b declara dep de a DESPUÉS: el snapshot toma revision=1 →
        // b nace al día, no dirty retroactivamente.
        g.depends_on(&"b".to_string(), names(&["a"]));
        assert!(!g.is_dirty(&"b".to_string()));
        // Pero si a cambia de nuevo → b dirty.
        g.mark_changed(&"a".to_string());
        assert!(g.is_dirty(&"b".to_string()));
    }

    #[test]
    fn dirty_dep_makes_dependent_dirty_until_verified() {
        // Semántica salsa: si la dep está dirty (cambió y no se
        // recomputó), el dependiente también lo está aunque su snapshot
        // de revision coincida — el valor de la dep es stale.
        let mut g = DirtyGraph::new();
        g.add_node("a".to_string());
        g.add_node("b".to_string());
        g.depends_on(&"b".to_string(), names(&["a"]));
        for n in ["a", "b"] {
            g.verify(&n.to_string());
        }
        g.mark_changed(&"a".to_string());
        assert!(g.is_dirty(&"b".to_string()));
        // Recomputar a no limpia a b: b tiene snapshot viejo de a.
        g.verify(&"a".to_string());
        assert!(g.is_dirty(&"b".to_string()));
        g.verify(&"b".to_string());
        assert!(!g.is_dirty(&"b".to_string()));
    }

    #[test]
    fn cycle_does_not_hang_is_dirty() {
        let mut g = DirtyGraph::new();
        g.add_node("a".to_string());
        g.add_node("b".to_string());
        g.depends_on(&"a".to_string(), names(&["b"]));
        g.depends_on(&"b".to_string(), names(&["a"]));
        // is_dirty no loopea (visited-set); topo_order sí lo reporta.
        assert!(!g.is_dirty(&"a".to_string()));
        assert!(matches!(
            g.dirty_in_order(),
            Err(TopoError::Cycle(_))
        ));
    }

    #[test]
    fn shared_dep_verified_once_both_clean() {
        // Dos hojas comparten dep: verificar una no limpia a la otra.
        let mut g = DirtyGraph::new();
        for n in ["src", "x", "y"] {
            g.add_node(n.to_string());
        }
        g.depends_on(&"x".to_string(), names(&["src"]));
        g.depends_on(&"y".to_string(), names(&["src"]));
        for n in ["src", "x", "y"] {
            g.verify(&n.to_string());
        }
        g.mark_changed(&"src".to_string());
        // Recomputar x e y en orden topológico.
        let dirty = g.dirty_in_order().unwrap();
        assert_eq!(dirty, names(&["src", "x", "y"]));
        for n in dirty {
            g.verify(&n);
        }
        assert!(g.dirty_in_order().unwrap().is_empty());
    }
}
