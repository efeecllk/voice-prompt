// The TinyASR speech engine (https://github.com/dkaraush/tinyasr): small open models that run on any
// system. Recognition runs in a second process of this app that speaks the same protocol as
// engine/main.swift, so dictation.rs can stop a hung engine and the memory is freed after use.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Instant;

use flate2::write::GzDecoder;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tinyasr::{Event, Models, Options, Session, Word};

// The first argument that makes this app run as the engine
pub const COMMAND: &str = "tinyasr-engine";

const REVISION: &str = "0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239";
const VAD: (&str, &str) = ("silero_vad.onnx", "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13");

// File, SHA-256 of the download, and the languages to use it for, by the model's own names
const PACKS: &[(&str, &str, &[&str])] = &[
    ("tr-az", "8c24de3262e4615cb0734a32be7ebf9e48eaddf60d9a9bfd4f95d16bb0691a78", &["tr", "az"]),
    ("en-ru-uk", "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53", &["en", "ru", "uk"]),
    ("en-es-it-pt", "7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20", &["es", "it", "pt"]),
    ("fr-de", "bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226", &["fr", "de"]),
    ("am", "51a75b6df8bdc1b1d220015c5a9849499dfe63b8e1c59b7e9d4fa5777f6bb827", &["am"]),
    ("ar", "ab77dcb6a17fd2b4b0d0ecf1534f6b1147ab28dbabcd6e5a4c4340bdd5eeb4e3", &["ar"]),
    ("be", "550c75a2e67f7d9a8f9a294a30d174ea3d4e6823035ce7905581f034c406f744", &["be"]),
    ("bg-sr-hr-bs-sl-mk", "5a0818f88129b4ca15a6e5684901329a056661d9b8b8025d69ac8bb242d9d189", &["bg", "sr", "hr", "bs", "sl", "mk"]),
    ("bn", "acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791", &["bn"]),
    ("el", "d3f8672c1908d2bcc34c92ee33b32ea89deea0c0e94559b923d5b4a7f3cc2361", &["el"]),
    ("en-km", "3c967ecf85208ef859f8610084df306b844f01a82f072aeda1413f960774d590", &["km"]),
    ("fa", "88dce8f9af55e337f325834222808017fe5764a35e5a8ac52375b4779808e71f", &["fa"]),
    ("gu-bn-pa-si-or-as", "5199fb8981ed019731d7baa1b078043607814b9c10ee76f0ef741a4583d9c83d", &["gu", "pa", "si", "or", "as"]),
    ("he", "dcda824d137c690816796803af6dfccaab82beb3a1d9387e446803b12aa2d365", &["he"]),
    ("hi-mr-ur", "e3e961db0dfb0fc7508b70015280a1e7aae97d5a458840ca08b7d475e59a94ed", &["hi", "mr", "ur"]),
    ("hu-fi-et", "1a9748a89206e1dd0d34111d36e9c26e6ce81118da9258287601adcaaebca353", &["hu", "fi", "et"]),
    ("id-ms", "5f4dc3a9a59b4ffbac3dfcef3cbd487c1859cb3967f38c1400e7a85230ae7eac", &["id", "ms"]),
    ("ja", "a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7", &["ja"]),
    ("ka-hy", "28977ea8f4dae34968e1bc8f717dc8c34773fdbad97e5991c4fa369e22e5d73b", &["ka", "hy"]),
    ("kk-ky", "9af0bc3bb49824d7c5e02a9f81118b19d5d8984af75479a8ab18e8e0ccc7bd12", &["kk"]),
    ("ko", "90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0", &["ko"]),
    ("lt-lv", "908d833e27a77289c20ff114b9567e45836d33eb7b79af037df649906b7d6991", &["lt", "lv"]),
    ("mn", "4ad0c074a4996f2e7de27a96504b5967fb53dc218b1c701c7c7b34d87f50f295", &["mn"]),
    ("my", "d0deec7b8c745e5f66424c3b98e745d300b0c5f881372a040216dfcbdffda7ce", &["my"]),
    ("nl-sv-no-da-is-af", "f3953e13b986071c11fc333ae6d9ca973fc0a67e9364fb5203e4ac7082e8d234", &["nl", "sv", "no-Bokmål", "no-Nynorsk", "da", "is", "af"]),
    ("pl-cs-sk", "66ecf9a7b787e9dc77e8b1eb56357e38f309101ea8c531825b34961f8da891fd", &["pl", "cs", "sk"]),
    ("ro-sq", "3ded1e7a2330cf38ebabbf1521d90f91ab6f3c32fbf01be009910fc190546d91", &["ro", "sq"]),
    ("ta-te-kn-ml", "650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853", &["ta", "te", "kn", "ml"]),
    ("tg", "362f72d70df36b7c7dfeb78b440165d2c3035468dcb39eed0997aa371ebe2f69", &["tg"]),
    ("th-lo", "0293cfe94a3a344c308365e348570427d6436f7bcc737da961d69eedc4c2b7d8", &["th", "lo"]),
    ("tk", "17c8a03f92f6a80f3d20536fea81b685b8fe801f7b2226c767cf0f27fb27c967", &["tk"]),
    ("tt-ba", "3417ec872ce7cd9fff0935534a01d788d05b66d5c3e1b6c84f2b46d020442052", &["tt", "ba"]),
    ("uz", "28593eb4d94907077162a508c3953913e25ee1ae7e1c49888812e86e4a955546", &["uz-Latn"]),
    ("vi", "57435cb0ccc03aabd571b15fe550dcb5474f7abc75d4e7f541aaa7d5cf6d25fe", &["vi"]),
    ("yue", "8e7cce5aed5c546930259bb7f0eb5073b72194c2a403775b5b30e00c32fec29e", &["yue"]),
    ("zh", "533cd1ccf30fc6f4e0308dfa81f80f0323bacc51a927c1850a24e7a8e176bb59", &["zh-Hans", "zh-Hant"]),
];

