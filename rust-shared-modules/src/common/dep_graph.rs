//! DependencyGraph — alloy I2.3 + E1.4 (cluster: init sequence de
//! sidecars/agentes), FASE 3e del ALLOY_MASTER_PLAN.
//!
//! Grafo dirigido de dependencias con **topological sort de Kahn**
//! determinista: dado un conjunto de nodos y aristas `node depends_on dep`,
//! `topo_order()` devuelve un orden válido de arranque (deps primero) o un
//! error tipado — deps faltantes o ciclo — en vez de un orden cualquiera.
//!
//! Decisiones de diseño:
//!
//! - **Determinismo**: el ready-set se procesa en orden de inserción de
//!   nodos (no HashMap iteration). Mismo grafo → mismo orden, siempre.
//!   Auditable y testeable sin seeds.
//! - **Deps faltantes NO se auto-crean**: una arista hacia un nodo que no
//!   fue registrado es un bug de wiring (típico: typo en el nombre del
//!   agente/servicio) — `topo_order()` lo reporta como
//!   `TopoError::MissingDependencies` en vez de inventar el nodo.
//! - **Ciclos**: `topo_order()` devuelve `TopoError::Cycle` con el conjunto
//!   de nodos que quedaron sin resolver (el "núcleo" del ciclo, puede incluir
//!   nodes downstream del ciclo — se documenta, no se promete el ciclo exacto).
//! - std-only, sin locks: `&self` para queries, construcción mutable.
//!   Para grafos compartidos entre threads, envolver en Mutex/RwLock afuera.
//!
//! Fit ByeBut: orden de arranque de agentes/servicios/sidecars, validación
//! de deps declaradas en manifests de plugins, y (Fase 4a/5d) dirty
//! propagation de caches — mismo primitivo, distinta semántica de arista.

use std::collections::{HashMap, HashSet};
use std::fmt;
use std::hash::Hash;

/// Error de `topo_order()`. Ambos casos son bugs de wiring, no de runtime.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TopoError<N> {
    /// Aristas que apuntan a nodos nunca registrados (typo o wiring roto).
    /// Pares `(node, missing_dep)` en orden de inserción.
    MissingDependencies(Vec<(N, N)>),
    /// El grafo tiene ciclo(s): estos nodos nunca quedan con deps
    /// resueltas. Incluye el núcleo del ciclo y sus dependientes
    /// transitivos que también quedan bloqueados.
    Cycle(Vec<N>),
}

impl<N: fmt::Debug> fmt::Display for TopoError<N> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::MissingDependencies(missing) => {
                write!(f, "missing dependencies: {:?}", missing)
            }
            Self::Cycle(nodes) => write!(f, "dependency cycle involving: {:?}", nodes),
        }
    }
}

impl<N: fmt::Debug> std::error::Error for TopoError<N> {}

/// Grafo de dependencias `node -> {deps que node necesita antes}`.
///
/// Nodos: cualquier `N: Eq + Hash + Clone`. Las aristas se declaran con
/// [`depends_on`](Self::depends_on): "`node` necesita que `deps` ya estén".
/// `topo_order()` emite deps antes que dependientes.
#[derive(Debug, Clone)]
pub struct DependencyGraph<N> {
    /// Orden de inserción = orden de desempate determinista del Kahn.
    nodes: Vec<N>,
    index: HashMap<N, usize>,
    /// `deps[i]` = índices de los nodos que `nodes[i]` necesita antes.
    deps: Vec<HashSet<usize>>,
    /// `dependents[i]` = índices de nodos que dependen de `nodes[i]`.
    dependents: Vec<HashSet<usize>>,
    /// Deps declaradas cuyo nombre aún no está registrado, por nodo.
    /// Vec (no set) para preservar orden de declaración — determinismo.
    pending_deps: Vec<Vec<N>>,
}

impl<N: Eq + Hash + Clone> Default for DependencyGraph<N> {
    fn default() -> Self {
        Self::new()
    }
}

impl<N: Eq + Hash + Clone> DependencyGraph<N> {
    pub fn new() -> Self {
        Self {
            nodes: Vec::new(),
            index: HashMap::new(),
            deps: Vec::new(),
            dependents: Vec::new(),
            pending_deps: Vec::new(),
        }
    }

    /// Registra un nodo. Idempotente: re-agregar no cambia su posición.
    pub fn add_node(&mut self, node: N) -> bool {
        if self.index.contains_key(&node) {
            return false;
        }
        let i = self.nodes.len();
        self.index.insert(node.clone(), i);
        self.nodes.push(node);
        self.deps.push(HashSet::new());
        self.dependents.push(HashSet::new());
        self.pending_deps.push(Vec::new());

        // Resolver deps pendientes: si otro nodo declaró depender de este
        // antes de que existiera, la arista se materializa ahora.
        for (ni, pending) in self.pending_deps.iter_mut().enumerate() {
            if ni == i {
                continue;
            }
            let mut resolved = Vec::new();
            pending.retain(|dep| {
                if dep == &self.nodes[i] {
                    resolved.push(());
                    false
                } else {
                    true
                }
            });
            for _ in resolved {
                if self.deps[ni].insert(i) {
                    self.dependents[i].insert(ni);
                }
            }
        }
        true
    }

