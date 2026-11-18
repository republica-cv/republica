//! Camada nativa mínima (ADR-005): a janela e as permissões. Sem lógica de negócio:
//! a interface (SPA) fala com a API por HTTPS, como qualquer outro cliente.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("erro ao arrancar a app REPÚBLICA");
}
