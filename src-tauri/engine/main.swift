// voice-engine: on-device dictation for Voice Prompt, built on Apple's SpeechAnalyzer (macOS 26+).
//
//   voice-engine status  --locale tr-TR
//   voice-engine install --locale tr-TR
//   voice-engine install-translation --locale tr-TR   (shows Apple's download window)
//   voice-engine stream  --locale tr-TR [--translate] [--phrases <one per line>]   (stdin: s16le mono 16 kHz PCM, EOF finishes)
//   voice-engine translate --locale tr-TR   (stdin: the events of a stream; answers with the same events, translated)
//
// Every command answers with JSON lines on stdout.

import AVFoundation
import Speech
import SwiftUI
import Translation

struct EngineError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

func emit(_ event: [String: Any]) {
    var line = try! JSONSerialization.data(withJSONObject: event, options: [.sortedKeys, .withoutEscapingSlashes])
    line.append(UInt8(ascii: "\n"))
    // Unbuffered, so each line reaches the app as soon as it is written.
    try? FileHandle.standardOutput.write(contentsOf: line)
}

/// Apple has two recognisers with different languages. DictationTranscriber comes first, because it is the
/// one that also takes contextual strings; SpeechTranscriber adds Bengali, Urdu, Tamil and others.
enum Transcriber {
    case dictation(DictationTranscriber)
    case speech(SpeechTranscriber)

    init(_ locale: Locale) async throws {
        if let supported = await DictationTranscriber.supportedLocale(equivalentTo: locale) {
            // progressiveLongDictation finalises only at the very end; this also finalises at every pause.
            var preset = DictationTranscriber.Preset.progressiveLongDictation
            preset.reportingOptions.insert(.frequentFinalization)
            self = .dictation(DictationTranscriber(locale: supported, preset: preset))
        } else if SpeechTranscriber.isAvailable, let supported = await SpeechTranscriber.supportedLocale(equivalentTo: locale) {
            self = .speech(SpeechTranscriber(locale: supported, preset: .progressiveTranscription))
        } else {
            throw EngineError("On-device dictation does not support \(locale.identifier).")
        }
    }

    var module: any SpeechModule {
        switch self {
        case .dictation(let transcriber): transcriber
        case .speech(let transcriber): transcriber
        }
    }

    /// AssetInventory.status reports only models this process's app has reserved, so a model that is already
    /// on the Mac (macOS Dictation shares them) would look missing. installedLocales lists what is really there.
    var isInstalled: Bool {
        get async {
            switch self {
            case .dictation(let transcriber):
                let installed = await DictationTranscriber.installedLocales.map(\.identifier)
                return transcriber.selectedLocales.contains { installed.contains($0.identifier) }
            case .speech(let transcriber):
                let installed = await SpeechTranscriber.installedLocales.map(\.identifier)
                return transcriber.selectedLocales.contains { installed.contains($0.identifier) }
            }
        }
    }

    func forEachResult(_ body: (_ text: String, _ isFinal: Bool) async -> Void) async throws {
        switch self {
        case .dictation(let transcriber):
            for try await result in transcriber.results { await body(String(result.text.characters), result.isFinal) }
        case .speech(let transcriber):
            for try await result in transcriber.results { await body(String(result.text.characters), result.isFinal) }
        }
    }
}

let english = Locale.Language(identifier: "en")

func translationStatus(_ locale: Locale) async -> LanguageAvailability.Status {
    await LanguageAvailability().status(from: locale.language, to: english)
}

func status(_ locale: Locale) async {
    let transcriber = try? await Transcriber(locale)
    var installed = false
    if let transcriber { installed = await transcriber.isInstalled }
    let translation = switch await translationStatus(locale) {
    case .installed: "installed"
    case .supported: "supported"
    default: "unsupported"
    }
    emit(["supported": transcriber != nil, "installed": installed, "translation": translation])
}

func install(_ locale: Locale) async throws {
    let transcriber = try await Transcriber(locale)
    // nil means there is nothing left to download.
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber.module]) {
        let progress = Task {
            while !Task.isCancelled {
                emit(["type": "progress", "value": request.progress.fractionCompleted])
                try await Task.sleep(for: .milliseconds(250))
            }
        }
        defer { progress.cancel() }
        try await request.downloadAndInstall()
    }
    emit(["type": "progress", "value": 1])
    emit(["type": "done"])
}

