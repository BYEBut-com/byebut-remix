fn main() {
    let bindings = cbindgen::Builder::new()
        .with_crate(".")
        .with_language(cbindgen::Language::C)
        .generate()
        .expect("Unable to generate bindings");

    bindings.write_to_file("include/byebut_game_dev.h");
}
