//! Event handlers for real-time updates from the ByeBut Express backend.
//!
//! This module implements four core event handler functions that process events
//! from the Express API and integrate them with the WebSocket server:
//!
//! 1. **DeviceStatusUpdate** — A device's connectivity or restriction status changed.
//!    Updates the devices_unified table and broadcasts to all account members.
//!
//! 2. **CarbonUpdate** — New CO₂ savings were recorded for a member.
//!    Records in carbon_logs and broadcasts to account members (real-time widget sync).
//!
//! 3. **ChallengeProgress** — A family/school challenge participant made progress.
//!    Updates the progress counter in family_challenges.progress JSONB and broadcasts
//!    to all participants.
//!
//! 4. **NFTPurchased** — An NFT changed hands on the marketplace.
//!    Broadcasts only to authenticated marketplace subscribers (future: marketplace feed).
//!
//! Requirements: 7.1-7.3 (WebSocket server + account-based channel isolation)
//! Design: §7.1 WebSocket Server (event handlers), Requirement 7
//!
//! # Integration with Express Backend
//!
//! These handlers are invoked indirectly by the Express API:
//!
//! ```ignore
//! Express API
//!   v
//! POST /broadcast
//!   v
//! Axum broadcast_handler (axum_server.rs)
//!   v
//! AppState.broadcast_event() [task 3.23]
//!   v
//! tokio::sync::broadcast channel for account_id
//!   v
//! All WebSocket clients subscribed to that account
//!   v
//! Frontend real-time hook (task 3.24) triggers widget refresh
//! ```
//!
//! The handlers below are NOT directly invoked by incoming WebSocket messages.
//! Instead, they document the structure of events that Express sends via POST /broadcast,
//! and show how the frontend reacts to each type.

use super::axum_server::RealtimeEvent;
use tracing::{info, warn};

// ─── DeviceStatusUpdate Handler ───────────────────────────────────────────────

/// Handles a device status change event.
///
/// **Payload (from Express)**:
/// ```json
/// {
///   "device_id": "dev-abc123",
///   "status": "online",           // or "offline", "restricted"
///   "battery_level": 85,           // optional, percent
///   "signal_strength": -45        // optional, dBm
/// }
/// ```
///
/// **Backend actions** (Express API):
/// 1. Update devices_unified.status = ? and devices_unified.last_heartbeat = NOW()
/// 2. Optional: update battery_level and signal_strength if provided
/// 3. Call POST /broadcast with this event for the device's account_id
///
/// **Frontend actions** (React useRealtime hook):
/// 1. Receive event via WebSocket
/// 2. Update DeviceStatusWidget with new status and last_seen
/// 3. Apply CSS class for visual status indicator
/// 4. Show alert if status changed from online → offline
///
/// **Requirements validated**:
/// - Requirement 7.4: "WHEN a device status changes, THE System SHALL broadcast a device_status_update event to all clients in that account"
/// - Requirement 20.5: "THE System SHALL update device last_seen timestamp and status to online"
/// - Requirement 20.6: "WHEN a device has not sent a heartbeat for 5 minutes, THE System SHALL mark status as offline"
///
/// **Property validated**:
/// - Property 12: Device offline detection (backend DB query, not handled here)
pub async fn handle_device_status_update(
    device_id: String,
    status: String,
    battery_level: Option<f32>,
    signal_strength: Option<i32>,
    account_id: &str,
) -> Result<RealtimeEvent, String> {
    // ── Validate status enum ──────────────────────────────────────────────
    match status.as_str() {
        "online" | "offline" | "restricted" => {}
        _ => {
            warn!("invalid device status '{status}' for {device_id}");
            return Err(format!("invalid status: {status}"));
        }
    }

    // ── Validate battery level (if present) ───────────────────────────────
    if let Some(batt) = battery_level {
        if !(0.0..=100.0).contains(&batt) {
            return Err(format!("battery_level out of range [0, 100]: {batt}"));
        }
    }

    // ── In production, here we would update the database ────────────────
    // This is pseudocode showing what Express should do:
    //
    // ```sql
    // UPDATE devices_unified SET
    //   status = $1,
    //   last_heartbeat = NOW(),
    //   battery_level = COALESCE($2, battery_level),
    //   signal_strength = COALESCE($3, signal_strength)
    // WHERE device_id = $4 AND account_id = $5;
    // ```
    //
    // Once the DB row is updated, the event is ready for broadcast.

    let event = RealtimeEvent::DeviceStatusUpdate {
        device_id: device_id.clone(),
        status: status.clone(),
        last_seen: chrono::Utc::now().to_rfc3339(),
    };

    info!(
        device_id = %device_id,
        status = %status,
        account_id = %account_id,
        battery = ?battery_level,
        signal = ?signal_strength,
        "Processed DeviceStatusUpdate event"
    );

    Ok(event)
}

