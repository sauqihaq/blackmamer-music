use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::Manager;

#[derive(Serialize)]
struct ScannedAudioFile {
    path: String,
    name: String,
}

fn is_audio_ext(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|e| e.to_str()).map(|s| s.to_ascii_lowercase()).as_deref(),
        Some("mp3" | "wav" | "flac" | "ogg" | "m4a" | "aac" | "opus" | "webm")
    )
}

fn collect_audio(dir: &Path, depth: u8, out: &mut Vec<ScannedAudioFile>) {
    if depth == 0 || out.len() >= 1500 {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_audio(&path, depth - 1, out);
        } else if is_audio_ext(&path) {
            if let (Some(p_str), Some(name)) = (path.to_str(), path.file_name().and_then(|n| n.to_str())) {
                out.push(ScannedAudioFile {
                    path: p_str.to_string(),
                    name: name.to_string(),
                });
            }
        }
    }
}

#[tauri::command]
fn scan_music_folder(app: tauri::AppHandle, folder: Option<String>) -> Vec<ScannedAudioFile> {
    let target: Option<PathBuf> = match folder {
        Some(f) if !f.trim().is_empty() => Some(PathBuf::from(f)),
        _ => app.path().audio_dir().ok(),
    };
    let mut results = Vec::new();
    if let Some(dir) = target {
        collect_audio(&dir, 5, &mut results);
    }
    results
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "ios")]
    unsafe {
        extern "C" {
            fn bm_configure_playback();
        }
        // Linked only for iOS. The playback category does not activate audio on launch.
        bm_configure_playback();
    }
    let builder = tauri::Builder::default();

    // Forward deep-link launches into the existing desktop window (including when hidden in tray)
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.show();
            let _ = win.unminimize();
            let _ = win.set_focus();
        }
    }));

    let builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("player-eq")
                .js_init_script_on_all_frames(include_str!("player-eq.js"))
                .build(),
        )
        .invoke_handler(tauri::generate_handler![scan_music_folder]);

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = {
        use tauri::{
            menu::{Menu, MenuItem, PredefinedMenuItem},
            tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
            Emitter, WindowEvent,
        };

        builder
            .plugin(tauri_plugin_process::init())
            .plugin(tauri_plugin_global_shortcut::Builder::new().build())
            .plugin(tauri_plugin_updater::Builder::new().build())
            .setup(|app| {
                // Apply native Windows 11 Mica / Windows 10 Acrylic backdrop where supported
                #[cfg(target_os = "windows")]
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window_vibrancy::apply_mica(&window, Some(true))
                        .or_else(|_| window_vibrancy::apply_acrylic(&window, Some((8, 10, 14, 150))));
                }

                // System tray menu for instant playback control from Windows taskbar
                let show_i = MenuItem::with_id(app, "show", "Show / Hide Blackmamer Music", true, None::<&str>)?;
                let sep1 = PredefinedMenuItem::separator(app)?;
                let toggle_i = MenuItem::with_id(app, "toggle", "Play / Pause", true, None::<&str>)?;
                let prev_i = MenuItem::with_id(app, "prev", "Previous Track", true, None::<&str>)?;
                let next_i = MenuItem::with_id(app, "next", "Next Track", true, None::<&str>)?;
                let sep2 = PredefinedMenuItem::separator(app)?;
                let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
                let menu = Menu::with_items(app, &[&show_i, &sep1, &toggle_i, &prev_i, &next_i, &sep2, &quit_i])?;

                let mut tray_builder = TrayIconBuilder::with_id("blackmamer-tray")
                    .menu(&menu)
                    .tooltip("Blackmamer Music")
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => {
                            if let Some(win) = app.get_webview_window("main") {
                                if win.is_visible().unwrap_or(false) {
                                    let _ = win.hide();
                                } else {
                                    let _ = win.show();
                                    let _ = win.unminimize();
                                    let _ = win.set_focus();
                                }
                            }
                        }
                        "toggle" => {
                            let _ = app.emit("tray-toggle", ());
                        }
                        "prev" => {
                            let _ = app.emit("tray-prev", ());
                        }
                        "next" => {
                            let _ = app.emit("tray-next", ());
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(win) = app.get_webview_window("main") {
                                let _ = win.show();
                                let _ = win.unminimize();
                                let _ = win.set_focus();
                            }
                        }
                    });

                if let Some(icon) = app.default_window_icon() {
                    tray_builder = tray_builder.icon(icon.clone());
                }
                let _ = tray_builder.build(app)?;

                Ok(())
            })
            // Hide to system tray on window close so music keeps playing (Quit via tray menu)
            .on_window_event(|window, event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let _ = window.hide();
                    api.prevent_close();
                }
            })
    };

    builder
        .run(tauri::generate_context!())
        .expect("error while running Blackmamer Music");
}