/// Apple downloads translation languages only from its own sheet, which needs a SwiftUI view to hang from.
struct TranslationInstaller: View {
    let locale: Locale
    @State private var configuration: TranslationSession.Configuration?

    var body: some View {
        Color.clear
            .onAppear { configuration = .init(source: locale.language, target: english) }
            .translationTask(configuration) { session in
                do {
                    try await session.prepareTranslation()
                    NSApplication.shared.windows.forEach { $0.orderOut(nil) }
                    // The sheet can be closed while the download goes on in the background.
                    for _ in 0..<600 where await translationStatus(locale) != .installed {
                        try await Task.sleep(for: .seconds(1))
                    }
                    guard await translationStatus(locale) == .installed else {
                        throw EngineError("The translation download has not finished yet. Try again in a few minutes.")
                    }
                    emit(["type": "done"])
                    exit(0)
                } catch {
                    emit(["type": "error", "message": error.localizedDescription])
                    exit(1)
                }
            }
    }
}

@MainActor
func installTranslation(_ locale: Locale) {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 420, height: 260), styleMask: [.titled], backing: .buffered, defer: false)
    window.title = "Voice Prompt"
    window.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
    window.contentView = NSHostingView(rootView: TranslationInstaller(locale: locale))
    window.center()
    window.makeKeyAndOrderFront(nil)
    app.activate(ignoringOtherApps: true)
    app.run()
}

/// Translates the words that are still being recognised, so English appears while the user speaks.
/// Only the newest version counts: those that arrive during a translation replace each other.
actor Preview {
    private let session: TranslationSession
    private var waiting: String?
    private var busy = false
    private var sentence = 0

    init(_ session: TranslationSession) { self.session = session }

    /// The first translation waits seconds for the model to load, so that happens while the user starts talking.
    func warmUp() async { _ = try? await session.translate("OK") }

    func update(_ text: String) {
        waiting = text
        guard !busy else { return }
        busy = true
        Task {
            while let text = waiting {
                waiting = nil
                let current = sentence
                let translation = try? await session.translate(text).targetText
                if let translation, current == sentence { emit(["type": "preview", "translation": translation]) }
            }
            busy = false
        }
    }

    /// The sentence is final, so a preview of it that is still under way must not appear any more.
    func finishSentence() {
        waiting = nil
        sentence += 1
    }
}

/// Reads stdin on its own thread, so audio is buffered here and the app never blocks on a full pipe.
func readAudio(into input: AsyncStream<AnalyzerInput>.Continuation, as format: AVAudioFormat) {
    let source = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true)!
    let converter = AVAudioConverter(from: source, to: format)!
    converter.primeMethod = .none

    Thread.detachNewThread {
        var pending = Data()
        // availableData returns as soon as anything arrives, and is empty only at EOF.
        while case let chunk = FileHandle.standardInput.availableData, !chunk.isEmpty {
            pending.append(chunk)
            // A read can end in the middle of a sample.
            let frames = pending.count / 2
            guard frames > 0 else { continue }
            let buffer = AVAudioPCMBuffer(pcmFormat: source, frameCapacity: AVAudioFrameCount(frames))!
            buffer.frameLength = buffer.frameCapacity
            pending.copyBytes(to: UnsafeMutableRawBufferPointer(start: buffer.int16ChannelData![0], count: frames * 2))
            pending = Data(pending.dropFirst(frames * 2))
            // A muted microphone delivers exact zeros, which the model transcribes as a word ("Evet").
            // Inaudible noise of one quantisation step makes it recognise silence.
            for i in 0..<frames where buffer.int16ChannelData![0][i] == 0 {
                buffer.int16ChannelData![0][i] = .random(in: -1...1)
            }

            let ratio = format.sampleRate / source.sampleRate
            let converted = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(Double(frames) * ratio) + 64)!
            var next: AVAudioPCMBuffer? = buffer
            converter.convert(to: converted, error: nil) { _, status in
                defer { next = nil }
                status.pointee = next == nil ? .noDataNow : .haveData
                return next
            }
            if converted.frameLength > 0 { input.yield(AnalyzerInput(buffer: converted)) }
        }
        input.finish()
    }
}

/// Adds English to the events of a recogniser.
struct Translator {
    private let session: TranslationSession
    private let preview: Preview

