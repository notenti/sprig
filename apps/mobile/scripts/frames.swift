// Cuts a screen recording into a contact sheet: one frame every `step` ms, side by side, so motion can be looked at
// (and kept as proof) a frame at a time. `npm run verify -- record start|stop` records the Simulator and calls this.
//
//   swift apps/mobile/scripts/frames.swift <video.mp4> <sheet.png> [step ms = 33] [from s = 0] [to s = end] [width = 240] [crop top 0..1 = 0] [crop bottom 0..1 = 1]
//
// No ffmpeg needed: AVFoundation reads the video and Core Graphics draws the sheet. Each frame is labelled with its
// time from `from`, so overshoot and settling can be read straight off it.
import AVFoundation
import AppKit
import CoreGraphics

let a = CommandLine.arguments
guard a.count >= 3 else {
  FileHandle.standardError.write("usage: frames.swift <video> <sheet.png> [stepMs] [from] [to] [width] [cropTop] [cropBottom]\n".data(using: .utf8)!)
  exit(2)
}
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let step = a.count > 3 ? Double(a[3])! / 1000 : 0.033
let from = a.count > 4 ? Double(a[4])! : 0
let length = CMTimeGetSeconds(asset.duration)
let to = a.count > 5 ? min(Double(a[5])!, length) : length
let width = a.count > 6 ? CGFloat(Double(a[6])!) : 240
let cropTop = a.count > 7 ? CGFloat(Double(a[7])!) : 0
let cropBottom = a.count > 8 ? CGFloat(Double(a[8])!) : 1

let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero

var frames: [(Double, CGImage)] = []
var t = from
while t <= to + 1e-6 {
  if let img = try? gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil) {
    let h = CGFloat(img.height)
    let rect = CGRect(x: 0, y: h * cropTop, width: CGFloat(img.width), height: h * (cropBottom - cropTop))
    if let cut = img.cropping(to: rect) { frames.append((t - from, cut)) }
  }
  t += step
}
guard let first = frames.first?.1 else {
  FileHandle.standardError.write("no frames\n".data(using: .utf8)!)
  exit(1)
}
let cellW = width
let cellH = width * CGFloat(first.height) / CGFloat(first.width)
let label: CGFloat = 22
let cols = min(frames.count, max(1, Int(2400 / (cellW + 8))))
let rows = (frames.count + cols - 1) / cols
let W = CGFloat(cols) * (cellW + 8) + 8
let H = CGFloat(rows) * (cellH + label + 8) + 8
let ctx = CGContext(data: nil, width: Int(W), height: Int(H), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.setFillColor(CGColor(gray: 0.85, alpha: 1))
ctx.fill(CGRect(x: 0, y: 0, width: W, height: H))
let gc = NSGraphicsContext(cgContext: ctx, flipped: false)
NSGraphicsContext.current = gc
for (i, (time, img)) in frames.enumerated() {
  let c = i % cols
  let r = i / cols
  let x = 8 + CGFloat(c) * (cellW + 8)
  let yTop = H - 8 - CGFloat(r) * (cellH + label + 8)
  ctx.draw(img, in: CGRect(x: x, y: yTop - label - cellH, width: cellW, height: cellH))
  let s = String(format: "%.0f ms", time * 1000) as NSString
  s.draw(at: NSPoint(x: x + 2, y: yTop - label + 4), withAttributes: [.font: NSFont.monospacedDigitSystemFont(ofSize: 14, weight: .semibold), .foregroundColor: NSColor.black])
}
let out = ctx.makeImage()!
let rep = NSBitmapImageRep(cgImage: out)
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: a[2]))
print("\(frames.count) frames → \(a[2])")