struct Pack {
    file: String,
    sha256: &'static str,
    language: &'static str,
}

fn pack(locale: &str) -> Option<Pack> {
    let mut subtags = locale.split('-');
    let language = match subtags.next()? {
        "nb" | "no" => "no-Bokmål",
        "nn" => "no-Nynorsk",
        "uz" => "uz-Latn",
        "zh" if subtags.any(|tag| ["TW", "HK", "MO", "Hant"].contains(&tag)) => "zh-Hant",
        "zh" => "zh-Hans",
        other => other,
    };
    PACKS.iter().find_map(|(name, sha256, languages)| {
        let language = languages.iter().find(|known| **known == language)?;
        Some(Pack { file: format!("{name}.tzf"), sha256, language })
    })
}

// Models of another revision are never mixed in, because the revision is part of the path
fn folder(models: &Path) -> PathBuf {
    models.join("tinyasr").join(REVISION)
}

pub fn supports(locale: &str) -> bool {
    pack(locale).is_some()
}

pub fn is_installed(models: &Path, locale: &str) -> bool {
    let folder = folder(models);
    pack(locale).is_some_and(|pack| folder.join(pack.file).exists() && folder.join(VAD.0).exists())
}

pub async fn install(models: &Path, locale: &str, mut on_progress: impl FnMut(f64)) -> Result<(), String> {
    let pack = pack(locale).ok_or_else(|| unsupported(locale))?;
    let folder = folder(models);
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    // reqwest comes without a TLS provider; the updater uses the same one
    let _ = rustls::crypto::ring::default_provider().install_default();
    download(&folder, VAD.0, VAD.1, |_| {}).await?;
    download(&folder, &pack.file, pack.sha256, &mut on_progress).await
}

