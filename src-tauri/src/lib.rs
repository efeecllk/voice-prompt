mod audio;
mod dictation;
mod recorder;
mod tinyasr_engine;
mod typing;

use std::sync::Mutex;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

#[cfg(target_os = "macos")]
use cocoa::appkit::{NSApp, NSApplication};
#[cfg(target_os = "macos")]
use cocoa::base::YES;

#[cfg(target_os = "macos")]
use objc::{msg_send, sel, sel_impl, runtime::Object};

#[cfg(target_os = "windows")]
use windows::Win32::UI::WindowsAndMessaging::{
    SetWindowPos, SetForegroundWindow, ShowWindow,
    HWND_TOPMOST, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_HIDE, SW_SHOW, SW_SHOWNOACTIVATE,
};

// macOS NSWindow constants
#[cfg(target_os = "macos")]
const NS_WINDOW_COLLECTION_BEHAVIOR_CAN_JOIN_ALL_SPACES: u64 = 1 << 0;
#[cfg(target_os = "macos")]
const NS_WINDOW_COLLECTION_BEHAVIOR_FULL_SCREEN_AUXILIARY: u64 = 1 << 8;
#[cfg(target_os = "macos")]
const NS_WINDOW_COLLECTION_BEHAVIOR_STATIONARY: u64 = 1 << 4;
#[cfg(target_os = "macos")]
const NS_POPUP_MENU_WINDOW_LEVEL: i64 = 101;

#[cfg(target_os = "macos")]
fn configure_macos_window(window: &tauri::WebviewWindow) {
    unsafe {
        // Get NSWindow from Tauri window
        let ns_window = window.ns_window();
        if let Ok(ns_win) = ns_window {
            let ns_win = ns_win as *mut Object;

            // Set collection behavior to appear on all spaces including fullscreen
            let behavior: u64 = NS_WINDOW_COLLECTION_BEHAVIOR_CAN_JOIN_ALL_SPACES
                | NS_WINDOW_COLLECTION_BEHAVIOR_FULL_SCREEN_AUXILIARY
                | NS_WINDOW_COLLECTION_BEHAVIOR_STATIONARY;
            let _: () = msg_send![ns_win, setCollectionBehavior: behavior];

            // Set window level to popup menu level (appears over fullscreen apps)
            let _: () = msg_send![ns_win, setLevel: NS_POPUP_MENU_WINDOW_LEVEL];
        }
    }
}

// Clicking or scrolling the overlay must not activate this app, or the one being typed into
// loses focus. Only an NSPanel can have that style, and Tauri creates plain windows. Changing
// the class is safe because NSPanel adds no storage of its own to NSWindow.
#[cfg(target_os = "macos")]
fn make_nonactivating_panel(window: &tauri::WebviewWindow) {
    use objc::class;
    const NONACTIVATING_PANEL: u64 = 1 << 7;
    // Part of the Objective-C runtime the objc crate links, which has no binding for it
    extern "C" {
        fn object_setClass(object: *mut Object, class: *const objc::runtime::Class) -> *const objc::runtime::Class;
    }

    if let Ok(ns_window) = window.ns_window() {
        let ns_window = ns_window as *mut Object;
        unsafe {
            object_setClass(ns_window, class!(NSPanel));
            let style: u64 = msg_send![ns_window, styleMask];
            let _: () = msg_send![ns_window, setStyleMask: style | NONACTIVATING_PANEL];
            // Panels hide with their app by default, and this app is never the active one
            let _: () = msg_send![ns_window, setHidesOnDeactivate: objc::runtime::NO];
        }
    }
}

