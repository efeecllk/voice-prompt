// Live on-device dictation. The speech engine is a separate Swift binary (engine/main.swift)
// because Apple's SpeechAnalyzer has no C or Objective-C interface. It reads PCM on stdin
// and answers with JSON lines. It only ships in the macOS bundle, so elsewhere starting it
// fails and engine_status reports it as unsupported.

use std::io::{BufRead, BufReader, Read, Write};
use std::process::{Child, Command, Stdio};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

use crate::audio::pcm16;
use crate::recorder::{Audio, Capture};

#[derive(Clone)]
struct Session {
    audio: Sender<Audio>,
    engine: Arc<Mutex<Child>>,
}

// Holds the session until its last event is out, not just until stop_dictation, so events
// of two sessions never mix
#[derive(Default)]
pub struct Dictation(Mutex<Option<Session>>);

#[derive(serde::Serialize, serde::Deserialize)]
pub struct EngineStatus {
    supported: bool,
    installed: bool,
    translation: String,
}

// Tauri puts the sidecar next to the app's own executable, in development and in bundles
fn engine(args: &[&str]) -> Result<Command, String> {
    let app = std::env::current_exe().map_err(|e| e.to_string())?;
    let mut command = Command::new(app.with_file_name("voice-engine"));
    command.args(args);
    Ok(command)
}

fn start_error(err: std::io::Error) -> String {
    format!("Could not start the on-device speech engine: {err}")
}

fn events(stdout: impl Read) -> impl Iterator<Item = Value> {
    BufReader::new(stdout)
        .lines()
        .map_while(Result::ok)
        .filter_map(|line| serde_json::from_str(&line).ok())
}

#[tauri::command]
pub async fn engine_status(locale: String) -> EngineStatus {
    let query = move || -> Option<EngineStatus> {
        let output = engine(&["status", "--locale", &locale]).ok()?.output().ok()?;
        serde_json::from_slice(&output.stdout).ok()
    };
    tauri::async_runtime::spawn_blocking(query)
        .await
        .ok()
        .flatten()
        .unwrap_or_else(|| EngineStatus {
            supported: false,
            installed: false,
            translation: "unsupported".into(),
        })
}

// spawn_blocking because the download can take minutes
#[tauri::command]
pub async fn install_engine_model(app: AppHandle, locale: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || install(&app, &locale))
        .await
        .map_err(|e| e.to_string())?
}

fn install(app: &AppHandle, locale: &str) -> Result<(), String> {
    let mut child = engine(&["install", "--locale", locale])?
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(start_error)?;
    let stdout = child.stdout.take().unwrap();

    let mut result = Err("The speech model download stopped unexpectedly".to_string());
    for event in events(stdout) {
        match event["type"].as_str() {
            Some("progress") => {
                let _ = app.emit("engine-install", event["value"].as_f64());
            }
            Some("done") => result = Ok(()),
            Some("error") => result = Err(event["message"].as_str().unwrap_or_default().to_string()),
            _ => {}
        }
    }
    let _ = child.wait();
    result
}

// async for the same reason as start_recording
#[tauri::command]
pub async fn start_dictation(
    app: AppHandle,
    state: tauri::State<'_, Dictation>,
    locale: String,
    translate: bool,
) -> Result<(), String> {
    let mut slot = state.0.lock().unwrap();
    if slot.is_some() {
        return Err("Already dictating".into());
    }

    crate::typing::remember_target(&app);

    let mut args = vec!["stream", "--locale", locale.as_str()];
    if translate {
        args.push("--translate");
    }
    let mut child = engine(&args)?
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(start_error)?;
    let mut stdin = child.stdin.take().unwrap();
    let stdout = child.stdout.take().unwrap();

    // Record right away rather than after the engine's "ready": the pipe holds what is said
    // meanwhile. The engine sees EOF when the capture ends and drops stdin. A failed write
    // means the engine is gone, which the thread below reports.
    let capture = match Capture::start(&app, move |chunk| stdin.write_all(&pcm16(chunk)).is_ok()) {
        Ok(capture) => capture,
        Err(err) => {
            let _ = child.kill();
            let _ = child.wait();
            return Err(err);
        }
    };

    let child = Arc::new(Mutex::new(child));
    *slot = Some(Session {
        audio: capture.audio.clone(),
        engine: child.clone(),
    });

    std::thread::spawn(move || {
        // Held back until everything is cleaned up, so a new session can start as soon as
        // the frontend sees that this one ended
        let mut last = None;
        for event in events(stdout) {
            match event["type"].as_str() {
                Some("done" | "error") => last = Some(event),
                _ => {
                    let _ = app.emit("dictation", event);
                }
            }
        }

        // Its output is closed, so it is exiting or beyond use; either way reap it
        {
            let mut child = child.lock().unwrap();
            let _ = child.kill();
            let _ = child.wait();
        }

        // If the engine quit first, the capture was cut short and its verdict on the
        // microphone (no audio yet, only silence yet) means nothing
        let stopped_by_user = capture.is_finished();
        let microphone = capture.finish();
        let last = match (microphone, last) {
            (Err(message), _) if stopped_by_user => json!({ "type": "error", "message": message }),
            (_, Some(event)) => event,
            (_, None) => json!({ "type": "error", "message": "The speech engine stopped unexpectedly" }),
        };

        *app.state::<Dictation>().0.lock().unwrap() = None;
        let _ = app.emit("dictation", last);
    });
    Ok(())
}

#[tauri::command]
pub async fn stop_dictation(state: tauri::State<'_, Dictation>) -> Result<(), String> {
    let session = state.0.lock().unwrap().clone().ok_or("Not dictating")?;
    crate::typing::ignore_stop_input();
    let _ = session.audio.send(Audio::Stop);

    // An engine that hangs would block dictation until the app restarts. Killing one that
    // has already been reaped does nothing.
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(30));
        let _ = session.engine.lock().unwrap().kill();
    });
    Ok(())
}

// Translation models are downloaded by the user under Language & Region → Translation Languages
#[tauri::command]
pub fn open_translation_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("x-apple.systempreferences:com.apple.Localization-Settings.extension")
            .status()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    #[cfg(not(target_os = "macos"))]
    {
        Err("On-device translation is only available on macOS".into())
    }
}
