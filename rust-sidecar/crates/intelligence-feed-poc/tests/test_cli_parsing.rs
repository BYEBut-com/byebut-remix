//! Tests para validación de parsing de argumentos CLI
//!
//! Verifica que:
//! 1. Se parsean correctamente los 7 subcomandos
//! 2. Los argumentos globales están disponibles
//! 3. Los argumentos específicos de cada subcomando se parsean correctamente
//! 4. La ayuda se genera correctamente
//! 5. Se detectan errores de parsing

use clap::Parser;
use intelligence_feed_poc::cli::{Cli, Comando};
use std::path::PathBuf;

/// Test: Help message genera sin errores
#[test]
fn test_cli_help_generation() {
    // Esto valida que la estructura Cli pueda generar help sin paniquear
    let result =
        <Cli as clap::CommandFactory>::command().try_get_matches_from(vec!["prog", "--help"]);

    // Debería ser un error de tipo DisplayHelp (que es lo esperado)
    assert!(result.is_err(), "Help should exit with error");

    // El error contiene el help text
    let err_text = result.unwrap_err().to_string();
    assert!(
        err_text.contains("intelligence-feed-poc") || err_text.contains("Escanea fuentes activas")
    );
}

/// Test: Parsing correcto de subcomando escanear-feeds
#[test]
fn test_parse_escanear_feeds() {
    let args = vec![
        "prog",
        "escanear-feeds",
        "--sources",
        "supabase,security",
        "--limit",
        "25",
        "--force",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::EscanearFeeds {
            sources,
            limit,
            force,
        } => {
            assert_eq!(sources, Some("supabase,security".to_string()));
            assert_eq!(limit, 25);
            assert!(force);
        }
        _ => panic!("Debería ser EscanearFeeds"),
    }
}

/// Test: Argumentos globales se parsean con subcomando
#[test]
fn test_global_args_with_subcommand() {
    let args = vec![
        "prog",
        "--verbose",
        "--db-url",
        "postgresql://localhost/test",
        "--redis-url",
        "redis://localhost:6379",
        "escanear-feeds",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    assert!(cli.verbose);
    assert_eq!(cli.db_url, Some("postgresql://localhost/test".to_string()));
    assert_eq!(cli.redis_url, Some("redis://localhost:6379".to_string()));
}

/// Test: Config argument
#[test]
fn test_config_argument() {
    let args = vec![
        "prog",
        "--config",
        "/etc/intelligence.json",
        "listar-insights",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    assert_eq!(cli.config, Some(PathBuf::from("/etc/intelligence.json")));
}

/// Test: Parsing correcto de subcomando listar-insights
#[test]
fn test_parse_listar_insights() {
    let args = vec![
        "prog",
        "listar-insights",
        "--sort",
        "fecha",
        "--order",
        "asc",
        "--fuente",
        "supabase",
        "--limit",
        "50",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::ListarInsights {
            sort,
            order,
            fuente,
            limit,
            color,
        } => {
            assert_eq!(sort, "fecha");
            assert_eq!(order, "asc");
            assert_eq!(fuente, Some("supabase".to_string()));
            assert_eq!(limit, 50);
            assert!(color); // Default es true
        }
        _ => panic!("Debería ser ListarInsights"),
    }
}

/// Test: Parsing correcto de subcomando reporte
#[test]
fn test_parse_reporte() {
    let insight_id = "550e8400-e29b-41d4-a716-446655440000";
    let args = vec![
        "prog",
        "reporte",
        insight_id,
        "--metadata",
        "--export",
        "/tmp/report.json",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::Reporte {
            insight_id: id,
            metadata,
            export,
        } => {
            assert_eq!(id.to_string(), insight_id);
            assert!(metadata);
            assert_eq!(export, Some(PathBuf::from("/tmp/report.json")));
        }
        _ => panic!("Debería ser Reporte"),
    }
}

/// Test: Parsing correcto de subcomando validar-cruzado
#[test]
fn test_parse_validar_cruzado() {
    let insight_id = "550e8400-e29b-41d4-a716-446655440000";
    let args = vec![
        "prog",
        "validar-cruzado",
        insight_id,
        "--explain",
        "--force",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::ValidarCruzado {
            insight_id: id,
            explain,
            force,
        } => {
            assert_eq!(id.to_string(), insight_id);
            assert!(explain);
            assert!(force);
        }
        _ => panic!("Debería ser ValidarCruzado"),
    }
}

/// Test: Parsing correcto de subcomando auto-decidir
#[test]
fn test_parse_auto_decidir() {
    let insight_id = "550e8400-e29b-41d4-a716-446655440000";
    let args = vec![
        "prog",
        "auto-decidir",
        insight_id,
        "--timeout",
        "30",
        "--benchmark",
        "--dry-run",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::AutoDecidir {
            insight_id: id,
            timeout,
            benchmark,
            dry_run,
        } => {
            assert_eq!(id.to_string(), insight_id);
            assert_eq!(timeout, 30);
            assert!(benchmark);
            assert!(dry_run);
        }
        _ => panic!("Debería ser AutoDecidir"),
    }
}

/// Test: Parsing correcto de subcomando re-validar-todos
#[test]
fn test_parse_re_validar_todos() {
    let args = vec![
        "prog",
        "re-validar-todos",
        "--limit",
        "100",
        "--older-than",
        "14",
        "--dry-run",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::ReValidarTodos {
            limit,
            older_than,
            dry_run,
        } => {
            assert_eq!(limit, Some(100));
            assert_eq!(older_than, 14);
            assert!(dry_run);
        }
        _ => panic!("Debería ser ReValidarTodos"),
    }
}

/// Test: Parsing correcto de subcomando metricas-precision
#[test]
fn test_parse_metricas_precision() {
    let args = vec![
        "prog",
        "metricas-precision",
        "--categoria",
        "security",
        "--last-n",
        "500",
        "--export",
        "/tmp/metrics.json",
        "--graphs",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::MetricasPrecision {
            categoria,
            last_n,
            export,
            graphs,
        } => {
            assert_eq!(categoria, Some("security".to_string()));
            assert_eq!(last_n, Some(500));
            assert_eq!(export, Some(PathBuf::from("/tmp/metrics.json")));
            assert!(graphs);
        }
        _ => panic!("Debería ser MetricasPrecision"),
    }
}

#[test]
fn test_parse_registrar_resultado() {
    let insight_id = "550e8400-e29b-41d4-a716-446655440000";
    let args = vec![
        "prog",
        "registrar-resultado",
        insight_id,
        "--roi-real",
        "85.5",
        "--tiempo-real-dias",
        "6",
        "--resultado",
        "implementado sin regresiones",
        "--leccion",
        "La estimacion fue conservadora",
    ];
    let cli = Cli::try_parse_from(args).expect("Deberia parsear resultado real");

    match cli.comando {
        Comando::RegistrarResultado {
            insight_id: id,
            roi_real,
            tiempo_real_dias,
            resultado,
            leccion,
        } => {
            assert_eq!(id.to_string(), insight_id);
            assert_eq!(roi_real, Some(85.5));
            assert_eq!(tiempo_real_dias, Some(6.0));
            assert_eq!(resultado, "implementado sin regresiones");
            assert_eq!(leccion, Some("La estimacion fue conservadora".to_string()));
        }
        _ => panic!("Deberia ser RegistrarResultado"),
    }
}

/// Test: Defaults para listar-insights
#[test]
fn test_listar_insights_defaults() {
    let args = vec!["prog", "listar-insights"];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::ListarInsights {
            sort,
            order,
            fuente,
            limit,
            color,
        } => {
            assert_eq!(sort, "puntaje");
            assert_eq!(order, "desc");
            assert_eq!(fuente, None);
            assert_eq!(limit, 100);
            assert!(color);
        }
        _ => panic!("Debería ser ListarInsights"),
    }
}

/// Test: Defaults para escanear-feeds
#[test]
fn test_escanear_feeds_defaults() {
    let args = vec!["prog", "escanear-feeds"];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::EscanearFeeds {
            sources,
            limit,
            force,
        } => {
            assert_eq!(sources, None);
            assert_eq!(limit, 50);
            assert!(!force);
        }
        _ => panic!("Debería ser EscanearFeeds"),
    }
}