// The window stays hidden while the global shortcut records, and WebKit suspends the
// page process of hidden views after a few seconds: the shortcut's JS handler and the
// transcription requests would not run until the window was shown again. These are
// private WKPreferences switches, so check they exist before calling them.
#[cfg(target_os = "macos")]
fn keep_webview_awake(webview: *mut std::ffi::c_void) {
    use objc::runtime::{BOOL, NO};

    unsafe {
        let webview = webview as *mut Object;
        let config: *mut Object = msg_send![webview, configuration];
        let prefs: *mut Object = msg_send![config, preferences];

        let suppression = sel!(_setPageVisibilityBasedProcessSuppressionEnabled:);
        let responds: BOOL = msg_send![prefs, respondsToSelector: suppression];
        if responds == YES {
            let _: () = msg_send![prefs, _setPageVisibilityBasedProcessSuppressionEnabled: NO];
        }

        let throttling = sel!(_setHiddenPageDOMTimerThrottlingEnabled:);
        let responds: BOOL = msg_send![prefs, respondsToSelector: throttling];
        if responds == YES {
            let _: () = msg_send![prefs, _setHiddenPageDOMTimerThrottlingEnabled: NO];
        }
    }
}

#[cfg(target_os = "windows")]
fn configure_windows_window(window: &tauri::WebviewWindow) {
    use windows::Win32::Foundation::HWND;

    // Get the HWND and configure window properties
    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            let hwnd = HWND(hwnd.0);
            // Set window as topmost so it appears above other windows
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0, 0, 0, 0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            );
        }
    }
}

#[cfg(target_os = "linux")]
fn configure_linux_window(window: &tauri::WebviewWindow) {
    let _ = window.set_always_on_top(true);
}

#[cfg(target_os = "windows")]
fn activate_windows_app(window: &tauri::WebviewWindow) {
    use windows::Win32::Foundation::HWND;

    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            let hwnd = HWND(hwnd.0);
            let _ = ShowWindow(hwnd, SW_SHOW);
            let _ = SetForegroundWindow(hwnd);
        }
    }
}

fn show_window(window: &tauri::WebviewWindow) {
    // Configure platform-specific window properties
    #[cfg(target_os = "macos")]
    configure_macos_window(window);

    #[cfg(target_os = "windows")]
    configure_windows_window(window);

    #[cfg(target_os = "linux")]
    configure_linux_window(window);

    let _ = window.show();
    let _ = window.set_focus();

    // Platform-specific activation to bring window to front
    #[cfg(target_os = "macos")]
    {
        unsafe {
            let ns_app = NSApp();
            ns_app.activateIgnoringOtherApps_(YES);
        }
    }

    #[cfg(target_os = "windows")]
    activate_windows_app(window);
}

#[derive(Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct TrayLabels {
    open: String,
    settings: String,
    quit: String,
    quit_confirm: String,
    close: String,
    close_confirm: String,
    cancel: String,
}

impl Default for TrayLabels {
    fn default() -> Self {
        Self {
            open: "Open Voice Prompt".into(),
            settings: "Settings…".into(),
            quit: "Quit Voice Prompt".into(),
            quit_confirm: "Are you sure you want to quit?".into(),
            close: "Close Voice Prompt".into(),
            close_confirm: "Are you sure you want to close?".into(),
            cancel: "Cancel".into(),
        }
    }
}

struct TrayMenu {
    open: MenuItem<tauri::Wry>,
    settings: MenuItem<tauri::Wry>,
    quit: MenuItem<tauri::Wry>,
    labels: Mutex<TrayLabels>,
}

// The texts live in the frontend, with those of every other language
#[tauri::command]
fn translate_menu(menu: tauri::State<'_, TrayMenu>, labels: TrayLabels) -> Result<(), String> {
    menu.open.set_text(&labels.open).map_err(|e| e.to_string())?;
    menu.settings.set_text(&labels.settings).map_err(|e| e.to_string())?;
    menu.quit.set_text(&labels.quit).map_err(|e| e.to_string())?;
    *menu.labels.lock().unwrap() = labels;
    Ok(())
}

