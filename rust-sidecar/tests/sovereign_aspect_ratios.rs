use byebut_sidecar::modules::media_generation::SovereignRequest;

#[test]
fn sovereign_formats_produce_the_documented_aspect_ratios() {
    let presets = [
        ("square", 1, 1),
        ("hd", 16, 9),
        ("portrait", 4, 7),
        ("story", 9, 16),
        ("1:3", 1, 3),
        ("3:1", 3, 1),
        ("2:1", 2, 1),
        ("1:2", 1, 2),
    ];

    for (format, expected_width_ratio, expected_height_ratio) in presets {
        let request = SovereignRequest {
            format: format.to_string(),
            ..Default::default()
        };
        let (width, height) = request.dimensions();
        assert!(width <= 2048, "{format} exceeds max width");
        assert!(height <= 2048, "{format} exceeds max height");
        assert_eq!(
            width * expected_height_ratio,
            height * expected_width_ratio,
            "{format} has incorrect aspect ratio"
        );
    }
}

#[test]
fn custom_dimensions_are_clamped_and_even() {
    let cases = [
        ((None, None), (1024, 1024)),
        ((Some(1), Some(1)), (64, 64)),
        ((Some(65), Some(127)), (66, 128)),
        ((Some(2047), Some(2047)), (2048, 2048)),
        ((Some(u32::MAX), Some(u32::MAX)), (2048, 2048)),
    ];

    for ((custom_width, custom_height), expected) in cases {
        let request = SovereignRequest {
            format: "custom".to_string(),
            custom_width,
            custom_height,
            ..Default::default()
        };
        let dimensions = request.dimensions();
        assert_eq!(dimensions, expected);
        assert!(dimensions.0 <= 2048 && dimensions.1 <= 2048);
        assert_eq!(dimensions.0 % 2, 0);
        assert_eq!(dimensions.1 % 2, 0);
    }
}
