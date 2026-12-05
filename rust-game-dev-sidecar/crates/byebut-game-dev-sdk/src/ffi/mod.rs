//! FFI surface for game engine integration
//!
//! All functions are extern "C" with repr(C) types for C ABI compatibility
//! This surface is called by Unity (C# P/Invoke) and Unreal (C++ wrappers)

use std::ffi::{CStr, CString};
use std::os::raw::{c_char, c_int, c_void};
use std::ptr;

use crate::core::engine_bridge::{
    CharacterConsistencyBridge, CodeGenBridge, SovereignRenderBridge,
};

// ============================================================================
// TYPES
// ============================================================================

#[repr(C)]
pub struct SovereignRenderConfig {
    pub prompt: *const c_char,
    pub output_type: *const c_char,
    pub format: *const c_char,
    pub duration_secs: u32,
    pub quality: *const c_char,
    pub with_audio: bool,
    pub custom_width: u32,
    pub custom_height: u32,
}

#[repr(C)]
pub struct CharacterConsistencyConfig {
    pub frames_data: *const u8,
    pub frame_count: c_int,
    pub width: c_int,
    pub height: c_int,
}

#[repr(C)]
pub struct CodeGenConfig {
    pub prompt: *const c_char,
    pub language: *const c_char,
    pub context: *const c_char,
}

// ============================================================================
// SOVEREIGN RENDER ENGINE
// ============================================================================

#[no_mangle]
pub extern "C" fn byebut_sovereign_render_new(
    prompt: *const c_char,
    output_type: *const c_char,
    format: *const c_char,
    duration_secs: u32,
    quality: *const c_char,
    with_audio: bool,
    custom_width: u32,
    custom_height: u32,
) -> *mut c_void {
    // Convert C strings to Rust strings
    let prompt_str = unsafe { CStr::from_ptr(prompt) }.to_str().unwrap_or("");
    let output_type_str = unsafe { CStr::from_ptr(output_type) }
        .to_str()
        .unwrap_or("image");
    let format_str = unsafe { CStr::from_ptr(format) }
        .to_str()
        .unwrap_or("square");
    let quality_str = unsafe { CStr::from_ptr(quality) }
        .to_str()
        .unwrap_or("cinematic");

    // TODO: Create SovereignRequest and bridge to rust-media-sidecar
    // For now, create a placeholder bridge
    let bridge = Box::new(SovereignRenderBridge::new(
        prompt_str.to_string(),
        output_type_str.to_string(),
        format_str.to_string(),
        duration_secs,
        quality_str.to_string(),
        with_audio,
        custom_width,
        custom_height,
    ));

    Box::into_raw(bridge) as *mut c_void
}

#[no_mangle]
pub extern "C" fn byebut_sovereign_render_free(handle: *mut c_void) {
    if !handle.is_null() {
        unsafe {
            let _ = Box::from_raw(handle as *mut SovereignRenderBridge);
        }
    }
}

#[no_mangle]
pub extern "C" fn byebut_sovereign_render_execute(
    handle: *mut c_void,
    out_bytes: *mut u8,
    out_len: *mut c_int,
    out_width: *mut c_int,
    out_height: *mut c_int,
) -> c_int {
    if handle.is_null() {
        return -1;
    }

    unsafe {
        let bridge = &mut *(handle as *mut SovereignRenderBridge);
        let result = bridge.execute();

        match result {
            Ok(bytes) => {
                let len = bytes.len() as c_int;
                if !out_bytes.is_null() && len > 0 {
                    ptr::copy_nonoverlapping(bytes.as_ptr(), out_bytes, len as usize);
                }
                if !out_len.is_null() {
                    *out_len = len;
                }
                if !out_width.is_null() {
                    *out_width = bridge.width as c_int;
                }
                if !out_height.is_null() {
                    *out_height = bridge.height as c_int;
                }
                0 // Success
            }
            Err(e) => {
                tracing::error!("Sovereign render failed: {}", e);
                -2 // Error
            }
        }
    }
}

// ============================================================================
// CHARACTER CONSISTENCY ENGINE
// ============================================================================

#[no_mangle]
pub extern "C" fn byebut_character_consistency_new() -> *mut c_void {
    let bridge = Box::new(CharacterConsistencyBridge::new());
    Box::into_raw(bridge) as *mut c_void
}

#[no_mangle]
pub extern "C" fn byebut_character_consistency_free(handle: *mut c_void) {
    if !handle.is_null() {
        unsafe {
            let _ = Box::from_raw(handle as *mut CharacterConsistencyBridge);
        }
    }
}

#[no_mangle]
pub extern "C" fn byebut_character_consistency_check(
    handle: *mut c_void,
    frames_data: *const u8,
    frame_count: c_int,
    width: c_int,
    height: c_int,
    consistency_score: *mut f32,
) -> c_int {
    if handle.is_null() {
        return -1;
    }

    unsafe {
        let bridge = &mut *(handle as *mut CharacterConsistencyBridge);
        let result = bridge.check_consistency(frames_data, frame_count, width, height);

        match result {
            Ok(score) => {
                if !consistency_score.is_null() {
                    *consistency_score = score;
                }
                0 // Success
            }
            Err(e) => {
                tracing::error!("Character consistency check failed: {}", e);
                -2 // Error
            }
        }
    }
}

// ============================================================================
// CODE GENERATOR
// ============================================================================

#[no_mangle]
pub extern "C" fn byebut_code_gen_new() -> *mut c_void {
    let bridge = Box::new(CodeGenBridge::new());
    Box::into_raw(bridge) as *mut c_void
}

#[no_mangle]
pub extern "C" fn byebut_code_gen_free(handle: *mut c_void) {
    if !handle.is_null() {
        unsafe {
            let _ = Box::from_raw(handle as *mut CodeGenBridge);
        }
    }
}

#[no_mangle]
pub extern "C" fn byebut_code_gen_generate(
    handle: *mut c_void,
    prompt: *const c_char,
    language: *const c_char,
    context: *const c_char,
    out_code: *mut c_char,
    out_len: *mut c_int,
) -> c_int {
    if handle.is_null() {
        return -1;
    }

    let prompt_str = unsafe { CStr::from_ptr(prompt) }.to_str().unwrap_or("");
    let language_str = unsafe { CStr::from_ptr(language) }
        .to_str()
        .unwrap_or("csharp");
    let context_str = unsafe { CStr::from_ptr(context) }.to_str().unwrap_or("");

    unsafe {
        let bridge = &mut *(handle as *mut CodeGenBridge);
        let result = bridge.generate(prompt_str, language_str, context_str);

        match result {
            Ok(code) => {
                let code_cstring = CString::new(code).unwrap_or_else(|_| CString::new("").unwrap());
                let len = code_cstring.as_bytes().len() as c_int;
                if !out_code.is_null() {
                    ptr::copy_nonoverlapping(code_cstring.as_ptr(), out_code, len as usize);
                }
                if !out_len.is_null() {
                    *out_len = len;
                }
                0 // Success
            }
            Err(e) => {
                tracing::error!("Code generation failed: {}", e);
                -2 // Error
            }
        }
    }
}