pub fn run() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().is_some_and(|command| command == tinyasr_engine::COMMAND) {
        std::process::exit(tinyasr_engine::run_engine(&args[1..]));
    }

    #[allow(unused_mut)]
    let mut app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .manage(recorder::Recording::default())
        .manage(dictation::Dictation::default())
        .manage(typing::Target::default())
        .setup(|app| {
            // Create tray menu
            let labels = TrayLabels::default();
            let quit_item = MenuItem::with_id(app, "quit", &labels.quit, true, None::<&str>)?;
            let open_item = MenuItem::with_id(app, "open", &labels.open, true, None::<&str>)?;
            let settings_item = MenuItem::with_id(app, "settings", &labels.settings, true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &settings_item, &quit_item])?;
            app.manage(TrayMenu { open: open_item, settings: settings_item, quit: quit_item, labels: Mutex::new(labels) });

            // Create tray icon - use platform-specific icon
            #[cfg(target_os = "macos")]
            let tray_icon = tauri::image::Image::from_bytes(include_bytes!("../icons/macos/tray-icon@2x.png"))
                .expect("Failed to load tray icon");
            #[cfg(target_os = "windows")]
            let tray_icon = tauri::image::Image::from_bytes(include_bytes!("../icons/shared/32x32.png"))
                .expect("Failed to load tray icon");
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            let tray_icon = tauri::image::Image::from_bytes(include_bytes!("../icons/shared/32x32.png"))
                .expect("Failed to load tray icon");

            let mut tray_builder = TrayIconBuilder::new()
                .icon(tray_icon);

            // Only use template icon on macOS
            #[cfg(target_os = "macos")]
            {
                tray_builder = tray_builder.icon_as_template(true);
            }

            let _tray = tray_builder
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| {
                    if event.id == "open" {
                        open_app(app.clone());
                    }
                    if event.id == "settings" {
                        open_settings(app.clone());
                    }
                    if event.id == "quit" {
                        let labels = app.state::<TrayMenu>().labels.lock().unwrap().clone();
                        let confirmed = app
                            .dialog()
                            .message(labels.quit_confirm)
                            .title(labels.quit.clone())
                            .kind(MessageDialogKind::Warning)
                            .buttons(MessageDialogButtons::OkCancelCustom(labels.quit, labels.cancel))
                            .blocking_show();

                        if confirmed {
                            app.exit(0);
                        }
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        position,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                position_at_click(&window, position);
                                show_window(&window);
                            }
                        }
                    }
                })
                .build(app)?;

            // Keep the hidden windows' pages running
            #[cfg(target_os = "macos")]
            for window in app.webview_windows().values() {
                let _ = window.with_webview(|webview| keep_webview_awake(webview.inner()));
            }

            #[cfg(target_os = "macos")]
            if let Some(hud) = app.get_webview_window("hud") {
                make_nonactivating_panel(&hud);
            }

            // On Linux, keep the app visible in taskbar as a fallback
            // since not all DEs support tray icons (e.g. GNOME without extensions)
            #[cfg(target_os = "linux")]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_skip_taskbar(false);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            hide_window,
            open_app,
            open_settings,
            translate_menu,
            set_hud,
            resize_hud,
            check_accessibility,
            copy_text,
            detect_terminals,
            send_to_terminal,
            recorder::start_recording,
            recorder::stop_recording,
            dictation::engine_status,
            dictation::install_engine_model,
            dictation::start_dictation,
            dictation::stop_dictation,
            dictation::install_translation,
            typing::type_text,
            typing::paste,
            typing::paste_into_last_app
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                // Prevent default close behavior
                api.prevent_close();

                // Show confirmation dialog
                let window_clone = window.clone();
                let labels = window.state::<TrayMenu>().labels.lock().unwrap().clone();
                let confirmed = window
                    .app_handle()
                    .dialog()
                    .message(labels.close_confirm)
                    .title(labels.close.clone())
                    .kind(MessageDialogKind::Warning)
                    .buttons(MessageDialogButtons::OkCancelCustom(labels.close, labels.cancel))
                    .blocking_show();

                if confirmed {
                    // Hide window instead of closing (keep app running in tray)
                    let _ = window_clone.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    // Hide from the Dock. This has to happen before run() creates the windows: macOS never
    // shows a window over another app's full-screen space if it was created while its own
    // app was a regular one.
    #[cfg(target_os = "macos")]
    app.set_activation_policy(tauri::ActivationPolicy::Accessory);

    app.run(|_app, _event| {
        // Opened again from Finder, Spotlight or Launchpad: the menu bar icon may be hidden
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = _event {
            open_app(_app.clone());
        }
    });
}

