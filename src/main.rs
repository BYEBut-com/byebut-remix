//! Punto de entrada de la aplicación web.
//! Se utiliza **Axum** para definir rutas y middleware.
//! Se añade la ruta GET `/api/v1/uy/indicators` y se actualiza el
//! middleware que valida el encabezado `SIDECAR_API_KEY` para
//! permitir el acceso público a dicha ruta.

use axum::{
    async_trait,
    extract::{FromRequestParts, TypedHeader},
    http::{header::HeaderName, request::Parts, HeaderMap, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Json},
    routing::get,
    Router,
};
use serde::Serialize;
use std::{net::SocketAddr, sync::Arc};

/// Lista de rutas que pueden leerse sin necesidad de la clave API.
static PUBLIC_PATHS: &[&str] = &[
    "/health",
    "/api/v1/uy/indicators", // <--- ruta pública añadida
];

/// Estado compartido de la aplicación.
#[derive(Clone)]
struct AppState {
    // Aquí podrían ir recursos como pools de bases de datos, etc.
    // En este ejemplo no se necesita nada adicional.
    _placeholder: (),
}

/// Estructura para serializar la respuesta de indicadores.
#[derive(Serialize)]
struct IndicatorResponse {
    country: &'static str,
    gdp_per_capita: f64,
    inflation_rate: f64,
}

/// Handler que devuelve indicadores ficticios de Uruguay.
async fn uy_indicators_handler() -> impl IntoResponse {
    let data = IndicatorResponse {
        country: "Uruguay",
        gdp_per_capita: 22_500.0,
        inflation_rate: 7.3,
    };
    (StatusCode::OK, Json(data))
}

/// Middleware que verifica la presencia del encabezado `SIDECAR_API_KEY`.
/// Si la ruta solicitada está en `PUBLIC_PATHS`, se permite el acceso
/// sin validar la clave.
async fn api_key_middleware<B>(req: Parts, next: Next<B>) -> impl IntoResponse
where
    B: Send,
{
    // Si la ruta está exenta, continuar sin validar.
    if PUBLIC_PATHS.iter().any(|&p| p == req.uri.path()) {
        return next.run(req).await;
    }

    // Nombre del encabezado que contiene la clave.
    const HEADER_NAME: HeaderName = HeaderName::from_static("sidecar_api_key");

    // Extraer el encabezado; si falta, devolver 401.
    match req.headers.get(&HEADER_NAME) {
        Some(value) if !value.is_empty() => next.run(req).await,
        _ => (StatusCode::UNAUTHORIZED, "Missing or empty SIDECAR_API_KEY").into_response(),
    }
}

/// Configura el router principal, registra rutas y middleware.
fn build_router(state: Arc<AppState>) -> Router {
    Router::new()
        // Ruta pública de indicadores.
        .route("/api/v1/uy/indicators", get(uy_indicators_handler))
        // Ruta de salud (ejemplo de otra ruta pública).
        .route("/health", get(|| async { "OK" }))
        // Aplicar middleware a todas las rutas.
        .layer(middleware::from_fn(api_key_middleware))
        // Compartir estado.
        .with_state(state)
}

/// Punto de entrada de la aplicación.
#[tokio::main]
async fn main() {
    // Estado compartido (vacío en este caso).
    let state = Arc::new(AppState { _placeholder: () });

    // Construir el router.
    let app = build_router(state);

    // Dirección donde escuchar.
    let addr = SocketAddr::from(([0, 0, 0, 0], 8080));
    println!("Servidor escuchando en http://{addr}");

    // Ejecutar el servidor.
    axum::Server::bind(&addr)
        .serve(app.into_make_service())
        .await
        .expect("Error al iniciar el servidor");
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::Body,
        http::{self, Request},
    };
    use tower::ServiceExt; // for `app.oneshot()`

    #[tokio::test]
    async fn test_public_indicators_without_key() {
        let state = Arc::new(AppState { _placeholder: () });
        let app = build_router(state);

        let request = Request::builder()
            .uri("/api/v1/uy/indicators")
            .method(http::Method::GET)
            .body(Body::empty())
            .unwrap();

        let response = app.oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_protected_route_without_key() {
        let state = Arc::new(AppState { _placeholder: () });
        let app = build_router(state);

        let request = Request::builder()
            .uri("/some/protected")
            .method(http::Method::GET)
            .body(Body::empty())
            .unwrap();

        let response = app.oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn test_protected_route_with_key() {
        let state = Arc::new(AppState { _placeholder: () });
        let app = build_router(state);

        let request = Request::builder()
            .uri("/some/protected")
            .method(http::Method::GET)
            .header("SIDECAR_API_KEY", "valid_key")
            .body(Body::empty())
            .unwrap();

        // En este ejemplo la ruta no está implementada, por lo que
        // Axum devolverá 404 después de pasar el middleware.
        let response = app.oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }
}