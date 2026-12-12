// Cuts an Android widget's picker preview out of an emulator screenshot: the widget's bounds,
// with its rounded corners made transparent so no wallpaper shows in the picker.
//
//   adb exec-out screencap -p > home.png
//   adb shell uiautomator dump   # LauncherAppWidgetHostView bounds, in pixels
//   swift scripts/widget-preview.swift home.png <left> <top> <right> <bottom> <radius px> out.png
//
// The radius is the widget's corner (RADIUS in src/widgets/android/parts.tsx, 24 dp) in pixels at
// the emulator's density. Previews go in assets/widgets/ (app.json › previewImage).
import AppKit

let a = CommandLine.arguments
guard a.count == 8, let l = Double(a[2]), let t = Double(a[3]), let r = Double(a[4]), let b = Double(a[5]), let radius = Double(a[6]) else {
    FileHandle.standardError.write("usage: widget-preview.swift in.png left top right bottom radius out.png\n".data(using: .utf8)!)
    exit(1)
}
guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(src, 0, nil),
      let crop = image.cropping(to: CGRect(x: l, y: t, width: r - l, height: b - t)) else { exit(1) }
let w = crop.width, h = crop.height
let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
// Inset a pixel so the antialiased edge, which carries a little wallpaper, falls outside.
let rect = CGRect(x: 0, y: 0, width: w, height: h).insetBy(dx: 1, dy: 1)
ctx.addPath(CGPath(roundedRect: rect, cornerWidth: radius - 1, cornerHeight: radius - 1, transform: nil))
ctx.clip()
ctx.draw(crop, in: CGRect(x: 0, y: 0, width: w, height: h))
let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[7]) as CFURL, "public.png" as CFString, 1, nil)!
CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
exit(CGImageDestinationFinalize(dest) ? 0 : 1)