// For when there was no click on the tray icon to place the window at
#[tauri::command]
fn open_app(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.center();
        show_window(&window);
    }
}

#[tauri::command]
fn open_settings(app: AppHandle) {
    let _ = app.emit("open-settings", ());
    open_app(app);
}

// Command to hide window before sending to terminal
#[tauri::command]
fn hide_window(window: tauri::WebviewWindow) {
    let _ = window.hide();
}

// Shows or hides the dictation overlay. Not async, so it runs on the main thread, which the
// AppKit calls need.
#[tauri::command]
fn set_hud(app: AppHandle, visible: bool) {
    let Some(hud) = app.get_webview_window("hud") else {
        return;
    };
    if visible {
        position_hud(&hud);
    }

    // Tauri's show() would make it the key window
    #[cfg(target_os = "macos")]
    if visible {
        configure_macos_window(&hud);
        if let Ok(ns_window) = hud.ns_window() {
            let _: () = unsafe { msg_send![ns_window as *mut Object, orderFrontRegardless] };
        }
    } else {
        let _ = hud.hide();
    }

    // Tauri's show() would activate it. Hiding has to bypass Tauri too, which still
    // considers the window hidden and would do nothing.
    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = hud.hwnd() {
        let hwnd = windows::Win32::Foundation::HWND(hwnd.0);
        let _ = unsafe { ShowWindow(hwnd, if visible { SW_SHOWNOACTIVATE } else { SW_HIDE }) };
    }

    #[cfg(target_os = "linux")]
    let _ = if visible { hud.show() } else { hud.hide() };
}

// The overlay grows with its text. It reports the height it needs, and its top edge stays put.
#[tauri::command]
fn resize_hud(app: AppHandle, height: f64) {
    let Some(hud) = app.get_webview_window("hud") else {
        return;
    };
    let position = hud.outer_position();
    let _ = hud.set_size(tauri::LogicalSize::new(440.0, height));
    if let Ok(position) = position {
        let _ = hud.set_position(position);
    }
}

fn pointer_monitor(window: &tauri::WebviewWindow) -> Option<tauri::Monitor> {
    let primary = window.primary_monitor().ok().flatten();
    // On macOS the pointer comes scaled by the primary screen's factor while monitors are
    // looked up in unscaled points
    let pointer_scale = match &primary {
        Some(monitor) if cfg!(target_os = "macos") => monitor.scale_factor(),
        _ => 1.0,
    };
    window
        .cursor_position()
        .and_then(|p| window.monitor_from_point(p.x / pointer_scale, p.y / pointer_scale))
        .ok()
        .flatten()
        .or(primary)
}