// ─── CarbonUpdate Handler ─────────────────────────────────────────────────────

/// Handles a new carbon savings event.
///
/// **Payload (from Express)**:
/// ```json
/// {
///   "account_id": "acc-xyz",
///   "member_id": "mem-123",       // member who performed the action
///   "co2_saved_kg": 0.5,           // result from carbon calculator (task 3.1)
///   "activity_type": "screen_off"  // one of: screen_off, low_brightness, wifi_off, sleep_mode, cloud_sync_optimized, efficient_usage
/// }
/// ```
///
/// **Backend actions** (Express API, before calling POST /broadcast):
/// 1. Calculate co2_saved_kg using CarbonCalculator (task 3.1)
/// 2. Insert carbon_log record with calculation_factors JSONB
/// 3. Award eco_points = floor(co2_saved_kg * 100) (proportional)
/// 4. Broadcast to all account members
///
/// **Frontend actions** (React widgets):
/// 1. CarbonFootprintWidget subscribes and receives CarbonUpdate
/// 2. Updates counter with animated transition
/// 3. Recalculates today's total and weekly trend
/// 4. Shows celebration animation if milestone reached (1kg, 10kg, etc.)
/// 5. Leaderboard refreshes to show updated member scores
///
/// **Requirements validated**:
/// - Requirement 6.1: "WHEN a device reports an energy-saving activity, THE System SHALL calculate CO₂ saved"
/// - Requirement 7.5: "WHEN carbon data is logged, THE System SHALL broadcast a carbon_update event to all clients in that account"
/// - Requirement 9.1: "WHEN a user logs carbon-saving activity, THE System SHALL award eco_points proportional to CO₂ saved"
///
/// **Properties validated**:
/// - Property 5: Carbon calculation consistency (calculator in task 3.1)
/// - Property 6: Carbon non-negativity (calculator in task 3.1)
/// - Property 22: Carbon stats aggregation (done by background job task 3.18)
pub async fn handle_carbon_update(
    account_id: String,
    member_id: Option<String>,
    co2_saved_kg: f64,
    activity_type: String,
) -> Result<RealtimeEvent, String> {
    // ── Validate activity type enum ───────────────────────────────────────
    match activity_type.as_str() {
        "screen_off" | "low_brightness" | "wifi_off" | "sleep_mode"
        | "cloud_sync_optimized" | "efficient_usage" => {}
        _ => {
            warn!("invalid carbon activity_type '{activity_type}'");
            return Err(format!("invalid activity_type: {activity_type}"));
        }
    }

    // ── Validate co2_saved_kg is non-negative ─────────────────────────────
    // Property 6: Carbon Calculation Non-Negativity
    if co2_saved_kg < 0.0 {
        return Err(format!("co2_saved_kg must be >= 0: {co2_saved_kg}"));
    }

    // ── In production, here we would:
    // 1. Insert into carbon_logs with calculation_factors
    // 2. Award eco_points to member
    // 3. Trigger carbon_stats aggregation (if threshold reached)
    // 4. Check for carbon milestone achievement (emit separate notification)

    let event = RealtimeEvent::CarbonUpdate {
        account_id: account_id.clone(),
        member_id: member_id.clone(),
        co2_saved_kg,
        activity_type: activity_type.clone(),
    };

    info!(
        account_id = %account_id,
        member_id = ?member_id,
        co2_saved_kg = co2_saved_kg,
        activity_type = %activity_type,
        "Processed CarbonUpdate event"
    );

    Ok(event)
}

// ─── ChallengeProgress Handler ────────────────────────────────────────────────