async fn download(folder: &Path, file: &str, sha256: &str, mut on_progress: impl FnMut(f64)) -> Result<(), String> {
    let target = folder.join(file);
    if target.exists() {
        return Ok(());
    }
    let failed = |_| "The download stopped unexpectedly".to_string();
    let url = format!("https://huggingface.co/TelegramMessenger/TinyASR/resolve/{REVISION}/models/{file}.gz");
    let mut response = reqwest::get(url).await.and_then(|r| r.error_for_status()).map_err(failed)?;
    let size = response.content_length();

    let partial = folder.join(format!("{file}.part"));
    let mut hash = Sha256::new();
    let mut unzipped = GzDecoder::new(std::fs::File::create(&partial).map_err(|e| e.to_string())?);
    let mut received = 0;
    while let Some(chunk) = response.chunk().await.map_err(failed)? {
        hash.update(&chunk);
        unzipped.write_all(&chunk).map_err(|e| e.to_string())?;
        received += chunk.len() as u64;
        if let Some(size) = size {
            on_progress(received as f64 / size as f64);
        }
    }
    unzipped.finish().map_err(|e| e.to_string())?;

    let found: String = hash.finalize().iter().map(|byte| format!("{byte:02x}")).collect();
    if found != sha256 {
        let _ = std::fs::remove_file(&partial);
        return Err("The downloaded speech model is damaged. Please try again.".into());
    }
    std::fs::rename(partial, target).map_err(|e| e.to_string())
}

fn unsupported(locale: &str) -> String {
    format!("TinyASR does not support {locale}.")
}

// tinyasr-engine <models folder> <locale> <phrases, one per line>
pub fn run_engine(args: &[String]) -> i32 {
    let [models, locale, phrases] = args else { return 2 };
    let mut out = std::io::stdout();
    let result = recognise(Path::new(models), locale, phrases, std::io::stdin(), |event| writeln!(out, "{event}").is_ok());
    let last = match &result {
        Ok(()) => json!({ "type": "done" }),
        Err(message) => json!({ "type": "error", "message": message }),
    };
    let _ = writeln!(out, "{last}");
    result.is_err() as i32
}

fn recognise(
    folder_of_models: &Path,
    locale: &str,
    phrases: &str,
    pcm: impl Read + Send + 'static,
    mut emit: impl FnMut(Value) -> bool,
) -> Result<(), String> {
    let pack = pack(locale).ok_or_else(|| unsupported(locale))?;
    let folder = folder(folder_of_models);
    let mut models = Models::load_file(folder.join(pack.file), folder.join(VAD.0))?;
    // Two threads take about a third less processor time than four, at much the same speed
    models.set_threads(2);
    // With a clock, a slow computer refreshes the words less often instead of falling behind
    let started = Instant::now();
    let clock: Box<dyn Fn() -> f64> = Box::new(move || started.elapsed().as_secs_f64());
    let mut session = Session::new(&models, pack.language, Options { clock: Some(clock), low_cpu: true, ..Options::default() })?;
    session.set_context_phrases(&phrases.lines().collect::<Vec<_>>(), tinyasr::DEFAULT_CONTEXT_SCORE);
    emit(json!({ "type": "ready" }));

    let audio = read_audio(pcm);
    while let Ok(mut samples) = audio.recv() {
        // Catches up in one go when recognition is slower than speech
        samples.extend(audio.try_iter().flatten());
        for event in session.push(&samples) {
            if message(event).is_some_and(|message| !emit(message)) {
                return Ok(());
            }
        }
    }
    session.finish().into_iter().filter_map(message).for_each(|message| {
        emit(message);
    });
    Ok(())
}

