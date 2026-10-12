/// Integration tests for 5 new apps (2026-09-26)
/// Smoke tests para verificar que todo compila y se puede instanciar

#[cfg(test)]
mod tests {
    use byebut_sidecar::modules::{
        cache_manager::CacheManager,
        document_analyzer::DocumentAnalyzer,
        metrics_dashboard::MetricsDashboard,
        perf_profiler::PerfProfiler,
        task_executor::{Task, TaskExecutor},
    };

    #[test]
    fn test_cache_manager_instantiation() {
        let _cache = CacheManager::new(100);
        assert!(true);
    }

    #[test]
    fn test_perf_profiler_instantiation() {
        let _profiler = PerfProfiler::new();
        assert!(true);
    }

    #[test]
    fn test_metrics_dashboard_instantiation() {
        let _dashboard = MetricsDashboard::new();
        assert!(true);
    }

    #[test]
    fn test_task_executor_instantiation() {
        let _executor = TaskExecutor::new();
        assert!(true);
    }

    #[test]
    fn test_document_analyzer_instantiation() {
        let _analyzer = DocumentAnalyzer::new();
        assert!(true);
    }

    #[tokio::test]
    async fn test_all_5_apps_together() {
        let _cache = CacheManager::new(50);
        let _profiler = PerfProfiler::new();
        let _dashboard = MetricsDashboard::new();
        let _executor = TaskExecutor::new();
        let _analyzer = DocumentAnalyzer::new();

        // Verify all were created
        assert!(true);
    }

    #[tokio::test]
    async fn test_cache_basic_operation() {
        let cache = CacheManager::new(100);
        let key = "test_key".to_string();
        let value = b"test_value".to_vec();

        let result = cache.set(key.clone(), value.clone(), 300).await;
        assert!(result.is_ok());

        let get_result = cache.get(&key).await;
        assert!(get_result.is_ok());
        assert!(get_result.unwrap().is_some());
    }

    #[tokio::test]
    async fn test_metrics_recording() {
        let dashboard = MetricsDashboard::new();

        let result = dashboard.record("test_metric", 42.0).await;
        assert!(result.is_ok());

        let metrics = dashboard.current().await;
        assert!(metrics.is_ok());
        assert!(metrics.unwrap().len() > 0);
    }

    #[tokio::test]
    async fn test_task_submission() {
        let executor = TaskExecutor::new();
        let task = Task::new("test_task".to_string(), 5);

        let result = executor.submit(task).await;
        assert!(result.is_ok());

        let task_id = result.unwrap();
        let status = executor.status(&task_id).await;
        assert!(status.is_ok());
        assert!(status.unwrap().is_some());
    }

    #[tokio::test]
    async fn test_document_analysis() {
        let analyzer = DocumentAnalyzer::new();

        let result = analyzer
            .analyze(
                "test.md".to_string(),
                "markdown".to_string(),
                "# Test".to_string(),
            )
            .await;

        assert!(result.is_ok());

        let analysis = result.unwrap();
        assert_eq!(analysis.name, "test.md");
    }

    #[tokio::test]
    async fn test_profiler_snapshot() {
        let profiler = PerfProfiler::new();

        let result = profiler.snapshot().await;
        assert!(result.is_ok());

        let snapshot = result.unwrap();
        assert!(snapshot.timestamp > 0);
    }
}
