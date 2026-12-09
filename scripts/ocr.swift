// 本地 OCR：用 macOS 自带的 Vision 文字识别读一张图，输出 JSON（坐标为 0–1，原点在左上）。
// 图片不离开本机。编译：swiftc -O scripts/ocr.swift -o data/bin/gc-ocr
import AppKit
import Foundation
import Vision

guard CommandLine.arguments.count > 1,
      let image = NSImage(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])),
      let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    FileHandle.standardError.write("cannot read image\n".data(using: .utf8)!)
    exit(2)
}
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]
request.usesLanguageCorrection = false
do {
    try VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
} catch {
    FileHandle.standardError.write("recognize failed\n".data(using: .utf8)!)
    exit(3)
}
var lines: [[String: Any]] = []
for observation in request.results ?? [] {
    guard let best = observation.topCandidates(1).first else { continue }
    let b = observation.boundingBox
    lines.append(["text": best.string, "conf": best.confidence,
                  "x": b.minX, "y": 1 - b.maxY, "w": b.width, "h": b.height])
}
let out: [String: Any] = ["width": cg.width, "height": cg.height, "lines": lines]
let data = try JSONSerialization.data(withJSONObject: out)
FileHandle.standardOutput.write(data)
