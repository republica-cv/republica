//! Camada nativa mínima (ADR-005): a janela, as permissões, o cofre da sessão e as
//! ligações `republica://` (2.11b). Sem lógica de negócio: a interface (SPA) fala com a
//! API por HTTPS, como qualquer cliente, e é ela que valida e abre cada ligação.

mod secure_store;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Primeiro plugin: no Windows e no Linux, abrir uma ligação com a app já aberta
    // arranca uma segunda instância; esta entrega a ligação à janela aberta e fecha-se.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            use tauri::Manager;
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|_app| {
            // Windows e Linux: o instalador regista o esquema; isto cobre o desenvolvimento
            // e o AppImage (sem instalador).
            #[cfg(any(windows, target_os = "linux"))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                _app.deep_link().register_all()?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            secure_store::secure_get,
            secure_store::secure_set,
            secure_store::secure_delete
        ])
        .run(tauri::generate_context!())
        .expect("erro ao arrancar a app REPÚBLICA");
}
