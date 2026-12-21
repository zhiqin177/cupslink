// Test only. Render fictional Mandarin speech to a pipe, never to speakers,
// a microphone, or an audio file. Tingting is a locally installed macOS voice.
import AVFoundation
import Foundation
guard CommandLine.arguments.count == 2,
      let voice = AVSpeechSynthesisVoice.speechVoices().first(where: {
        $0.language == "zh-CN" && $0.name == "Tingting"
      }) else { exit(2) }
let utterance = AVSpeechUtterance(string: CommandLine.arguments[1])
utterance.voice = voice
let synth = AVSpeechSynthesizer()
var wroteHeader = false
synth.write(utterance) { buffer in
    guard let audio = buffer as? AVAudioPCMBuffer else { exit(3) }
    let count = Int(audio.frameLength)
    if count == 0 { exit(wroteHeader ? 0 : 4) }
    guard let samples = audio.floatChannelData?[0] else { exit(5) }
    if !wroteHeader {
        var rate = UInt32(audio.format.sampleRate)
        FileHandle.standardOutput.write(Data(bytes: &rate, count: 4))
        wroteHeader = true
    }
    FileHandle.standardOutput.write(Data(bytes: samples, count: count * 4))
}
RunLoop.main.run()