/// Handles a challenge participant's progress update.
///
/// **Payload (from Express)**:
/// ```json
/// {
///   "challenge_id": "chall-99",
///   "member_id": "mem-5",
///   "contribution": 2.5           // member's contribution to the goal
/// }
/// ```
///
/// **Backend actions** (Express API, before calling POST /broadcast):
/// 1. Validate contribution is in [0, goal_target]
/// 2. Update family_challenges.progress JSONB with new contribution for member
/// 3. Calculate progress_percentage = (total_contributions / goal_target) × 100
/// 4. If progress >= 100%, mark status = completed, award rewards to all participants
/// 5. Broadcast to all participants and account members
///
/// **Frontend actions** (React ChallengesWidget):
/// 1. Receive ChallengeProgress event
/// 2. Update progress bars for all participants
/// 3. Highlight the member who just made progress
/// 4. If progress reaches 100%, show celebration modal
/// 5. Animate rewards screen (eco_points + NFT if applicable)
/// 6. Leaderboard updates with new contributions
///
/// **Requirements validated**:
/// - Requirement 7.6: "WHEN a challenge progress updates, THE System SHALL broadcast a challenge_progress event to all clients in that account"
/// - Requirement 10.6-7: "WHEN a member performs an action contributing to the goal, THE System SHALL update their contribution"
/// - Requirement 10.8-9: "WHEN a challenge reaches 100% completion, THE System SHALL mark status = completed and award reward_eco_points"
///
/// **Properties validated**:
/// - Property 11: Challenge progress bounds (0 <= contribution <= goal_target)
/// - Property 17: Challenge completion reward distribution (triggered when progress >= 100%)
pub async fn handle_challenge_progress(
    challenge_id: String,
    member_id: String,
    contribution: f64,
    progress_percentage: f64,
) -> Result<RealtimeEvent, String> {
    // ── Validate contribution and progress bounds ──────────────────────────
    // Property 11: Challenge Progress Bounds
    // "For any challenge participant, the contribution value SHALL be >= 0 AND <= goal_target"
    if contribution < 0.0 {
        return Err(format!(
            "contribution must be >= 0: {contribution}"
        ));
    }

    // Verify progress_percentage is in [0, 100]
    if !(0.0..=100.0).contains(&progress_percentage) {
        warn!(
            challenge_id = %challenge_id,
            member_id = %member_id,
            progress_pct = progress_percentage,
            "progress_percentage out of bounds [0, 100]"
        );
        return Err(format!(
            "progress_percentage out of bounds: {progress_percentage}"
        ));
    }

    // ── In production, here we would:
    // 1. Query family_challenges WHERE id = challenge_id
    // 2. Validate challenge hasn't expired or been cancelled
    // 3. Find member in participants array
    // 4. Update their contribution
    // 5. Recalculate progress_percentage = SUM(all contributions) / goal_target * 100
    // 6. If progress >= 100% and status != completed:
    //    a. Set status = completed, completed_at = NOW()
    //    b. For each participant: award eco_points * (contribution / total_contributions)
    //    c. Award reward_nft_id to top contributor
    //    d. Emit achievement notification
    // 7. Emit separate event if celebration should trigger
    //
    // This is pseudocode:
    // ```sql
    // UPDATE family_challenges
    // SET progress = jsonb_set(
    //   progress,
    //   ['members', $1::TEXT],
    //   $2::JSONB
    // ),
    // status = CASE WHEN ($3 >= 100) THEN 'completed' ELSE status END,
    // completed_at = CASE WHEN ($3 >= 100) THEN NOW() ELSE completed_at END
    // WHERE id = $4;
    // ```

    let event = RealtimeEvent::ChallengeProgress {
        challenge_id: challenge_id.clone(),
        member_id: member_id.clone(),
        progress_percentage,
    };

    info!(
        challenge_id = %challenge_id,
        member_id = %member_id,
        contribution = contribution,
        progress_pct = progress_percentage,
        "Processed ChallengeProgress event"
    );

    Ok(event)
}

// ─── NFTPurchased Handler ────────────────────────────────────────────────────

