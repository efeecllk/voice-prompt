// Live on-device dictation. An engine is a separate process that reads PCM on stdin and answers
// with JSON lines. Apple's is a Swift binary (engine/main.swift), because SpeechAnalyzer has no
// C or Objective-C interface. It only ships in the macOS bundle, so elsewhere starting it fails
// and engine_status reports it as unsupported. The other is tinyasr_engine.rs.

use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};

use crate::audio::pcm16;
use crate::recorder::{Audio, Capture};
use crate::tinyasr_engine;

// English coding terms that recognition in other languages otherwise mishears: "pul request" for
// "pull request", "komik" for "commit", or "by the way" dropped entirely
const VOCABULARY: [&str; 21] = [
    "by the way", "slash", "ultrathink", "Claude Code", "commit", "pull request", "compact", "clear", "review", "plan",
    "branch", "merge", "main", "backend", "frontend", "endpoint", "bug", "test", "deploy", "refactor", "API",
];

#[derive(Clone, Copy, PartialEq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Engine {
    Local,
    TinyAsr,
}

#[derive(Clone)]
struct Session {
    audio: Sender<Audio>,
    engine: Arc<Mutex<Vec<Child>>>,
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
fn sidecar() -> Result<PathBuf, String> {
    let app = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(app.with_file_name("voice-engine"))
}

fn apple(args: &[&str]) -> Result<Command, String> {
    let mut command = Command::new(sidecar()?);
    command.args(args);
    Ok(command)
}

fn tinyasr(models: &Path, locale: &str, phrases: &str) -> Result<Command, String> {
    let mut command = Command::new(std::env::current_exe().map_err(|e| e.to_string())?);
    command.arg(tinyasr_engine::COMMAND).arg(models).args([locale, phrases]);
    Ok(command)
}

fn models(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_local_data_dir().map_err(|e| e.to_string())
}

// A translator reads the engine's events and answers in its place
fn start(mut engine: Command, translator: Option<Command>) -> Result<(Vec<Child>, ChildStdin, ChildStdout), String> {
    let mut child = engine.stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().map_err(start_error)?;
    let stdin = child.stdin.take().unwrap();
    let mut stdout = child.stdout.take().unwrap();
    let mut children = vec![child];
    if let Some(mut translator) = translator {
        match translator.stdin(stdout).stdout(Stdio::piped()).spawn() {
            Ok(mut child) => {
                stdout = child.stdout.take().unwrap();
                children.push(child);
            }
            Err(err) => {
                stop(&mut children);
                return Err(start_error(err));
            }
        }
    }
    Ok((children, stdin, stdout))
}

fn stop(children: &mut [Child]) {
    for child in children {
        let _ = child.kill();
        let _ = child.wait();
    }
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
pub async fn engine_status(app: AppHandle, engine: Engine, locale: String) -> EngineStatus {
    let tinyasr = (engine == Engine::TinyAsr).then(|| {
        let installed = models(&app).is_ok_and(|models| tinyasr_engine::is_installed(&models, &locale));
        (tinyasr_engine::supports(&locale), installed)
    });
    let query = move || -> Option<EngineStatus> {
        let output = apple(&["status", "--locale", &locale]).ok()?.output().ok()?;
        serde_json::from_slice(&output.stdout).ok()
    };
    let mut status = tauri::async_runtime::spawn_blocking(query)
        .await
        .ok()
        .flatten()
        .unwrap_or_else(|| EngineStatus {
            supported: false,
            installed: false,
            translation: "unsupported".into(),
        });
    // Apple's translation works with the words of either engine
    if let Some((supported, installed)) = tinyasr {
        status = EngineStatus { supported, installed, ..status };
    }
    status
}

// spawn_blocking because the download can take minutes
#[tauri::command]
pub async fn install_engine_model(app: AppHandle, engine: Engine, locale: String) -> Result<(), String> {
    if engine == Engine::TinyAsr {
        let models = models(&app)?;
        return tinyasr_engine::install(&models, &locale, |progress| {
            let _ = app.emit("engine-install", progress);
        })
        .await;
    }
    tauri::async_runtime::spawn_blocking(move || install(&app, "install", &locale))
        .await
        .map_err(|e| e.to_string())?
}

// Returns once the languages are on this computer. Apple's own window asks for them.
#[tauri::command]
pub async fn install_translation(app: AppHandle, locale: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || install(&app, "install-translation", &locale))
        .await
        .map_err(|e| e.to_string())?
}

fn install(app: &AppHandle, command: &str, locale: &str) -> Result<(), String> {
    let mut child = apple(&[command, "--locale", locale])?
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(start_error)?;
    let stdout = child.stdout.take().unwrap();

    let mut result = Err("The download stopped unexpectedly".to_string());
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
    engine: Engine,
    locale: String,
    translate: bool,
    phrases: Vec<String>,
) -> Result<(), String> {
    let mut slot = state.0.lock().unwrap();
    if slot.is_some() {
        return Err("Already dictating".into());
    }

    crate::typing::remember_target(&app);

    let phrases = [&VOCABULARY.map(String::from), phrases.as_slice()].concat().join("\n");
    let (command, translator) = match engine {
        Engine::Local => {
            let mut command = apple(&["stream", "--locale", &locale, "--phrases", &phrases])?;
            command.args(translate.then_some("--translate"));
            (command, None)
        }
        Engine::TinyAsr => {
            let translator = translate.then(|| apple(&["translate", "--locale", &locale])).transpose()?;
            (tinyasr(&models(&app)?, &locale, &phrases)?, translator)
        }
    };
    let (mut children, mut stdin, stdout) = start(command, translator)?;

    // Record right away rather than after the engine's "ready": the pipe holds what is said
    // meanwhile. The engine sees EOF when the capture ends and drops stdin. A failed write
    // means the engine is gone, which the thread below reports.
    let capture = match Capture::start(&app, move |chunk| stdin.write_all(&pcm16(chunk)).is_ok()) {
        Ok(capture) => capture,
        Err(err) => {
            stop(&mut children);
            return Err(err);
        }
    };

    let children = Arc::new(Mutex::new(children));
    *slot = Some(Session {
        audio: capture.audio.clone(),
        engine: children.clone(),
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
        stop(&mut children.lock().unwrap());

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
        stop(&mut session.engine.lock().unwrap());
    });
    Ok(())
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn stopping_also_ends_a_translator_that_hangs() {
        let mut translator = Command::new("sleep");
        translator.arg("600");
        let (mut children, _stdin, mut stdout) = start(Command::new("cat"), Some(translator)).unwrap();
        stop(&mut children);
        let mut rest = String::new();
        assert_eq!(stdout.read_to_string(&mut rest).unwrap(), 0);
    }
}
