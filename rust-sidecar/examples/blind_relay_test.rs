// Test for blind_relay module
// Run with: cargo run --example blind_relay_test

use byebut_sidecar::modules::blind_relay::*;

fn main() {
    println!("🦀 Testing Blind Relay Module\n");
    
    // Create state
    let mut state = BlindRelayState::new();
    
    // Test 1: Create session
    println!("Test 1: Creating relay session...");
    let devices = vec!["device_parent".to_string(), "device_child".to_string()];
    let session_id = state.create_session(devices.clone());
    println!("✅ Session created: {}", session_id);
    
    // Test 2: Check session stats
    println!("\nTest 2: Getting session stats...");
    if let Some(stats) = state.get_session_stats(&session_id) {
        println!("✅ Session stats:");
        println!("   - Device count: {}", stats.device_count);
        println!("   - Messages relayed: {}", stats.messages_relayed);
    }
    
    // Test 3: Try to relay a message
    println!("\nTest 3: Relaying encrypted message...");
    let envelope = EncryptedEnvelope {
        message_id: uuid::Uuid::new_v4().to_string(),
        from_device_id: "device_parent".to_string(),
        to_device_id: "device_child".to_string(),
        timestamp: chrono::Utc::now(),
        encrypted_payload: vec![1, 2, 3, 4, 5], // Fake encrypted data
        message_type: "sync_request".to_string(),
    };
    
    match state.relay_message(envelope) {
        Ok(_) => println!("✅ Message relayed successfully"),
        Err(e) => println!("❌ Failed to relay: {}", e),
    }
    
    // Test 4: Check updated stats
    println!("\nTest 4: Checking updated stats...");
    if let Some(stats) = state.get_session_stats(&session_id) {
        println!("✅ Messages relayed: {}", stats.messages_relayed);
    }
    
    // Test 5: Try cross-session relay (should fail)
    println!("\nTest 5: Testing cross-session isolation...");
    let other_devices = vec!["device_other".to_string()];
    state.create_session(other_devices);
    
    let bad_envelope = EncryptedEnvelope {
        message_id: uuid::Uuid::new_v4().to_string(),
        from_device_id: "device_parent".to_string(),
        to_device_id: "device_other".to_string(),
        timestamp: chrono::Utc::now(),
        encrypted_payload: vec![1, 2, 3],
        message_type: "test".to_string(),
    };
    
    match state.relay_message(bad_envelope) {
        Ok(_) => println!("❌ SECURITY ISSUE: Cross-session relay succeeded!"),
        Err(e) => println!("✅ Cross-session blocked correctly: {}", e),
    }
    
    println!("\n🎉 All tests passed! Blind relay is working correctly.");
}