// On its own thread, so the app never blocks on a full pipe
fn read_audio(mut pcm: impl Read + Send + 'static) -> mpsc::Receiver<Vec<f32>> {
    let (sender, receiver) = mpsc::channel();
    std::thread::spawn(move || {
        let mut buffer = [0; 32_000];
        let mut held = 0;
        while let Ok(read @ 1..) = pcm.read(&mut buffer[held..]) {
            let filled = held + read;
            // A read can end in the middle of a sample
            let whole = filled / 2 * 2;
            let samples = buffer[..whole].chunks_exact(2).map(|s| i16::from_le_bytes([s[0], s[1]]) as f32 / 32_768.0);
            if sender.send(samples.collect()).is_err() {
                return;
            }
            buffer.copy_within(whole..filled, 0);
            held = filled - whole;
        }
    });
    receiver
}

fn message(event: Event) -> Option<Value> {
    match event {
        Event::Commit(words) if !words.is_empty() => Some(json!({ "type": "final", "text": text(&words) })),
        Event::Partial { mut open, tail } => {
            open.extend(tail);
            Some(json!({ "type": "partial", "text": text(&open) }))
        }
        _ => None,
    }
}

fn text(words: &[Word]) -> String {
    let mut text = String::new();
    for word in words {
        if !text.is_empty() && !word.join {
            text.push(' ');
        }
        text.push_str(&word.text);
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    fn language(locale: &str) -> Option<(String, &'static str)> {
        pack(locale).map(|pack| (pack.file, pack.language))
    }

    #[test]
    fn a_locale_finds_its_model_and_the_name_the_model_uses() {
        assert_eq!(language("tr-TR"), Some(("tr-az.tzf".into(), "tr")));
        assert_eq!(language("en-GB"), Some(("en-ru-uk.tzf".into(), "en")));
        assert_eq!(language("nb-NO"), Some(("nl-sv-no-da-is-af.tzf".into(), "no-Bokmål")));
        assert_eq!(language("zh-CN"), Some(("zh.tzf".into(), "zh-Hans")));
        assert_eq!(language("zh-TW"), Some(("zh.tzf".into(), "zh-Hant")));
        assert_eq!(language("yue-CN"), Some(("yue.tzf".into(), "yue")));
        assert_eq!(language("cy"), None);
    }

    #[test]
    fn words_are_joined_the_way_their_language_writes_them() {
        let word = |text: &str, join| Word { text: text.into(), start: 0.0, end: 0.0, join };
        assert_eq!(text(&[word("Testleri", false), word("çalıştır.", false)]), "Testleri çalıştır.");
        assert_eq!(text(&[word("你", false), word("好", true)]), "你好");
    }

    // cargo test --lib -- --ignored
    #[test]
    #[ignore = "downloads 40 MB"]
    fn a_downloaded_model_writes_down_speech() {
        let models = std::env::temp_dir().join("voice-prompt-tinyasr-test");
        let _ = std::fs::remove_dir_all(&models);
        let mut last = 0.0;
        assert!(!is_installed(&models, "en-US"));
        tauri::async_runtime::block_on(install(&models, "en-US", |progress| last = progress)).unwrap();
        assert_eq!(last, 1.0);
        assert!(is_installed(&models, "en-US"));
        assert!(!is_installed(&models, "ja-JP"));

        // President Kennedy's inaugural address, in the public domain
        let speech = include_bytes!("../testdata/jfk.pcm");
        let mut finals = String::new();
        recognise(&models, "en-US", "", &speech[..], |event| {
            if event["type"] == "final" {
                finals += event["text"].as_str().unwrap();
            }
            true
        })
        .unwrap();
        let heard = finals.to_lowercase();
        assert!(heard.contains("ask not what your country can do for you"), "{finals}");
    }

    #[test]
    fn a_sample_split_over_two_reads_stays_whole() {
        struct OneByte(Vec<u8>);
        impl Read for OneByte {
            fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
                if self.0.is_empty() {
                    return Ok(0);
                }
                buffer[0] = self.0.remove(0);
                Ok(1)
            }
        }
        let samples: Vec<f32> = read_audio(OneByte(vec![0x00, 0x40, 0x00, 0xc0])).iter().flatten().collect();
        assert_eq!(samples, [0.5, -0.5]);
    }
}
