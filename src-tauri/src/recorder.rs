// Native microphone capture. WebKit holds getUserMedia requests while the page is
// hidden, so recording through the webview fails whenever the window is not on screen,
// which is exactly the case for the global shortcut.

use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{ErrorKind, FromSample, SampleFormat, SizedSample};
use tauri::{AppHandle, Emitter};

use crate::audio::{pcm16, LevelMeter, Resampler};

const OUTPUT_RATE: u32 = 16_000;

const MICROPHONE_LOST: &str = "The microphone stopped or was disconnected.";

type Samples = Arc<Mutex<Vec<f32>>>;

#[derive(Default)]
pub struct Recording(Mutex<Option<(Capture, Samples)>>);

// async so it runs off the main thread: macOS audio setup and teardown can need the main
// thread, and a synchronous command blocking it deadlocks
#[tauri::command]
pub async fn start_recording(app: AppHandle, state: tauri::State<'_, Recording>) -> Result<(), String> {
    let mut slot = state.0.lock().unwrap();
    if slot.is_some() {
        return Err("Already recording".into());
    }

    crate::typing::remember_target(&app);
    let samples = Samples::default();
    let sink = samples.clone();
    let capture = Capture::start(&app, move |chunk| {
        sink.lock().unwrap().extend_from_slice(chunk);
        true
    })?;
    *slot = Some((capture, samples));
    Ok(())
}

#[tauri::command]
pub async fn stop_recording(state: tauri::State<'_, Recording>) -> Result<tauri::ipc::Response, String> {
    let (capture, samples) = state.0.lock().unwrap().take().ok_or("Not recording")?;
    let ended = capture.finish();
    let samples = samples.lock().unwrap();
    recorded(ended, &samples).map(tauri::ipc::Response::new)
}

// What was said before the microphone went away is still worth transcribing
fn recorded(ended: Result<(), String>, samples: &[f32]) -> Result<Vec<u8>, String> {
    match ended {
        Err(message) if message != MICROPHONE_LOST => Err(message),
        _ => Ok(encode_wav(samples, OUTPUT_RATE)),
    }
}

// What the capture thread receives. Stop and Lost travel the same channel as the audio, so
// everything captured before them is still processed.
pub enum Audio {
    Samples(Vec<f32>),
    Stop,
    Lost,
}

// A running microphone stream. cpal streams are not Send on every platform, so each
// capture owns a thread that holds the stream until told to stop.
pub struct Capture {
    pub audio: Sender<Audio>,
    thread: JoinHandle<Result<(), String>>,
}

impl Capture {
    // `write` gets 16 kHz mono chunks on the capture thread, where it may block, and
    // returns false to end the capture. It is dropped when the capture ends.
    pub fn start(app: &AppHandle, write: impl FnMut(&[f32]) -> bool + Send + 'static) -> Result<Self, String> {
        let (audio, incoming) = mpsc::channel();
        let (ready_tx, ready_rx) = mpsc::channel();
        let app = app.clone();
        let sink = audio.clone();
        let thread = std::thread::spawn(move || run(app, sink, incoming, ready_tx, write));

        // Wait for the stream to start so a missing device surfaces here, not on stop
        ready_rx
            .recv()
            .map_err(|_| "Recording thread exited unexpectedly".to_string())??;
        Ok(Self { audio, thread })
    }

    pub fn is_finished(&self) -> bool {
        self.thread.is_finished()
    }

    pub fn finish(self) -> Result<(), String> {
        let _ = self.audio.send(Audio::Stop);
        self.thread
            .join()
            .map_err(|_| "Recording thread panicked".to_string())?
    }
}

fn run(
    app: AppHandle,
    sink: Sender<Audio>,
    incoming: Receiver<Audio>,
    ready: Sender<Result<(), String>>,
    write: impl FnMut(&[f32]) -> bool,
) -> Result<(), String> {
    let (stream, rate) = match open_stream(sink) {
        Ok(opened) => opened,
        Err(err) => {
            let _ = ready.send(Err(err.clone()));
            return Err(err);
        }
    };
    let _ = ready.send(Ok(()));

    let show_level = |level| {
        let _ = app.emit("mic-level", level);
    };
    process_audio(incoming, rate, || drop(stream), show_level, write)
}

fn process_audio(
    incoming: Receiver<Audio>,
    rate: u32,
    close_stream: impl FnOnce(),
    mut show_level: impl FnMut(f32),
    mut write: impl FnMut(&[f32]) -> bool,
) -> Result<(), String> {
    let mut resampler = Resampler::new(rate, OUTPUT_RATE);
    let mut meter = LevelMeter::default();
    let mut empty = true;
    let mut silent = true;
    let mut process = |samples: Vec<f32>| {
        empty &= samples.is_empty();
        silent &= samples.iter().all(|s| *s == 0.0);
        let chunk = resampler.push(&samples);
        meter.push(&chunk, &mut show_level);
        write(&chunk)
    };

    let mut lost = false;
    while let Ok(message) = incoming.recv() {
        match message {
            Audio::Samples(samples) => {
                if !process(samples) {
                    return Ok(());
                }
            }
            Audio::Lost => {
                lost = true;
                break;
            }
            Audio::Stop => break,
        }
    }
    close_stream();
    // The device may have delivered one more buffer before it closed
    for message in incoming.try_iter() {
        if let Audio::Samples(samples) = message {
            process(samples);
        }
    }

    if empty {
        return Err("No audio recorded".into());
    }
    // macOS delivers pure silence instead of an error when microphone access is off
    if silent {
        return Err("No sound was captured. Check that Voice Prompt is allowed under System Settings → Privacy & Security → Microphone.".into());
    }
    if lost {
        return Err(MICROPHONE_LOST.into());
    }
    Ok(())
}

