//! Camada nativa mínima (ADR-005): a janela, as permissões e o cofre da sessão. Sem
//! lógica de negócio: a interface (SPA) fala com a API por HTTPS, como qualquer cliente.

mod secure_store;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            secure_store::secure_get,
            secure_store::secure_set,
            secure_store::secure_delete
        ])
        .run(tauri::generate_context!())
        .expect("erro ao arrancar a app REPÚBLICA");
}
