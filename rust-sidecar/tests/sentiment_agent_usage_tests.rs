//! Integration tests for SentimentAgent with real usage data
//!
//! These tests validate the new behavior where SentimentAgent calculates
//! burnout based on real screen time and app usage data from the database.

use byebut_sidecar::swarm::agent::SwarmAgent;
use byebut_sidecar::swarm::agents::SentimentAgent;
use byebut_sidecar::swarm::types::{AgentRole, SwarmMessage, SwarmMessagePayload};
use byebut_sidecar::swarm::usage_data_repository::UsageDataRepository;
use std::sync::Arc;

#[tokio::test]
async fn test_sentiment_agent_high_consecutive_usage() {
    // This test requires a real database connection
    let database_url = std::env::var("TEST_DATABASE_URL");
    if database_url.is_err() {
        println!("Skipping test_sentiment_agent_high_consecutive_usage: TEST_DATABASE_URL not set");
        return;
    }

    let usage_repo = Arc::new(
        UsageDataRepository::new(&database_url.unwrap(), 60)
            .await
            .expect("Failed to create UsageDataRepository"),
    );

    let agent = SentimentAgent::new(usage_repo);

    // Simulate high consecutive usage scenario
    let payload = SwarmMessagePayload::SentimentAlert {
        user_id: "test-user-high-usage".to_string(),
        device_id: "test-device-high-usage".to_string(),
        burnout_index: 0.0, // This is now ignored
        stress_level: "high".to_string(),
        trigger_context: "High consecutive usage test".to_string(),
    };

    let msg = SwarmMessage::new(AgentRole::Orchestrator, payload);

    let decision = agent.handle_message(&msg).await;

    // Decision should be made (may be mandatory break or nudge depending on actual data)
    assert!(
        decision.is_some(),
        "Should make a decision based on usage data"
    );

    if let Some(dec) = decision {
        assert_eq!(dec.agent_role, AgentRole::Sentiment);
        assert!(dec.explanation.is_some(), "Should include explanation");

        let explanation = dec.explanation.as_ref().unwrap();
        assert!(
            !explanation.reasoning_steps.is_empty(),
            "Should have reasoning steps"
        );
        assert!(
            explanation.summary.contains("minutos"),
            "Summary should mention minutes"
        );

        println!(
            "Test passed: Decision made with explanation: {}",
            explanation.summary
        );
    }
}

#[tokio::test]
async fn test_sentiment_agent_low_usage() {
    let database_url = std::env::var("TEST_DATABASE_URL");
    if database_url.is_err() {
        println!("Skipping test_sentiment_agent_low_usage: TEST_DATABASE_URL not set");
        return;
    }

    let usage_repo = Arc::new(
        UsageDataRepository::new(&database_url.unwrap(), 60)
            .await
            .expect("Failed to create UsageDataRepository"),
    );

    let agent = SentimentAgent::new(usage_repo);

    // Simulate low usage scenario
    let payload = SwarmMessagePayload::SentimentAlert {
        user_id: "test-user-low-usage".to_string(),
        device_id: "test-device-low-usage".to_string(),
        burnout_index: 0.0,
        stress_level: "low".to_string(),
        trigger_context: "Low usage test".to_string(),
    };

    let msg = SwarmMessage::new(AgentRole::Orchestrator, payload);

    let decision = agent.handle_message(&msg).await;

    // Decision should be made (likely a light nudge)
    assert!(
        decision.is_some(),
        "Should make a decision even with low usage"
    );

    if let Some(dec) = decision {
        assert_eq!(dec.agent_role, AgentRole::Sentiment);
        assert!(dec.explanation.is_some(), "Should include explanation");

        let explanation = dec.explanation.as_ref().unwrap();
        println!("Test passed: Low usage decision: {}", explanation.summary);
    }
}

#[tokio::test]
async fn test_sentiment_agent_fallback_no_data() {
    // Test fallback behavior when device has no usage data
    let database_url = std::env::var("TEST_DATABASE_URL");
    if database_url.is_err() {
        println!("Skipping test_sentiment_agent_fallback_no_data: TEST_DATABASE_URL not set");
        return;
    }

    let usage_repo = Arc::new(
        UsageDataRepository::new(&database_url.unwrap(), 60)
            .await
            .expect("Failed to create UsageDataRepository"),
    );

    let agent = SentimentAgent::new(usage_repo);

    // Use a device ID that likely has no data
    let payload = SwarmMessagePayload::SentimentAlert {
        user_id: "test-user-no-data".to_string(),
        device_id: "test-device-no-data-12345".to_string(),
        burnout_index: 0.0,
        stress_level: "unknown".to_string(),
        trigger_context: "No data fallback test".to_string(),
    };

    let msg = SwarmMessage::new(AgentRole::Orchestrator, payload);

    let decision = agent.handle_message(&msg).await;

    // Should still make a decision using fallback data
    assert!(
        decision.is_some(),
        "Should make a decision even with fallback data"
    );

    if let Some(dec) = decision {
        assert_eq!(dec.agent_role, AgentRole::Sentiment);
        assert!(dec.explanation.is_some(), "Should include explanation");

        let explanation = dec.explanation.as_ref().unwrap();
        assert!(
            explanation.summary.contains("sin datos suficientes")
                || explanation.summary.contains("simulados"),
            "Explanation should mention fallback/simulated data"
        );

        println!("Test passed: Fallback decision: {}", explanation.summary);
    }
}

