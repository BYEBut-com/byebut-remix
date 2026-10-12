use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;

use crate::modules::sustainable_materials::{
    ClimaticEventsData, EcosystemData, ElementalData, GrapheneSpec, PollutionSolutions,
    SocioEconomicData, SustainableArchitectureEngine,
};

#[derive(Debug, Deserialize)]
pub struct SustainabilitySimulationRequest {
    pub elemental: ElementalData,
    pub climatic: ClimaticEventsData,
    pub ecosystem: EcosystemData,
    pub pollution: PollutionSolutions,
    pub graphene_spec: GrapheneSpec,
    pub socio_economic: SocioEconomicData,
}

/// Endpoint to run a sustainability simulation for architectural engineering
pub async fn simulate_sustainability(
    req: web::Json<SustainabilitySimulationRequest>,
) -> impl Responder {
    let prediction = SustainableArchitectureEngine::predict_sustainability(
        &req.elemental,
        &req.climatic,
        &req.ecosystem,
        &req.pollution,
        &req.graphene_spec,
        &req.socio_economic,
    );

    HttpResponse::Ok().json(prediction)
}

pub fn configure_sustainability_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/simulate", web::post().to(simulate_sustainability));
}
