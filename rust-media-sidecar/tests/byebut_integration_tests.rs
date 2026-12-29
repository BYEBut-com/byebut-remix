//! Integration tests para byebut-sculpt: templates, texturas, escenas, CAD

#[cfg(test)]
mod tests {
    use rust_media_sidecar::modules::byebut_templates::{
        Dimensions, Material, TemplateGenerator, TemplateRequest, SimplePromptParser,
    };
    use rust_media_sidecar::modules::byebut_textures::{TextureSynthesisRequest, TextureSynthesizer};
    use rust_media_sidecar::modules::byebut_scene::{
        PlacementPattern, SceneCompositionRequest, SceneCompositor, ScenePrimitive,
    };
    use rust_media_sidecar::modules::byebut_cad::{CADGenerationRequest, CADEngine};

    #[test]
    fn test_byebut_template_chair() {
        let req = TemplateRequest {
            template_type: "chair".to_string(),
            dimensions: Some(Dimensions {
                width: Some(50.0),
                depth: Some(50.0),
                height: Some(80.0),
                ..Default::default()
            }),
            material: Some("wood".to_string()),
            modifiers: None,
        };

        let resp = TemplateGenerator::generate(&req);
        assert!(resp.is_ok(), "Chair template generation failed");
        
        let r = resp.unwrap();
        assert_eq!(r.template_type, "chair");
        assert!(r.byebut_script.contains("mat"));
        assert!(r.vertex_estimate > 0);
        assert!(r.face_estimate > 0);
        println!("✓ Chair template: {} verts, {} faces", r.vertex_estimate, r.face_estimate);
    }

