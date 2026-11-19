fn main() {
    // Comandos próprios declarados: só funcionam se uma capability os permitir
    // (capabilities/default.json), como os dos plugins.
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
            "secure_get",
            "secure_set",
            "secure_delete",
        ])),
    )
    .expect("falha no tauri-build");
}
