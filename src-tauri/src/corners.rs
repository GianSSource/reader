// Keep the native client and outer rectangles aligned. WebView2 draws the
// antialiased curve instead of cutting pixels out of the outer frame with GDI.
#[tauri::command]
pub fn square_frame(window: tauri::WebviewWindow) -> super::Result<bool> {
    Ok(window.is_maximized().map_err(super::err)? || window.is_fullscreen().map_err(super::err)?)
}