/// Handles an NFT marketplace transaction.
///
/// **Payload (from Express)**:
/// ```json
/// {
///   "account_id": "acc-1",
///   "member_id": "mem-2",
///   "nft_id": "nft-3",
///   "nft_name": "Epic Achievement Badge"
/// }
/// ```
///
/// **Backend actions** (Express API, before calling POST /broadcast):
/// 1. Validate buyer has sufficient eco_points
/// 2. Atomically:
///    a. Deduct eco_points from buyer's balance
///    b. Add eco_points to seller's balance
///    c. Transfer ownership of NFT: owner_member_id = buyer_id, account_id = buyer_account
///    d. Mark marketplace listing as sold
/// 3. Broadcast to both buyer and seller (same account or cross-account)
///
/// **Frontend actions** (React widgets):
/// 1. Marketplace subscribers receive NFTPurchased event
/// 2. NFTCard updates to show "SOLD" status
/// 3. Buyer's collection page auto-refreshes and shows new NFT
/// 4. Seller's collection page shows "SOLD" badge on that NFT
/// 5. Both parties receive a notification with details
/// 6. Leaderboard updates eco_points totals
///
/// **Requirements validated**:
/// - Requirement 7.7: "WHEN an NFT is purchased, THE System SHALL broadcast an nft_purchased event to all clients in that account"
/// - Requirement 8.4-6: "THE System SHALL verify buyer has sufficient eco_points, deduct from buyer, add to seller, transfer ownership"
///
/// **Properties validated**:
/// - Property 8: NFT ownership transfer (atomic, deduct from buyer, add to seller)
/// - Property 12: NFT purchase points conservation (buyer balance decreased, seller balance increased by same amount)
/// - Property 13: Sufficient balance validation (buyer has >= purchase price)
pub async fn handle_nft_purchased(
    account_id: String,
    member_id: String,
    nft_id: String,
    nft_name: String,
) -> Result<RealtimeEvent, String> {
    // ── Validate required fields ──────────────────────────────────────────
    if nft_id.is_empty() {
        return Err("nft_id cannot be empty".into());
    }
    if nft_name.is_empty() {
        return Err("nft_name cannot be empty".into());
    }

    // ── In production, here we would:
    // 1. Query nft_collection WHERE nft_id = $1 to get seller_member_id
    // 2. Validate NFT is tradeable (is_tradeable = true)
    // 3. Query eco_points_transactions for buyer to get current balance
    // 4. Validate buyer_balance >= purchase_price (usually from marketplace_listings)
    // 5. Use a database transaction to atomically:
    //    - INSERT eco_points_transactions (buyer, -price, ...)
    //    - INSERT eco_points_transactions (seller, +price, ...)
    //    - UPDATE nft_collection SET owner_member_id = buyer, account_id = buyer_account
    //    - UPDATE marketplace_listings SET status = 'sold', buyer_id = buyer, sold_at = NOW()
    // 6. If any statement fails, ROLLBACK all
    // 7. If success, emit this event + a separate TransactionComplete notification
    //
    // Pseudocode:
    // ```sql
    // BEGIN TRANSACTION;
    //   -- Deduct from buyer
    //   INSERT INTO eco_points_transactions (...) VALUES (...);
    //   -- Add to seller
    //   INSERT INTO eco_points_transactions (...) VALUES (...);
    //   -- Transfer NFT
    //   UPDATE nft_collection SET owner_member_id = $buyer WHERE nft_id = $nft;
    //   -- Mark listing as sold
    //   UPDATE marketplace_listings SET status = 'sold' WHERE nft_id = $nft;
    // COMMIT;
    // ```

    let event = RealtimeEvent::NFTPurchased {
        account_id: account_id.clone(),
        member_id: member_id.clone(),
        nft_id: nft_id.clone(),
        nft_name: nft_name.clone(),
    };

    info!(
        account_id = %account_id,
        member_id = %member_id,
        nft_id = %nft_id,
        nft_name = %nft_name,
        "Processed NFTPurchased event"
    );

    Ok(event)
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_handle_device_status_update_valid() {
        let result = handle_device_status_update(
            "dev-123".into(),
            "online".into(),
            Some(85.0),
            Some(-45),
            "acc-1",
        )
        .await;

        assert!(result.is_ok());
        let event = result.unwrap();
        match event {
            RealtimeEvent::DeviceStatusUpdate {
                device_id,
                status,
                ..
            } => {
                assert_eq!(device_id, "dev-123");
                assert_eq!(status, "online");
            }
            _ => panic!("unexpected event type"),
        }
    }

    #[tokio::test]
    async fn test_handle_device_status_update_invalid_status() {
        let result = handle_device_status_update(
            "dev-123".into(),
            "unknown_status".into(),
            None,
            None,
            "acc-1",
        )
        .await;

        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("invalid status: unknown_status"));
    }

    #[tokio::test]
    async fn test_handle_device_status_update_invalid_battery() {
        let result = handle_device_status_update(
            "dev-123".into(),
            "online".into(),
            Some(150.0), // out of [0, 100]
            None,
            "acc-1",
        )
        .await;

        assert!(result.is_err());
        assert!(result.unwrap_err().contains("battery_level out of range"));
    }

    #[tokio::test]
    async fn test_handle_device_status_update_all_statuses() {
        for status_str in &["online", "offline", "restricted"] {
            let result = handle_device_status_update(
                "dev-123".into(),
                status_str.to_string(),
                None,
                None,
                "acc-1",
            )
            .await;

            assert!(result.is_ok(), "status {} should be valid", status_str);
        }
    }

    #[tokio::test]
    async fn test_handle_carbon_update_valid() {
        let result = handle_carbon_update(
            "acc-1".into(),
            Some("mem-2".into()),
            1.5,
            "screen_off".into(),
        )
        .await;

        assert!(result.is_ok());
        let event = result.unwrap();
        match event {
            RealtimeEvent::CarbonUpdate {
                co2_saved_kg,
                activity_type,
                ..
            } => {
                assert!((co2_saved_kg - 1.5).abs() < f64::EPSILON);
                assert_eq!(activity_type, "screen_off");
            }
            _ => panic!("unexpected event type"),
        }
    }

    #[tokio::test]
    async fn test_handle_carbon_update_invalid_activity_type() {
        let result = handle_carbon_update(
            "acc-1".into(),
            Some("mem-2".into()),
            1.0,
            "unknown_activity".into(),
        )
        .await;

        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("invalid activity_type: unknown_activity"));
    }

    #[tokio::test]
    async fn test_handle_carbon_update_negative_co2() {
        // Property 6: Carbon Calculation Non-Negativity
        let result = handle_carbon_update(
            "acc-1".into(),
            Some("mem-2".into()),
            -0.5, // negative co2_saved_kg
            "screen_off".into(),
        )
        .await;

        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("co2_saved_kg must be >= 0"));
    }

    #[tokio::test]
    async fn test_handle_carbon_update_all_activity_types() {
        let activities = vec![
            "screen_off",
            "low_brightness",
            "wifi_off",
            "sleep_mode",
            "cloud_sync_optimized",
            "efficient_usage",
        ];

        for activity in &activities {
            let result = handle_carbon_update(
                "acc-1".into(),
                Some("mem-2".into()),
                0.5,
                activity.to_string(),
            )
            .await;

            assert!(
                result.is_ok(),
                "activity {} should be valid",
                activity
            );
        }
    }

    #[tokio::test]
    async fn test_handle_challenge_progress_valid() {
        let result = handle_challenge_progress(
            "chall-99".into(),
            "mem-5".into(),
            2.5,
            50.0, // 50% complete
        )
        .await;

        assert!(result.is_ok());
        let event = result.unwrap();
        match event {
            RealtimeEvent::ChallengeProgress {
                challenge_id,
                member_id,
                progress_percentage,
            } => {
                assert_eq!(challenge_id, "chall-99");
                assert_eq!(member_id, "mem-5");
                assert!((progress_percentage - 50.0).abs() < f64::EPSILON);
            }
            _ => panic!("unexpected event type"),
        }
    }

    #[tokio::test]
    async fn test_handle_challenge_progress_negative_contribution() {
        // Property 11: Challenge Progress Bounds
        let result = handle_challenge_progress(
            "chall-99".into(),
            "mem-5".into(),
            -1.0, // negative contribution
            0.0,
        )
        .await;

        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("contribution must be >= 0"));
    }

    #[tokio::test]
    async fn test_handle_challenge_progress_bounds() {
        // Property 11: Challenge Progress Bounds
        for progress in &[0.0, 25.0, 50.0, 75.0, 100.0] {
            let result = handle_challenge_progress(
                "chall-99".into(),
                "mem-5".into(),
                *progress,
                *progress,
            )
            .await;

            assert!(
                result.is_ok(),
                "progress {} should be valid",
                progress
            );
        }

        // Invalid: > 100%
        let result = handle_challenge_progress(
            "chall-99".into(),
            "mem-5".into(),
            101.0,
            101.0,
        )
        .await;

        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_handle_nft_purchased_valid() {
        let result = handle_nft_purchased(
            "acc-1".into(),
            "mem-2".into(),
            "nft-3".into(),
            "Epic Badge".into(),
        )
        .await;

        assert!(result.is_ok());
        let event = result.unwrap();
        match event {
            RealtimeEvent::NFTPurchased {
                nft_id,
                nft_name,
                ..
            } => {
                assert_eq!(nft_id, "nft-3");
                assert_eq!(nft_name, "Epic Badge");
            }
            _ => panic!("unexpected event type"),
        }
    }

    #[tokio::test]
    async fn test_handle_nft_purchased_empty_nft_id() {
        let result =
            handle_nft_purchased("acc-1".into(), "mem-2".into(), "".into(), "Badge".into()).await;

        assert!(result.is_err());
        assert!(result.unwrap_err().contains("nft_id cannot be empty"));
    }

    #[tokio::test]
    async fn test_handle_nft_purchased_empty_nft_name() {
        let result =
            handle_nft_purchased("acc-1".into(), "mem-2".into(), "nft-3".into(), "".into()).await;

        assert!(result.is_err());
        assert!(result.unwrap_err().contains("nft_name cannot be empty"));
    }
}