fn open_stream(sink: Sender<Audio>) -> Result<(cpal::Stream, u32), String> {
    let device = cpal::default_host()
        .default_input_device()
        .ok_or("No microphone found")?;
    let supported = device.default_input_config().map_err(|e| e.to_string())?;
    let config = supported.config();

    let stream = match supported.sample_format() {
        SampleFormat::F32 => build::<f32>(&device, config, sink),
        SampleFormat::I16 => build::<i16>(&device, config, sink),
        SampleFormat::I32 => build::<i32>(&device, config, sink),
        SampleFormat::U16 => build::<u16>(&device, config, sink),
        other => return Err(format!("Unsupported microphone sample format {other:?}")),
    }?;
    stream.play().map_err(|e| e.to_string())?;
    Ok((stream, config.sample_rate))
}

// Keeps the first channel as f32; that's enough for speech. The callback runs on the
// audio thread, so it only queues the samples and never waits.
fn build<T>(device: &cpal::Device, config: cpal::StreamConfig, sink: Sender<Audio>) -> Result<cpal::Stream, String>
where
    T: SizedSample,
    f32: FromSample<T>,
{
    let channels = config.channels as usize;
    let lost = sink.clone();
    device
        .build_input_stream(
            config,
            move |data: &[T], _| {
                let samples = data.iter().step_by(channels).map(|s| s.to_sample::<f32>()).collect();
                let _ = sink.send(Audio::Samples(samples));
            },
            move |err| {
                eprintln!("Recording stream error: {err}");
                if ends_stream(err.kind()) {
                    let _ = lost.send(Audio::Lost);
                }
            },
            None,
        )
        .map_err(|e| e.to_string())
}

// Most stream errors are glitches the recording survives. StreamInvalidated means a stopped
// stream on macOS, but on Windows also that another microphone became the default while this
// one still records.
fn ends_stream(kind: ErrorKind) -> bool {
    kind == ErrorKind::DeviceNotAvailable || (cfg!(target_os = "macos") && kind == ErrorKind::StreamInvalidated)
}

// 16-bit PCM mono WAV
fn encode_wav(samples: &[f32], rate: u32) -> Vec<u8> {
    let data_len = (samples.len() * 2) as u32;
    let mut wav = Vec::with_capacity(44 + data_len as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_len).to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt ");
    wav.extend_from_slice(&16u32.to_le_bytes()); // fmt chunk size
    wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
    wav.extend_from_slice(&1u16.to_le_bytes()); // mono
    wav.extend_from_slice(&rate.to_le_bytes());
    wav.extend_from_slice(&(rate * 2).to_le_bytes()); // byte rate
    wav.extend_from_slice(&2u16.to_le_bytes()); // block align
    wav.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_len.to_le_bytes());
    wav.extend_from_slice(&pcm16(samples));
    wav
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wav_header_describes_16k_mono_pcm() {
        let wav = encode_wav(&[0.0, 1.0, -1.0], 16_000);
        assert_eq!(wav.len(), 44 + 6);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(u32::from_le_bytes(wav[24..28].try_into().unwrap()), 16_000);
        assert_eq!(u16::from_le_bytes(wav[22..24].try_into().unwrap()), 1);
        assert_eq!(i16::from_le_bytes(wav[46..48].try_into().unwrap()), i16::MAX);
        assert_eq!(i16::from_le_bytes(wav[48..50].try_into().unwrap()), -i16::MAX);
    }

    // Runs a capture at the output rate and returns how it ended and what it passed on
    fn capture(messages: Vec<Audio>) -> (Result<(), String>, Vec<f32>) {
        let (audio, incoming) = mpsc::channel();
        for message in messages {
            audio.send(message).unwrap();
        }
        let mut heard = Vec::new();
        let ended = process_audio(incoming, OUTPUT_RATE, || {}, |_| {}, |chunk| {
            heard.extend_from_slice(chunk);
            true
        });
        (ended, heard)
    }

    #[test]
    fn a_lost_microphone_ends_the_capture_and_keeps_the_audio() {
        let speech = vec![0.5; 1600];
        let (_, whole) = capture(vec![Audio::Samples(speech.clone()), Audio::Stop]);
        let (ended, heard) = capture(vec![Audio::Samples(speech), Audio::Lost, Audio::Stop]);

        assert_eq!(ended, Err(MICROPHONE_LOST.to_string()));
        assert!(!heard.is_empty());
        assert_eq!(heard, whole);
        assert_eq!(recorded(ended, &heard).unwrap().len(), 44 + heard.len() * 2);
    }

    #[test]
    fn a_capture_without_sound_has_nothing_to_return() {
        let (ended, heard) = capture(vec![Audio::Lost, Audio::Stop]);
        assert!(recorded(ended, &heard).unwrap_err().starts_with("No audio recorded"));

        let (ended, heard) = capture(vec![Audio::Samples(vec![0.0; 1600]), Audio::Stop]);
        assert!(recorded(ended, &heard).unwrap_err().starts_with("No sound was captured"));
    }

    #[test]
    fn glitches_and_a_rerouted_stream_do_not_end_the_capture() {
        assert!(ends_stream(ErrorKind::DeviceNotAvailable));
        assert_eq!(ends_stream(ErrorKind::StreamInvalidated), cfg!(target_os = "macos"));
        for kind in [ErrorKind::DeviceChanged, ErrorKind::Xrun, ErrorKind::RealtimeDenied] {
            assert!(!ends_stream(kind), "{kind:?}");
        }
    }
}
