// Types into whatever app has keyboard focus by synthesising key presses.

use std::sync::Mutex;

use tauri::{AppHandle, Manager};

#[derive(Default)]
pub struct Target(Mutex<Session>);

#[derive(Default)]
struct Session {
    // What was in front when recording started: a process id, or on X11 a window id
    app: Option<u32>,
    // How much the user had typed or clicked when the first text went in. From then on, any
    // more means the cursor may have moved, and backspaces could delete the user's own text.
    input: Option<i64>,
}

// Must not be called on the main thread: it waits for it. Our own window is never a
// target, so starting from the popover leaves none.
pub fn remember_target(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    user_input::watch();
    *app.state::<Target>().0.lock().unwrap() = Session {
        app: frontmost(app).filter(|pid| *pid != std::process::id()),
        input: None,
    };
}

// The key press or click that stops a dictation must not count as the user taking over
pub fn ignore_stop_input() {
    #[cfg(target_os = "macos")]
    user_input::forgive_one();
}

// Only macOS types more than once per recording, so only there can input get in between
fn user_input_count() -> i64 {
    #[cfg(target_os = "macos")]
    return user_input::count();
    #[cfg(not(target_os = "macos"))]
    0
}

// Counts the keys and clicks that did not come from this app. It never looks at which ones.
#[cfg(target_os = "macos")]
mod user_input {
    use std::sync::atomic::{AtomicBool, AtomicI64, Ordering::SeqCst};

    use core_foundation::runloop::{kCFRunLoopCommonModes, CFRunLoop};
    use core_graphics::event::{
        CGEventTap, CGEventTapLocation, CGEventTapOptions, CGEventTapPlacement, CGEventType,
        EventField,
    };

    static COUNT: AtomicI64 = AtomicI64::new(0);
    static WATCHING: AtomicBool = AtomicBool::new(false);

    pub fn count() -> i64 {
        COUNT.load(SeqCst)
    }

    pub fn forgive_one() {
        COUNT.fetch_sub(1, SeqCst);
    }

    // Fails without Accessibility permission, so it is tried again on the next recording
    pub fn watch() {
        if !crate::check_accessibility(false) || WATCHING.swap(true, SeqCst) {
            return;
        }
        std::thread::spawn(|| {
            let tap = CGEventTap::new(
                CGEventTapLocation::Session,
                CGEventTapPlacement::HeadInsertEventTap,
                CGEventTapOptions::ListenOnly,
                vec![
                    CGEventType::KeyDown,
                    CGEventType::LeftMouseDown,
                    CGEventType::RightMouseDown,
                ],
                |_, _, event| {
                    if event.get_integer_value_field(EventField::EVENT_SOURCE_USER_DATA) != crate::OWN_EVENT {
                        COUNT.fetch_add(1, SeqCst);
                    }
                    None
                },
            );
            if let Ok(tap) = tap {
                if let Ok(source) = tap.mach_port.create_runloop_source(0) {
                    CFRunLoop::get_current().add_source(&source, unsafe { kCFRunLoopCommonModes });
                    tap.enable();
                    CFRunLoop::run_current();
                }
            }
            WATCHING.store(false, SeqCst);
        });
    }
}

// async because it waits for the main thread and pauses between keys
#[tauri::command]
pub async fn type_text(
    app: AppHandle,
    target: tauri::State<'_, Target>,
    backspaces: u32,
    text: String,
) -> Result<(), String> {
    // Held while typing, so overlapping calls cannot interleave their keys
    let mut target = target.0.lock().unwrap();

    if !crate::check_accessibility(false) {
        return Err("accessibility".into());
    }
    // Asked again while typing, because a long text takes a while and the user may switch
    // apps in the middle of it
    let input = *target.input.get_or_insert_with(user_input_count);
    let expected = target.app;
    let check_focus = || {
        if !is_wayland() && (expected.is_none() || frontmost(&app) != expected) {
            return Err("focus-changed".to_string());
        }
        if user_input_count() > input {
            // It may be the shortcut that stops the dictation. ignore_stop_input follows
            // within milliseconds then, so look again before giving up.
            std::thread::sleep(std::time::Duration::from_millis(300));
            if user_input_count() > input {
                return Err("focus-changed".to_string());
            }
        }
        Ok(())
    };
    // Without xdotool there is no target either, and blaming a switch of apps would mislead
    if cfg!(target_os = "linux") && !is_wayland() && target.app.is_none() {
        return Err("Typing at the cursor requires 'xdotool'. Install it with: sudo apt install xdotool".into());
    }
    check_focus()?;
    press_keys(backspaces, &sanitize(&text), check_focus)
}