fn move_to(window: &tauri::WebviewWindow, monitor: &tauri::Monitor, x: f64, y: f64) {
    // macOS would convert physical positions with the scale of the screen the window is
    // still on, so undo the scaling here
    #[cfg(target_os = "macos")]
    let _ = window.set_position(tauri::LogicalPosition::new(
        x / monitor.scale_factor(),
        y / monitor.scale_factor(),
    ));
    #[cfg(not(target_os = "macos"))]
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

// Below the click and centred on it, but inside `area` (x, y, width, height). A window that
// does not fit keeps its top left corner visible.
fn beside_click(click: (f64, f64), size: (f64, f64), area: (f64, f64, f64, f64)) -> (f64, f64) {
    let (left, top, width, height) = area;
    let x = (click.0 - size.0 / 2.0).min(left + width - size.0).max(left);
    let y = (click.1 + 5.0).min(top + height - size.1).max(top);
    (x, y)
}

fn position_at_click(window: &tauri::WebviewWindow, click: PhysicalPosition<f64>) {
    let (Some(monitor), Ok(size), Ok(window_scale)) =
        (pointer_monitor(window), window.outer_size(), window.scale_factor())
    else {
        return;
    };
    // The size is still in the scale of the screen the window was last on
    let rescale = monitor.scale_factor() / window_scale;
    let area = monitor.work_area();
    let (x, y) = beside_click(
        (click.x, click.y),
        (size.width as f64 * rescale, size.height as f64 * rescale),
        (
            area.position.x as f64,
            area.position.y as f64,
            area.size.width as f64,
            area.size.height as f64,
        ),
    );
    move_to(window, &monitor, x, y);
}

// Top centre of the screen the pointer is on, below the menu bar
fn position_hud(hud: &tauri::WebviewWindow) {
    const WIDTH: f64 = 440.0;

    let Some(monitor) = pointer_monitor(hud) else {
        return;
    };

    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let x = area.position.x as f64 + (area.size.width as f64 - WIDTH * scale) / 2.0;
    let y = area.position.y as f64;

    move_to(hud, &monitor, x, y);
}

// Send-to-terminal and typing at the cursor post synthetic keystrokes, which macOS silently drops unless the app
// has Accessibility permission. With `prompt`, macOS shows its permission dialog and adds
// the app to the Accessibility list, so the user only has to flip the switch.
#[tauri::command]
fn check_accessibility(prompt: bool) -> bool {
    #[cfg(target_os = "macos")]
    {
        use core_foundation::base::TCFType;
        use core_foundation::boolean::CFBoolean;
        use core_foundation::dictionary::{CFDictionary, CFDictionaryRef};
        use core_foundation::string::{CFString, CFStringRef};

        #[link(name = "ApplicationServices", kind = "framework")]
        extern "C" {
            static kAXTrustedCheckOptionPrompt: CFStringRef;
            fn AXIsProcessTrustedWithOptions(options: CFDictionaryRef) -> u8;
        }

        unsafe {
            let key = CFString::wrap_under_get_rule(kAXTrustedCheckOptionPrompt);
            let options = CFDictionary::from_CFType_pairs(&[(key, CFBoolean::from(prompt))]);
            AXIsProcessTrustedWithOptions(options.as_concrete_TypeRef()) != 0
        }
    }

    #[cfg(not(target_os = "macos"))]
    {
        let _ = prompt;
        true
    }
}

// The web clipboard API needs a user gesture and focus, so it fails when a result arrives
// while another app is in front; writing from Rust works regardless
#[tauri::command]
fn copy_text(app: AppHandle, text: String) -> Result<(), String> {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    app.clipboard().write_text(text).map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct TerminalInfo {
    id: String,
    name: String,
    running: bool,
}

// (id, process name for pgrep, display name == macOS app name)
#[cfg(target_os = "macos")]
const TERMINALS: &[(&str, &str, &str)] = &[
    ("ghostty", "ghostty", "Ghostty"),
    ("warp", "Warp", "Warp"),
    ("terminal", "Terminal", "Terminal"),
    ("iterm2", "iTerm2", "iTerm2"),
];

#[cfg(target_os = "linux")]
const TERMINALS: &[(&str, &str, &str)] = &[
    ("alacritty", "alacritty", "Alacritty"),
    ("kitty", "kitty", "Kitty"),
    ("gnome-terminal", "gnome-terminal-server", "GNOME Terminal"),
    ("konsole", "konsole", "Konsole"),
    ("wezterm", "wezterm-gui", "WezTerm"),
    ("xterm", "xterm", "XTerm"),
    ("foot", "foot", "Foot"),
    ("tilix", "tilix", "Tilix"),
];

#[cfg(target_os = "windows")]
const TERMINALS: &[(&str, &str, &str)] = &[];

#[tauri::command]
fn detect_terminals() -> Vec<TerminalInfo> {
    #[cfg(target_os = "macos")]
    let pgrep_flags: &[&str] = &["-ix"];
    #[cfg(not(target_os = "macos"))]
    let pgrep_flags: &[&str] = &["-x"];

    TERMINALS
        .iter()
        .map(|(id, process, name)| {
            let mut args: Vec<&str> = pgrep_flags.to_vec();
            args.push(process);
            let running = std::process::Command::new("pgrep")
                .args(&args)
                .output()
                .map(|output| output.status.success())
                .unwrap_or(false);

            TerminalInfo {
                id: id.to_string(),
                name: name.to_string(),
                running,
            }
        })
        .collect()
}

#[cfg(target_os = "macos")]
fn activate_target_app(app_name: &str) -> Result<(), String> {
    use objc::runtime::{Class, Object, BOOL, YES};

    unsafe {
        let ns_workspace_class = Class::get("NSWorkspace")
            .ok_or_else(|| "Failed to get NSWorkspace class".to_string())?;
        let shared_workspace: *mut Object = msg_send![ns_workspace_class, sharedWorkspace];
        if shared_workspace.is_null() {
            return Err("Failed to get shared NSWorkspace".to_string());
        }

        let running_apps: *mut Object = msg_send![shared_workspace, runningApplications];
        if running_apps.is_null() {
            return Err("Failed to get running applications".to_string());
        }

        let count: usize = msg_send![running_apps, count];

        for i in 0..count {
            let app: *mut Object = msg_send![running_apps, objectAtIndex: i];
            if app.is_null() {
                continue;
            }

            let localized_name: *mut Object = msg_send![app, localizedName];
            if localized_name.is_null() {
                continue;
            }

            let utf8_ptr: *const std::os::raw::c_char = msg_send![localized_name, UTF8String];
            if utf8_ptr.is_null() {
                continue;
            }
            let name = std::ffi::CStr::from_ptr(utf8_ptr)
                .to_str()
                .unwrap_or("");

            if name == app_name {
                // NSApplicationActivateIgnoringOtherApps = 1 << 1 = 2
                let options: usize = 1 << 1;
                let _: BOOL = msg_send![app, activateWithOptions: options];

                // Wait for the app to become frontmost (up to 2s)
                for attempt in 0..40 {
                    std::thread::sleep(std::time::Duration::from_millis(50));
                    let is_active: BOOL = msg_send![app, isActive];
                    if is_active == YES {
                        break;
                    }
                }

                // Extra settle time for the app to be ready for input
                std::thread::sleep(std::time::Duration::from_millis(100));
                return Ok(());
            }
        }

        Err(format!("Application '{}' not found among running apps", app_name))
    }
}

// Marks the key events this app posts, to tell them from the user's
#[cfg(target_os = "macos")]
const OWN_EVENT: i64 = 0x766f_6963;

#[cfg(target_os = "macos")]
fn post_key_event(
    virtual_key: core_graphics::event::CGKeyCode,
    key_down: bool,
    flags: core_graphics::event::CGEventFlags,
    location: core_graphics::event::CGEventTapLocation,
) -> Result<(), String> {
    use core_graphics::event::{CGEvent, EventField};
    use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};

    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
        .map_err(|()| "Failed to create CGEventSource".to_string())?;

    let event = CGEvent::new_keyboard_event(source, virtual_key, key_down)
        .map_err(|()| format!("Failed to create keyboard event (key={:#x}, down={})", virtual_key, key_down))?;

    event.set_flags(flags);
    event.set_integer_value_field(EventField::EVENT_SOURCE_USER_DATA, OWN_EVENT);
    event.post(location);
    Ok(())
}

#[tauri::command]
fn send_to_terminal(terminal: String, auto_submit: bool) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        use core_graphics::event::{CGEventFlags, CGEventTapLocation, KeyCode};

        const KEY_V: u16 = 0x09;

        let (_, _, app_name) = TERMINALS
            .iter()
            .find(|(id, _, _)| *id == terminal)
            .ok_or_else(|| format!("Unknown terminal '{}'", terminal))?;
        if !check_accessibility(false) {
            return Err("accessibility".into());
        }
        activate_target_app(app_name)?;

        post_key_event(KEY_V, true, CGEventFlags::CGEventFlagCommand, CGEventTapLocation::Session)?;
        post_key_event(KEY_V, false, CGEventFlags::CGEventFlagCommand, CGEventTapLocation::Session)?;

        if auto_submit {
            std::thread::sleep(std::time::Duration::from_millis(100));
            post_key_event(KeyCode::RETURN, true, CGEventFlags::CGEventFlagNull, CGEventTapLocation::Session)?;
            post_key_event(KeyCode::RETURN, false, CGEventFlags::CGEventFlagNull, CGEventTapLocation::Session)?;
        }

        Ok(())
    }

    #[cfg(target_os = "linux")]
    {
        let session_type = std::env::var("XDG_SESSION_TYPE").unwrap_or_default();

        if session_type == "wayland" {
            // On Wayland, use wtype for key simulation
            let has_wtype = std::process::Command::new("which")
                .arg("wtype")
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false);

            if !has_wtype {
                return Err("Send to terminal on Wayland requires 'wtype'. Install it with: sudo apt install wtype".to_string());
            }

            // Small delay to let the user's terminal regain focus after our window hides
            std::thread::sleep(std::time::Duration::from_millis(300));

            // Simulate Ctrl+V paste via wtype
            std::process::Command::new("wtype")
                .args(["-M", "ctrl", "-P", "v", "-p", "v", "-m", "ctrl"])
                .output()
                .map_err(|e| format!("Failed to simulate paste: {}", e))?;

            if auto_submit {
                std::thread::sleep(std::time::Duration::from_millis(100));
                std::process::Command::new("wtype")
                    .args(["-P", "Return", "-p", "Return"])
                    .output()
                    .map_err(|e| format!("Failed to simulate Enter: {}", e))?;
            }
        } else {
            // On X11, use xdotool for window activation and key simulation
            let has_xdotool = std::process::Command::new("which")
                .arg("xdotool")
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false);

            if !has_xdotool {
                return Err("Send to terminal requires 'xdotool'. Install it with: sudo apt install xdotool".to_string());
            }

            // Activate the terminal window (window class matching is case-insensitive)
            let activate = std::process::Command::new("xdotool")
                .args(["search", "--class", &terminal, "windowactivate"])
                .output()
                .map_err(|e| format!("Failed to run xdotool: {}", e))?;

            if !activate.status.success() {
                return Err(format!("Could not find window for '{}'. Is it running?", terminal));
            }

            std::thread::sleep(std::time::Duration::from_millis(200));

            // Simulate Ctrl+V paste
            std::process::Command::new("xdotool")
                .args(["key", "ctrl+v"])
                .output()
                .map_err(|e| format!("Failed to simulate paste: {}", e))?;

            if auto_submit {
                std::thread::sleep(std::time::Duration::from_millis(100));
                std::process::Command::new("xdotool")
                    .args(["key", "Return"])
                    .output()
                    .map_err(|e| format!("Failed to simulate Enter: {}", e))?;
            }
        }

        Ok(())
    }

    #[cfg(not(any(target_os = "macos", target_os = "linux")))]
    {
        Err("send_to_terminal is not supported on this platform".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WINDOW: (f64, f64) = (380.0, 590.0);
    const SCREEN: (f64, f64, f64, f64) = (0.0, 0.0, 1920.0, 1040.0);

    #[test]
    fn window_opens_centred_below_a_menu_bar_icon() {
        let area = (0.0, 25.0, 1920.0, 1055.0);
        assert_eq!(beside_click((1200.0, 22.0), WINDOW, area), (1010.0, 27.0));
    }

    #[test]
    fn window_stays_above_a_taskbar_at_the_bottom() {
        assert_eq!(beside_click((1200.0, 1060.0), WINDOW, SCREEN), (1010.0, 450.0));
    }

    #[test]
    fn window_stays_left_of_the_right_edge() {
        assert_eq!(beside_click((1900.0, 10.0), WINDOW, SCREEN), (1540.0, 15.0));
    }

    #[test]
    fn window_opens_on_a_screen_left_of_the_main_one() {
        let area = (-1920.0, 0.0, 1920.0, 1040.0);
        assert_eq!(beside_click((-600.0, 10.0), WINDOW, area), (-790.0, 15.0));
        assert_eq!(beside_click((-1900.0, 10.0), WINDOW, area), (-1920.0, 15.0));
    }

    #[test]
    fn window_taller_than_the_screen_keeps_its_title_bar_visible() {
        let area = (0.0, 25.0, 1024.0, 500.0);
        assert_eq!(beside_click((500.0, 10.0), WINDOW, area), (310.0, 25.0));
    }
}