    /// Declara que `node` depende de cada `dep` (dep arranca primero).
    ///
    /// Devuelve `false` si `node` no existe — hay que `add_node` primero.
    /// Los `dep` pueden no existir todavía: se resuelven en `topo_order()`,
    /// que reporta los faltantes. Auto-agregar deps acá escondería typos.
    pub fn depends_on(
        &mut self,
        node: &N,
        deps: impl IntoIterator<Item = N>,
    ) -> bool {
        let Some(&ni) = self.index.get(node) else {
            return false;
        };
        for dep in deps {
            if dep == *node {
                continue; // self-dep: no aporta y complicaría el Kahn
            }
            if let Some(&di) = self.index.get(&dep) {
                if self.deps[ni].insert(di) {
                    self.dependents[di].insert(ni);
                }
            } else if !self.pending_deps[ni].contains(&dep) {
                // Dep aún no registrado: se trackea por nombre para que
                // topo_order reporte el faltante. Auto-agregarlo acá
                // escondería typos de wiring.
                self.pending_deps[ni].push(dep);
            }
        }
        true
    }

    /// Variante que acepta `&N` en deps para callers que no clonan.
    /// Requiere `N: Clone` (ya bound). Atajo sobre `depends_on` con clones.
    pub fn depends_on_refs<'a>(
        &mut self,
        node: &N,
        deps: impl IntoIterator<Item = &'a N>,
    ) -> bool
    where
        N: 'a,
    {
        let deps: Vec<N> = deps.into_iter().cloned().collect();
        self.depends_on(node, deps)
    }

    /// Nodos en orden de inserción.
    pub fn nodes(&self) -> &[N] {
        &self.nodes
    }

    pub fn len(&self) -> usize {
        self.nodes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.nodes.is_empty()
    }

    pub fn contains(&self, node: &N) -> bool {
        self.index.contains_key(node)
    }

    /// Deps directas declaradas de `node` (solo las ya resueltas a índices).
    pub fn dependencies_of(&self, node: &N) -> Vec<N> {
        let Some(&i) = self.index.get(node) else {
            return Vec::new();
        };
        let mut out: Vec<N> = self.deps[i]
            .iter()
            .map(|&di| self.nodes[di].clone())
            .collect();
        out.sort_by_key(|n| self.index[n]);
        out
    }

    /// Kahn determinista: deps primero, desempate por orden de inserción.
    ///
    /// Errores:
    /// - `MissingDependencies`: aristas a nodos no registrados.
    /// - `Cycle`: deps mutuas — devuelve los nodos no resolubles.
    pub fn topo_order(&self) -> Result<Vec<N>, TopoError<N>> {
        // 1. Validar deps pendientes (nombres que nunca se registraron).
        let mut missing = Vec::new();
        for (ni, node) in self.nodes.iter().enumerate() {
            for dep in &self.pending_deps[ni] {
                missing.push((node.clone(), dep.clone()));
            }
        }
        if !missing.is_empty() {
            // `missing` ya sale en orden de inserción de nodo y de
            // declaración de dep — determinista sin sort (N no es Ord).
            return Err(TopoError::MissingDependencies(missing));
        }

        // 2. Kahn: un nodo es "ready" cuando todas sus deps ya salieron.
        //    unmet[i] = cantidad de deps de i todavía no emitidas.
        let mut unmet: Vec<usize> = self.deps.iter().map(|d| d.len()).collect();
        // Ready en orden de inserción: Vec ordenado, siempre tomamos el
        // índice de inserción más bajo (barato para grafos de decenas de
        // nodos; si crece, un BinaryHeap<Reverse<usize>> alcanza).
        let mut ready: Vec<usize> = (0..self.nodes.len())
            .filter(|&i| unmet[i] == 0)
            .collect();
        let mut order = Vec::with_capacity(self.nodes.len());
        let mut emitted = vec![false; self.nodes.len()];

        while let Some(ni) = ready.first().copied() {
            ready.remove(0);
            if emitted[ni] {
                continue;
            }
            emitted[ni] = true;
            order.push(self.nodes[ni].clone());
            for &di in &self.dependents[ni] {
                unmet[di] = unmet[di].saturating_sub(1);
                if unmet[di] == 0 && !emitted[di] {
                    // Insertar manteniendo orden de inserción.
                    let pos = ready
                        .iter()
                        .position(|&r| r > di)
                        .unwrap_or(ready.len());
                    ready.insert(pos, di);
                }
            }
        }

        if order.len() != self.nodes.len() {
            let cycle: Vec<N> = self
                .nodes
                .iter()
                .enumerate()
                .filter(|(i, _)| !emitted[*i])
                .map(|(_, n)| n.clone())
                .collect();
            return Err(TopoError::Cycle(cycle));
        }
        Ok(order)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn graph(nodes: &[&str], edges: &[(&str, &[&str])]) -> DependencyGraph<String> {
        let mut g = DependencyGraph::new();
        for n in nodes {
            g.add_node(n.to_string());
        }
        for (node, deps) in edges {
            let deps: Vec<String> = deps.iter().map(|d| d.to_string()).collect();
            assert!(g.depends_on(&node.to_string(), deps));
        }
        g
    }

    #[test]
    fn topo_orders_deps_first() {
        let g = graph(
            &["api", "core", "db", "worker"],
            &[
                ("api", &["core", "db"]),
                ("db", &["core"]),
                ("worker", &["api"]),
            ],
        );
        let order = g.topo_order().unwrap();
        let names: Vec<&str> = order.iter().map(|s| s.as_str()).collect();
        let pos = |n: &str| names.iter().position(|&x| x == n).unwrap();
        assert!(pos("core") < pos("db"));
        assert!(pos("core") < pos("api"));
        assert!(pos("db") < pos("api"));
        assert!(pos("api") < pos("worker"));
    }

    #[test]
    fn topo_is_deterministic() {
        let g = graph(&["b", "a", "c"], &[("c", &["a", "b"])]);
        let o1 = g.topo_order().unwrap();
        let o2 = g.topo_order().unwrap();
        assert_eq!(o1, o2);
        // Independientes: orden de inserción (b antes que a).
        assert_eq!(o1[0], "b");
        assert_eq!(o1[1], "a");
        assert_eq!(o1[2], "c");
    }

    #[test]
    fn missing_dep_is_typed_error() {
        let g = graph(&["api", "core"], &[("api", &["ghost"])]);
        let err = g.topo_order().unwrap_err();
        match err {
            TopoError::MissingDependencies(m) => {
                assert_eq!(m, vec![("api".to_string(), "ghost".to_string())]);
            }
            other => panic!("expected MissingDependencies, got {other:?}"),
        }
    }

    #[test]
    fn forward_declared_dep_resolves() {
        // depends_on antes de add_node del dep: la arista se materializa
        // cuando el nodo aparece.
        let mut g = DependencyGraph::new();
        g.add_node("a".to_string());
        assert!(g.depends_on(&"a".to_string(), vec!["b".to_string()]));
        g.add_node("b".to_string());
        let order = g.topo_order().unwrap();
        assert_eq!(order, vec!["b".to_string(), "a".to_string()]);
    }

    #[test]
    fn cycle_is_typed_error() {
        let g = graph(&["a", "b", "c"], &[("a", &["b"]), ("b", &["a"]), ("c", &["a"])]);
        let err = g.topo_order().unwrap_err();
        match err {
            TopoError::Cycle(nodes) => {
                assert!(nodes.contains(&"a".to_string()));
                assert!(nodes.contains(&"b".to_string()));
                // c depende de a (en ciclo) → también queda sin resolver.
                assert!(nodes.contains(&"c".to_string()));
            }
            other => panic!("expected Cycle, got {other:?}"),
        }
    }

    #[test]
    fn self_dep_is_ignored() {
        let g = graph(&["a"], &[("a", &["a"])]);
        assert_eq!(g.topo_order().unwrap(), vec!["a".to_string()]);
    }

    #[test]
    fn depends_on_unknown_node_returns_false() {
        let mut g = DependencyGraph::new();
        g.add_node("a".to_string());
        assert!(!g.depends_on(&"ghost".to_string(), vec!["a".to_string()]));
    }

    #[test]
    fn diamond_dedupes_shared_dep() {
        let g = graph(
            &["top", "l", "r", "base"],
            &[("top", &["l", "r"]), ("l", &["base"]), ("r", &["base"])],
        );
        let order = g.topo_order().unwrap();
        let names: Vec<&str> = order.iter().map(|s| s.as_str()).collect();
        let pos = |n: &str| names.iter().position(|&x| x == n).unwrap();
        assert_eq!(names[0], "base");
        assert!(pos("base") < pos("l"));
        assert!(pos("base") < pos("r"));
        assert!(pos("l") < pos("top"));
        assert!(pos("r") < pos("top"));
    }

    #[test]
    fn empty_graph() {
        let g: DependencyGraph<String> = DependencyGraph::new();
        assert!(g.topo_order().unwrap().is_empty());
        assert!(g.is_empty());
    }

    #[test]
    fn add_node_idempotent() {
        let mut g = DependencyGraph::new();
        assert!(g.add_node("a".to_string()));
        assert!(!g.add_node("a".to_string()));
        assert_eq!(g.len(), 1);
    }

    #[test]
    fn dependencies_of_lists_direct_deps() {
        let g = graph(&["a", "b", "c"], &[("a", &["b", "c"]), ("b", &["c"])]);
        let deps = g.dependencies_of(&"a".to_string());
        // Ordenados por inserción de nodo (b antes que c).
        assert_eq!(deps, vec!["b".to_string(), "c".to_string()]);
    }
}