    /// Refused before any speech is captured, so nothing the user says is wasted.
    init(_ locale: Locale) async throws {
        switch await translationStatus(locale) {
        case .installed: break
        case .supported: throw EngineError("The \(locale.identifier) to English translation model is not downloaded yet.")
        default: throw EngineError("On-device translation from \(locale.identifier) to English is not supported.")
        }
        session = TranslationSession(installedSource: locale.language, target: english)
        let preview = Preview(TranslationSession(installedSource: locale.language, target: english))
        Task { await preview.warmUp() }
        self.preview = preview
    }

    func partial(_ text: String) async { await preview.update(text) }

    func final(_ text: String) async throws -> String {
        await preview.finishSentence()
        return try await session.translate(text).targetText
    }
}

func emitPartial(_ text: String, _ translator: Translator?) async {
    emit(["type": "partial", "text": text])
    await translator?.partial(text)
}

/// A failed translation must not cost the user the words; it is returned to be reported at the end instead.
func emitFinal(_ text: String, _ translator: Translator?) async -> Error? {
    var event = ["type": "final", "text": text]
    var failure: Error?
    if let translator {
        do { event["translation"] = try await translator.final(text) } catch { failure = error }
    }
    emit(event)
    return failure
}

func finish(_ translationError: Error?) throws {
    if let translationError { throw EngineError("Translation failed: \(translationError.localizedDescription)") }
    emit(["type": "done"])
}

/// Translates what another engine recognised.
func translate(_ locale: Locale) async throws {
    let translator = try await Translator(locale)
    var translationError: Error?
    for try await line in FileHandle.standardInput.bytes.lines {
        guard let event = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] else { continue }
        let text = event["text"] as? String ?? ""
        switch event["type"] as? String {
        case "partial": await emitPartial(text, translator)
        case "final": translationError = await emitFinal(text, translator) ?? translationError
        case "done": return try finish(translationError)
        default: emit(event)
        }
    }
}

func stream(_ locale: Locale, translate: Bool, phrases: [String]) async throws {
    let transcriber = try await Transcriber(locale)
    guard await transcriber.isInstalled else {
        throw EngineError("The speech model for \(locale.identifier) is not downloaded yet.")
    }
    let translator = translate ? try await Translator(locale) : nil
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber.module]) else {
        throw EngineError("No compatible audio format for \(locale.identifier).")
    }

    let (audio, input) = AsyncStream.makeStream(of: AnalyzerInput.self)
    readAudio(into: input, as: format)

    let analyzer = SpeechAnalyzer(modules: [transcriber.module])
    let context = AnalysisContext()
    context.contextualStrings[.general] = phrases
    try await analyzer.setContext(context)
    try await analyzer.prepareToAnalyze(in: format)
    emit(["type": "ready"])

    let analysis = Task {
        _ = try await analyzer.analyzeSequence(audio)
        try await analyzer.finalizeAndFinishThroughEndOfInput()
    }

    var translationError: Error?
    try await transcriber.forEachResult { text, isFinal in
        if isFinal {
            translationError = await emitFinal(text, translator) ?? translationError
        } else {
            await emitPartial(text, translator)
        }
    }
    try await analysis.value
    try finish(translationError)
}

// Quit when the app goes away, even if it was launched with SIGPIPE ignored.
signal(SIGPIPE, SIG_DFL)

let arguments = CommandLine.arguments
do {
    guard let flag = arguments.firstIndex(of: "--locale"), flag + 1 < arguments.count else {
        throw EngineError("Usage: voice-engine status|install|install-translation|stream|translate --locale <id> [--translate] [--phrases <text>]")
    }
    let locale = Locale(identifier: arguments[flag + 1])
    switch arguments[1] {
    case "status": await status(locale)
    case "install": try await install(locale)
    case "install-translation": installTranslation(locale)
    case "translate": try await translate(locale)
    case "stream":
        let phrases = arguments.firstIndex(of: "--phrases").flatMap { $0 + 1 < arguments.count ? arguments[$0 + 1] : nil }
        try await stream(
            locale, translate: arguments.contains("--translate"),
            phrases: phrases?.split(separator: "\n").map(String.init) ?? [])
    default: throw EngineError("Unknown command \(arguments[1]).")
    }
} catch {
    emit(["type": "error", "message": error.localizedDescription])
    exit(1)
}