// Wayland does not tell apps which window is in front, so there the text goes to whatever
// has focus. It still cannot submit anything, and live revisions only happen on macOS.
fn is_wayland() -> bool {
    cfg!(target_os = "linux") && std::env::var("XDG_SESSION_TYPE").is_ok_and(|v| v == "wayland")
}

// Pastes the clipboard wherever the cursor is now, not where the recording started
#[tauri::command]
pub async fn paste(app: AppHandle) -> Result<(), String> {
    if !crate::check_accessibility(false) {
        return Err("accessibility".into());
    }
    if cfg!(not(target_os = "linux")) && frontmost(&app).is_none_or(|pid| pid == std::process::id()) {
        return Err("focus-changed".into());
    }
    press_paste()
}

// Pastes into the app the user was in before opening our window
#[tauri::command]
pub async fn paste_into_last_app(app: AppHandle, window: tauri::WebviewWindow) -> Result<(), String> {
    if !crate::check_accessibility(false) {
        return Err("accessibility".into());
    }
    let _ = window.hide();
    #[cfg(target_os = "macos")]
    activate_menu_bar_owner(&app);

    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(1);
    // Nothing is in front at all for a moment while macOS switches
    let arrived = || frontmost(&app).is_some_and(|pid| pid != std::process::id());
    while !arrived() && std::time::Instant::now() < deadline {
        std::thread::sleep(std::time::Duration::from_millis(30));
    }
    // The window is in front before its text field has focus again
    std::thread::sleep(std::time::Duration::from_millis(150));

    let pasted = paste(app).await;
    if pasted.is_err() {
        let _ = window.show();
    }
    pasted
}

// An app without a Dock icon never takes over the menu bar, so while our window is open the
// menu bar still belongs to the app the user came from
#[cfg(target_os = "macos")]
fn activate_menu_bar_owner(app: &AppHandle) {
    use objc::runtime::{Object, BOOL};
    use objc::{class, msg_send, sel, sel_impl};
    const IGNORING_OTHER_APPS: usize = 1 << 1;

    let _ = app.run_on_main_thread(|| unsafe {
        let workspace: *mut Object = msg_send![class!(NSWorkspace), sharedWorkspace];
        let owner: *mut Object = msg_send![workspace, menuBarOwningApplication];
        if !owner.is_null() {
            let _: BOOL = msg_send![owner, activateWithOptions: IGNORING_OTHER_APPS];
        }
    });
}

#[cfg(target_os = "macos")]
fn press_paste() -> Result<(), String> {
    use core_graphics::event::{CGEventFlags, CGEventTapLocation};
    const KEY_V: u16 = 0x09;

    // On macOS 27.3 an app allowed for chosen apps only is reported to lose keys posted at
    // the HID level, but not these
    crate::post_key_event(KEY_V, true, CGEventFlags::CGEventFlagCommand, CGEventTapLocation::Session)?;
    crate::post_key_event(KEY_V, false, CGEventFlags::CGEventFlagCommand, CGEventTapLocation::Session)
}

