//! Cofre do sistema para a sessão de autenticação (docs/desktop.md): Gestor de
//! Credenciais no Windows, Keychain no macOS, Secret Service no Linux. Os tokens nunca
//! ficam em ficheiros nem no armazenamento da WebView.
//!
//! Só aceita as chaves da sessão (`sb-…`) e valores pequenos (a sessão vai em partes,
//! @republica/auth/chunked-storage). As entradas ficam no serviço desta app.

use keyring::{Entry, Error};

const SERVICE: &str = "cv.republica.desktop";
/// O Gestor de Credenciais do Windows aceita até 2560 bytes por credencial.
const MAX_VALUE_CHARS: usize = 1200;

fn valid_key(key: &str) -> bool {
    key.starts_with("sb-")
        && key.len() <= 128
        && key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn entry(key: &str) -> Result<Entry, String> {
    if !valid_key(key) {
        return Err("chave inválida".into());
    }
    Entry::new(SERVICE, key).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secure_get(key: String) -> Result<Option<String>, String> {
    match entry(&key)?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn secure_set(key: String, value: String) -> Result<(), String> {
    if value.chars().count() > MAX_VALUE_CHARS {
        return Err("valor demasiado grande".into());
    }
    entry(&key)?.set_password(&value).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secure_delete(key: String) -> Result<(), String> {
    match entry(&key)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::{secure_delete, secure_get, secure_set, valid_key};

    /// Usa o cofre real do sistema (corre à mão: `cargo test -- --ignored`).
    #[test]
    #[ignore]
    fn guarda_le_e_apaga_no_cofre_do_sistema() {
        let entry_name = "sb-teste-integracao.0".to_string();
        secure_set(entry_name.clone(), "valor de teste".into()).unwrap();
        assert_eq!(
            secure_get(entry_name.clone()).unwrap().as_deref(),
            Some("valor de teste")
        );
        secure_delete(entry_name.clone()).unwrap();
        assert_eq!(secure_get(entry_name.clone()).unwrap(), None);
        // Apagar o que não existe não é erro.
        secure_delete(entry_name).unwrap();
    }

    #[test]
    fn so_aceita_chaves_da_sessao() {
        assert!(valid_key("sb-abc123-auth-token.0"));
        assert!(valid_key("sb-abc123-auth-token.n"));
        assert!(!valid_key("outra-app-password"));
        assert!(!valid_key("sb-x/../y"));
        assert!(!valid_key("sb-x espaço"));
        assert!(!valid_key(&format!("sb-{}", "a".repeat(200))));
    }
}