    #[test]
    fn test_byebut_template_table() {
        let req = TemplateRequest {
            template_type: "table".to_string(),
            dimensions: Some(Dimensions {
                width: Some(120.0),
                depth: Some(80.0),
                height: Some(75.0),
                ..Default::default()
            }),
            material: Some("metal".to_string()),
            modifiers: None,
        };

        let resp = TemplateGenerator::generate(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert_eq!(r.template_type, "table");
        assert!(r.byebut_script.contains("metal"));
    }

    #[test]
    fn test_byebut_template_sphere() {
        let req = TemplateRequest {
            template_type: "sphere".to_string(),
            dimensions: Some(Dimensions {
                radius: Some(30.0),
                ..Default::default()
            }),
            material: Some("glass".to_string()),
            modifiers: None,
        };

        let resp = TemplateGenerator::generate(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert_eq!(r.template_type, "sphere");
    }

    #[test]
    fn test_simple_prompt_parser() {
        let (ttype, dims, mat) = SimplePromptParser::parse("silla de madera 60cm ancho");
        assert_eq!(ttype, "chair");
        assert_eq!(dims.width, Some(60.0));
        assert!(matches!(mat, Material::Wood));
    }

    #[test]
    fn test_simple_prompt_parser_table() {
        let (ttype, dims, mat) = SimplePromptParser::parse("mesa de madera grande");
        assert_eq!(ttype, "table");
        assert!(matches!(mat, Material::Wood));
    }

    #[test]
    fn test_byebut_texture_marble() {
        let req = TextureSynthesisRequest {
            preset: "marble".to_string(),
            layers: None,
            generate_normal_map: true,
            generate_displacement: true,
            scale: Some(0.1),
        };

        let resp = TextureSynthesizer::synthesize(&req);
        assert!(resp.is_ok(), "Marble texture synthesis failed");
        
        let r = resp.unwrap();
        assert!(r.byebut_script.contains("paint"));
        assert!(r.byebut_script.contains("normal_map"));
        assert!(r.byebut_script.contains("displacement_map"));
        println!("✓ Marble texture: roughness={}, metallic={}", r.roughness, r.metallic);
    }

    #[test]
    fn test_byebut_texture_steel() {
        let req = TextureSynthesisRequest {
            preset: "steel".to_string(),
            layers: None,
            generate_normal_map: false,
            generate_displacement: false,
            scale: Some(0.1),
        };

        let resp = TextureSynthesizer::synthesize(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert!(r.metallic > 0.5); // Steel should be metallic
    }

    #[test]
    fn test_byebut_texture_oak() {
        let req = TextureSynthesisRequest {
            preset: "oak".to_string(),
            layers: None,
            generate_normal_map: true,
            generate_displacement: false,
            scale: Some(0.5),
        };

        let resp = TextureSynthesizer::synthesize(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert_eq!(r.metallic, 0.0); // Oak should not be metallic
    }

    #[test]
    fn test_byebut_scene_simple_room() {
        let req = SceneCompositionRequest {
            description: "sala con mesa".to_string(),
            primitives: vec![
                ScenePrimitive::Room {
                    width: 4.0,
                    depth: 5.0,
                    height: 3.0,
                    wall_material: "drywall".to_string(),
                    floor_material: "wood".to_string(),
                    ceil_material: Some("drywall".to_string()),
                },
                ScenePrimitive::FurnitureSet {
                    set_type: "sala".to_string(),
                },
            ],
            placement: None,
            use_instancing: false,
        };

        let resp = SceneCompositor::compose(&req);
        assert!(resp.is_ok(), "Scene composition failed");
        
        let r = resp.unwrap();
        assert_eq!(r.total_parts, 2);
        assert!(r.byebut_script.contains("scene"));
        println!("✓ Scene: {} parts, {} instances", r.total_parts, r.total_instances);
    }

    #[test]
    fn test_byebut_scene_with_grid_placement() {
        let req = SceneCompositionRequest {
            description: "habitación con sillas".to_string(),
            primitives: vec![
                ScenePrimitive::FurnitureSet {
                    set_type: "sala".to_string(),
                },
            ],
            placement: Some(PlacementPattern::Grid {
                quantity_x: 2,
                quantity_y: 2,
                spacing_x: 1.0,
                spacing_y: 1.0,
            }),
            use_instancing: true,
        };

        let resp = SceneCompositor::compose(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert!(r.total_parts >= 1);
    }

    #[test]
    fn test_byebut_scene_with_circular_placement() {
        let req = SceneCompositionRequest {
            description: "círculo de objetos".to_string(),
            primitives: vec![
                ScenePrimitive::FurnitureSet {
                    set_type: "exterior".to_string(),
                },
            ],
            placement: Some(PlacementPattern::Circle {
                radius: 5.0,
                quantity: 8,
                angle_offset: 0.0,
            }),
            use_instancing: false,
        };

        let resp = SceneCompositor::compose(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        let (min_bounds, max_bounds) = r.bounds;
        // Verificar que los bounds son razonables
        assert!(max_bounds.0.abs() > 0.0 || max_bounds.2.abs() > 0.0);
    }

    #[test]
    fn test_byebut_cad_gear() {
        let mut params = serde_json::json!({});
        params["teeth"] = 20.into();
        params["module"] = 2.0.into();
        params["thickness"] = 10.0.into();
        params["bore_diameter"] = 10.0.into();
        params["helical_angle"] = 0.0.into();

        let req = CADGenerationRequest {
            part_type: "gear".to_string(),
            parameters: params,
            output_format: "step".to_string(),
            apply_tolerances: true,
            generate_drawing: false,
        };

        let resp = CADEngine::generate_part(&req);
        assert!(resp.is_ok(), "CAD gear generation failed");
        
        let r = resp.unwrap();
        assert_eq!(r.part_type, "gear");
        assert!(r.byebut_script.contains("gear"));
        assert!(r.vertex_count > 0);
        assert!(r.face_count > 0);
        println!("✓ Gear CAD: {} verts, {} faces", r.vertex_count, r.face_count);
    }

    #[test]
    fn test_byebut_cad_pipe() {
        let mut params = serde_json::json!({});
        params["outer_diameter"] = 50.0.into();
        params["length"] = 100.0.into();
        params["wall_thickness"] = 2.0.into();
        params["has_flanges"] = true.into();

        let req = CADGenerationRequest {
            part_type: "pipe".to_string(),
            parameters: params,
            output_format: "glb".to_string(),
            apply_tolerances: false,
            generate_drawing: false,
        };

        let resp = CADEngine::generate_part(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert!(r.byebut_script.contains("pipe"));
    }

    #[test]
    fn test_byebut_cad_support() {
        let mut params = serde_json::json!({});
        params["width"] = 100.0.into();
        params["height"] = 80.0.into();
        params["depth"] = 50.0.into();
        params["hole_diameter"] = 10.0.into();
        params["hole_spacing"] = 30.0.into();

        let req = CADGenerationRequest {
            part_type: "support".to_string(),
            parameters: params,
            output_format: "glb".to_string(),
            apply_tolerances: true,
            generate_drawing: false,
        };

        let resp = CADEngine::generate_part(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert_eq!(r.part_type, "support");
    }

    #[test]
    fn test_byebut_cad_bearing() {
        let mut params = serde_json::json!({});
        params["inner_diameter"] = 20.0.into();
        params["outer_diameter"] = 47.0.into();
        params["width"] = 14.0.into();
        params["bearing_type"] = "ball".into();

        let req = CADGenerationRequest {
            part_type: "bearing".to_string(),
            parameters: params,
            output_format: "glb".to_string(),
            apply_tolerances: false,
            generate_drawing: false,
        };

        let resp = CADEngine::generate_part(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert!(r.byebut_script.contains("bearing"));
    }

    #[test]
    fn test_all_template_types() {
        let template_types = vec![
            "chair", "table", "lamp", "shelf", "bed", "sofa", "sphere", "box",
            "cylinder", "bottle", "cup", "plate", "gear", "door", "window",
        ];

        for ttype in template_types {
            let req = TemplateRequest {
                template_type: ttype.to_string(),
                dimensions: None,
                material: Some("plastic".to_string()),
                modifiers: None,
            };

            let resp = TemplateGenerator::generate(&req);
            assert!(resp.is_ok(), "Failed to generate {}", ttype);
            println!("✓ {}: OK", ttype);
        }
    }

    #[test]
    fn test_all_texture_presets() {
        let presets = vec![
            "oak", "pine", "walnut", "mahogany", "bamboo",
            "steel", "aluminum", "copper", "brass", "titanium", "chrome",
            "marble", "granite", "limestone", "sandstone", "slate",
            "cotton", "wool", "silk", "denim", "leather",
            "abs", "pvc", "acrylic", "polycarbonate",
            "clear_glass", "frosted_glass", "tinted_glass", "leaded_glass",
        ];

        for preset in presets {
            let req = TextureSynthesisRequest {
                preset: preset.to_string(),
                layers: None,
                generate_normal_map: false,
                generate_displacement: false,
                scale: None,
            };

            let resp = TextureSynthesizer::synthesize(&req);
            assert!(resp.is_ok(), "Failed to synthesize {}", preset);
            println!("✓ {}: OK (roughness={:.2})", preset, resp.unwrap().roughness);
        }
    }
}