#[cfg(target_os = "windows")]
fn press_paste() -> Result<(), String> {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
        VIRTUAL_KEY, VK_CONTROL, VK_MENU, VK_SHIFT, VK_V,
    };

    let key = |virtual_key: VIRTUAL_KEY, flags: KEYBD_EVENT_FLAGS| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT { wVk: virtual_key, wScan: 0, dwFlags: flags, time: 0, dwExtraInfo: 0 },
        },
    };
    let down = KEYBD_EVENT_FLAGS(0);
    let inputs = [
        // The shortcut's own modifiers may still be held
        key(VK_SHIFT, KEYEVENTF_KEYUP),
        key(VK_MENU, KEYEVENTF_KEYUP),
        key(VK_CONTROL, down),
        key(VK_V, down),
        key(VK_V, KEYEVENTF_KEYUP),
        key(VK_CONTROL, KEYEVENTF_KEYUP),
    ];
    let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
    if sent as usize != inputs.len() {
        return Err("Windows blocked pasting into this app. It may be running as administrator.".into());
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn press_paste() -> Result<(), String> {
    if is_wayland() {
        run_tool("wtype", &["-M", "ctrl", "-k", "v", "-m", "ctrl"])
    } else {
        run_tool("xdotool", &["key", "--clearmodifiers", "ctrl+v"])
    }
}

// Line breaks could submit a half-finished prompt and control characters could trigger
// shortcuts. Breaks and tabs become one space each, so words stay apart and the caller's
// count of typed characters stays right.
fn sanitize(text: &str) -> String {
    text.replace("\r\n", " ")
        .chars()
        .map(|c| match c {
            '\n' | '\r' | '\t' | '\u{b}' | '\u{c}' | '\u{85}' | '\u{2028}' | '\u{2029}' => ' ',
            other => other,
        })
        .filter(|c| !c.is_control())
        .collect()
}

// Splits into UTF-16 chunks of at most `max` units without cutting a surrogate pair
#[cfg(any(target_os = "macos", test))]
fn utf16_chunks(text: &str, max: usize) -> Vec<Vec<u16>> {
    let mut chunks: Vec<Vec<u16>> = Vec::new();
    for c in text.chars() {
        let mut buf = [0; 2];
        let units = c.encode_utf16(&mut buf);
        match chunks.last_mut() {
            Some(chunk) if chunk.len() + units.len() <= max => chunk.extend_from_slice(units),
            _ => chunks.push(units.to_vec()),
        }
    }
    chunks
}

#[cfg(target_os = "macos")]
fn frontmost(app: &AppHandle) -> Option<u32> {
    use objc::runtime::Object;
    use objc::{class, msg_send, sel, sel_impl};

    let (tx, rx) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let pid = unsafe {
            let workspace: *mut Object = msg_send![class!(NSWorkspace), sharedWorkspace];
            let front: *mut Object = msg_send![workspace, frontmostApplication];
            if front.is_null() {
                None
            } else {
                let pid: i32 = msg_send![front, processIdentifier];
                u32::try_from(pid).ok()
            }
        };
        let _ = tx.send(pid);
    })
    .ok()?;
    // The main thread is stuck while a confirmation dialog is open; don't wait for that
    rx.recv_timeout(std::time::Duration::from_secs(1)).ok()?
}

#[cfg(target_os = "windows")]
fn frontmost(_app: &AppHandle) -> Option<u32> {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};

    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(GetForegroundWindow(), Some(&mut pid)) };
    (pid != 0).then_some(pid)
}

#[cfg(target_os = "linux")]
fn frontmost(_app: &AppHandle) -> Option<u32> {
    let output = std::process::Command::new("xdotool").arg("getactivewindow").output().ok()?;
    String::from_utf8(output.stdout).ok()?.trim().parse().ok()
}

#[cfg(target_os = "macos")]
fn press_keys(
    backspaces: u32,
    text: &str,
    check_focus: impl Fn() -> Result<(), String>,
) -> Result<(), String> {
    use core_graphics::event::{CGEvent, CGEventFlags, CGEventTapLocation, EventField, KeyCode};
    use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};

    // CGEventKeyboardSetUnicodeString uses at most this many units per event
    const MAX_UNITS: usize = 20;
    // Not the session level that a paste uses: with permission for chosen apps only, macOS 27.3
    // is reported to hide the user's keys from user_input, so typing would not stop for them
    const LOCATION: CGEventTapLocation = CGEventTapLocation::HID;
    // Some apps lose keys that arrive in one burst
    let pause = || std::thread::sleep(std::time::Duration::from_millis(2));

    for i in 0..backspaces {
        if i % 10 == 0 {
            check_focus()?;
        }
        crate::post_key_event(KeyCode::DELETE, true, CGEventFlags::CGEventFlagNull, LOCATION)?;
        crate::post_key_event(KeyCode::DELETE, false, CGEventFlags::CGEventFlagNull, LOCATION)?;
        pause();
    }

    for chunk in utf16_chunks(text, MAX_UNITS) {
        check_focus()?;
        for key_down in [true, false] {
            let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
                .map_err(|()| "Failed to create CGEventSource".to_string())?;
            let event = CGEvent::new_keyboard_event(source, 0, key_down)
                .map_err(|()| "Failed to create keyboard event".to_string())?;
            // The user may still be holding the shortcut's modifiers, which would turn the
            // text into shortcuts
            event.set_flags(CGEventFlags::CGEventFlagNull);
            event.set_string_from_utf16_unchecked(&chunk);
            event.set_integer_value_field(EventField::EVENT_SOURCE_USER_DATA, crate::OWN_EVENT);
            event.post(LOCATION);
        }
        pause();
    }
    Ok(())
}