/// Test: Defaults para auto-decidir
#[test]
fn test_auto_decidir_defaults() {
    let insight_id = "550e8400-e29b-41d4-a716-446655440000";
    let args = vec!["prog", "auto-decidir", insight_id];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::AutoDecidir {
            timeout,
            benchmark,
            dry_run,
            ..
        } => {
            assert_eq!(timeout, 20);
            assert!(!benchmark);
            assert!(!dry_run);
        }
        _ => panic!("Debería ser AutoDecidir"),
    }
}

/// Test: Defaults para re-validar-todos
#[test]
fn test_re_validar_todos_defaults() {
    let args = vec!["prog", "re-validar-todos"];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    match cli.comando {
        Comando::ReValidarTodos {
            limit,
            older_than,
            dry_run,
        } => {
            assert_eq!(limit, None);
            assert_eq!(older_than, 7);
            assert!(!dry_run);
        }
        _ => panic!("Debería ser ReValidarTodos"),
    }
}

/// Test: Error cuando UUID es inválido
#[test]
fn test_invalid_uuid_error() {
    let args = vec!["prog", "reporte", "not-a-uuid"];
    let result = Cli::try_parse_from(args);
    assert!(result.is_err(), "Debería fallar con UUID inválido");
}

/// Test: Todos los subcomandos pueden ser parseados
#[test]
fn test_all_subcommands_exist() {
    let subcommands = vec![
        vec!["prog", "escanear-feeds"],
        vec!["prog", "listar-insights"],
        vec!["prog", "reporte", "550e8400-e29b-41d4-a716-446655440000"],
        vec![
            "prog",
            "validar-cruzado",
            "550e8400-e29b-41d4-a716-446655440000",
        ],
        vec![
            "prog",
            "auto-decidir",
            "550e8400-e29b-41d4-a716-446655440000",
        ],
        vec!["prog", "re-validar-todos"],
        vec!["prog", "metricas-precision"],
    ];

    for args in subcommands {
        let result = Cli::try_parse_from(args.clone());
        assert!(result.is_ok(), "Debería parsear subcomando: {:?}", args);
    }
}

/// Test: Validate globals funciona correctamente
#[test]
fn test_validate_globals_with_db_url() {
    let args = vec![
        "prog",
        "--db-url",
        "postgresql://localhost/test",
        "escanear-feeds",
    ];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");
    assert!(
        cli.validate_globals().is_ok(),
        "Debería validar correctamente cuando db-url está presente"
    );
}

/// Test: Error en validate_globals cuando DATABASE_URL falta
#[test]
fn test_validate_globals_missing_db_url() {
    // Unset DATABASE_URL si existe
    std::env::remove_var("DATABASE_URL");

    let args = vec!["prog", "escanear-feeds"];
    let cli = Cli::try_parse_from(args).expect("Debería parsear correctamente");

    // Debería fallar en validate_globals porque no hay DB URL
    let result = cli.validate_globals();
    assert!(
        result.is_err(),
        "Debería fallar sin DATABASE_URL ni --db-url. Error: {:?}",
        result
    );
}
