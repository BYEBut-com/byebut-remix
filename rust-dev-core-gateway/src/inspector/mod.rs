// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Route Inspector Module

pub mod frontend_parser;
pub mod backend_parser;
pub mod coverage_graph;

use coverage_graph::RouteCoverageGraph;

pub struct RouteInspector;

impl RouteInspector {
    pub fn new() -> Self {
        Self
    }

    pub fn inspect_coverage(&self) -> RouteCoverageGraph {
        RouteCoverageGraph::calculate(0, 0, 0)
    }
}