// SendInput queues everything in one uninterrupted batch, so one check beforehand is enough
#[cfg(target_os = "windows")]
fn press_keys(
    backspaces: u32,
    text: &str,
    _check_focus: impl Fn() -> Result<(), String>,
) -> Result<(), String> {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
        KEYEVENTF_UNICODE, VIRTUAL_KEY, VK_BACK,
    };

    let key = |virtual_key: VIRTUAL_KEY, unit: u16, flags: KEYBD_EVENT_FLAGS| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: virtual_key,
                wScan: unit,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };

    let mut inputs = Vec::new();
    for _ in 0..backspaces {
        inputs.push(key(VK_BACK, 0, KEYBD_EVENT_FLAGS(0)));
        inputs.push(key(VK_BACK, 0, KEYEVENTF_KEYUP));
    }
    for unit in text.encode_utf16() {
        inputs.push(key(VIRTUAL_KEY(0), unit, KEYEVENTF_UNICODE));
        inputs.push(key(VIRTUAL_KEY(0), unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP));
    }
    if inputs.is_empty() {
        return Ok(());
    }

    let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
    if sent as usize != inputs.len() {
        return Err("Windows blocked typing into this app. It may be running as administrator.".into());
    }
    Ok(())
}

#[cfg(target_os = "linux")]
pub(crate) fn run_tool(tool: &str, args: &[&str]) -> Result<(), String> {
    let output = std::process::Command::new(tool).args(args).output().map_err(|_| {
        format!("Typing at the cursor requires '{tool}'. Install it with: sudo apt install {tool}")
    })?;
    if !output.status.success() {
        return Err(format!("{tool} failed: {}", String::from_utf8_lossy(&output.stderr).trim()));
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn press_keys(
    backspaces: u32,
    text: &str,
    check_focus: impl Fn() -> Result<(), String>,
) -> Result<(), String> {
    if is_wayland() {
        let mut args = ["-k", "BackSpace"].repeat(backspaces as usize);
        if !text.is_empty() {
            args.extend(["--", text]);
        }
        if args.is_empty() {
            return Ok(());
        }
        return run_tool("wtype", &args);
    }

    if backspaces > 0 {
        let count = backspaces.to_string();
        run_tool("xdotool", &["key", "--clearmodifiers", "--repeat", &count, "BackSpace"])?;
    }
    // Each call types one short piece, so a switch to another app is noticed in between
    let chars: Vec<char> = text.chars().collect();
    for piece in chars.chunks(20) {
        check_focus()?;
        let piece: String = piece.iter().collect();
        run_tool("xdotool", &["type", "--clearmodifiers", "--", &piece])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_never_lets_a_line_break_through() {
        assert_eq!(sanitize("one\r\ntwo\nthree\rfour\tfive"), "one two three four five");
        assert_eq!(sanitize("a\u{2028}b\u{85}c"), "a b c");
        assert_eq!(sanitize("\u{1b}[31mx\u{0}\u{7f}"), "[31mx");
    }

    #[test]
    fn sanitize_keeps_turkish_and_emoji() {
        assert_eq!(sanitize("ığüşöç İ 👩‍💻"), "ığüşöç İ 👩‍💻");
    }

    #[test]
    fn chunks_keep_surrogate_pairs_whole() {
        // The pair would straddle the 20-unit limit
        let text = format!("{}😀b", "a".repeat(19));
        let chunks = utf16_chunks(&text, 20);
        assert_eq!(chunks.iter().map(Vec::len).collect::<Vec<_>>(), vec![19, 3]);
        assert_eq!(String::from_utf16(&chunks.concat()).unwrap(), text);
    }

    #[test]
    fn chunks_fill_up_to_the_limit() {
        assert_eq!(utf16_chunks(&"a".repeat(40), 20).len(), 2);
        assert!(utf16_chunks("", 20).is_empty());
    }
}