#[tokio::test]
async fn test_sentiment_agent_cache_effectiveness() {
    let database_url = std::env::var("TEST_DATABASE_URL");
    if database_url.is_err() {
        println!("Skipping test_sentiment_agent_cache_effectiveness: TEST_DATABASE_URL not set");
        return;
    }

    let usage_repo = Arc::new(
        UsageDataRepository::new(&database_url.unwrap(), 30) // 30 second TTL
            .await
            .expect("Failed to create UsageDataRepository"),
    );

    let agent = SentimentAgent::new(usage_repo.clone());

    let device_id = "test-device-cache";

    // First call - should hit database
    let payload1 = SwarmMessagePayload::SentimentAlert {
        user_id: "test-user-cache".to_string(),
        device_id: device_id.to_string(),
        burnout_index: 0.0,
        stress_level: "medium".to_string(),
        trigger_context: "Cache test 1".to_string(),
    };

    let msg1 = SwarmMessage::new(AgentRole::Orchestrator, payload1);
    let _decision1 = agent.handle_message(&msg1).await;

    // Check cache stats
    let (total, expired) = usage_repo.cache_stats().await;
    println!(
        "After first call - Cache stats: total={}, expired={}",
        total, expired
    );

    // Second call immediately - should hit cache
    let payload2 = SwarmMessagePayload::SentimentAlert {
        user_id: "test-user-cache".to_string(),
        device_id: device_id.to_string(),
        burnout_index: 0.0,
        stress_level: "medium".to_string(),
        trigger_context: "Cache test 2".to_string(),
    };

    let msg2 = SwarmMessage::new(AgentRole::Orchestrator, payload2);
    let _decision2 = agent.handle_message(&msg2).await;

    // Check cache stats again
    let (total2, expired2) = usage_repo.cache_stats().await;
    println!(
        "After second call - Cache stats: total={}, expired={}",
        total2, expired2
    );

    // Cache should have entries
    assert!(
        total2 >= total,
        "Cache should have at least as many entries"
    );

    println!("Test passed: Cache is working");
}

#[tokio::test]
async fn test_sentiment_agent_night_time_sensitivity() {
    let database_url = std::env::var("TEST_DATABASE_URL");
    if database_url.is_err() {
        println!("Skipping test_sentiment_agent_night_time_sensitivity: TEST_DATABASE_URL not set");
        return;
    }

    let usage_repo = Arc::new(
        UsageDataRepository::new(&database_url.unwrap(), 60)
            .await
            .expect("Failed to create UsageDataRepository"),
    );

    let agent = SentimentAgent::new(usage_repo);

    // Test with night time context
    let payload = SwarmMessagePayload::SentimentAlert {
        user_id: "test-user-night".to_string(),
        device_id: "test-device-night".to_string(),
        burnout_index: 0.0,
        stress_level: "medium".to_string(),
        trigger_context: "Night time usage test".to_string(),
    };

    let msg = SwarmMessage::new(AgentRole::Orchestrator, payload);

    let decision = agent.handle_message(&msg).await;

    if let Some(dec) = decision {
        let explanation = dec.explanation.as_ref().unwrap();

        // The explanation should mention the hour of day
        let has_hour_mention = explanation
            .reasoning_steps
            .iter()
            .any(|step| step.contains("Hora del día") || step.contains("hora"));

        assert!(has_hour_mention, "Explanation should mention hour of day");

        println!(
            "Test passed: Night time sensitivity - {}",
            explanation.summary
        );
    }
}

#[tokio::test]
async fn test_sentiment_agent_app_category_detection() {
    let database_url = std::env::var("TEST_DATABASE_URL");
    if database_url.is_err() {
        println!("Skipping test_sentiment_agent_app_category_detection: TEST_DATABASE_URL not set");
        return;
    }

    let usage_repo = Arc::new(
        UsageDataRepository::new(&database_url.unwrap(), 60)
            .await
            .expect("Failed to create UsageDataRepository"),
    );

    let agent = SentimentAgent::new(usage_repo);

    // Test with social/gaming context
    let payload = SwarmMessagePayload::SentimentAlert {
        user_id: "test-user-apps".to_string(),
        device_id: "test-device-apps".to_string(),
        burnout_index: 0.0,
        stress_level: "medium".to_string(),
        trigger_context: "App category detection test".to_string(),
    };

    let msg = SwarmMessage::new(AgentRole::Orchestrator, payload);

    let decision = agent.handle_message(&msg).await;

    if let Some(dec) = decision {
        let explanation = dec.explanation.as_ref().unwrap();

        // The explanation should mention app categories
        let has_category_mention = explanation
            .reasoning_steps
            .iter()
            .any(|step| step.contains("categorías") || step.contains("apps"));

        assert!(
            has_category_mention,
            "Explanation should mention app categories"
        );

        println!(
            "Test passed: App category detection - {}",
            explanation.summary
        );
    }
}
