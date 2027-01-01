import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
for size in [16, 32, 128, 256, 512] {
    for scale in 1...2 {
        let pixels = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
            bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        let context = NSGraphicsContext.current!.cgContext
        let factor = CGFloat(pixels) / 1024
        context.scaleBy(x: factor, y: factor)
        let tile = NSBezierPath(roundedRect: NSRect(x: 55, y: 55, width: 914, height: 914), xRadius: 218, yRadius: 218)
        let colors = [
            NSColor(srgbRed: 1, green: 0.9, blue: 0.6, alpha: 1),
            NSColor(srgbRed: 1, green: 0.73, blue: 0.79, alpha: 1),
            NSColor(srgbRed: 0.8, green: 0.71, blue: 1, alpha: 1),
            NSColor(srgbRed: 0.63, green: 0.93, blue: 1, alpha: 1)
        ]
        NSGradient(colors: colors)!.draw(in: tile, angle: -60)
        context.translateBy(x: 512, y: 512)
        context.rotate(by: -0.17)
        NSColor(srgbRed: 0.11, green: 0.1, blue: 0.15, alpha: 1).setStroke()
        for _ in 0..<4 {
            let stroke = NSBezierPath()
            stroke.lineWidth = 105
            stroke.lineCapStyle = .round
            stroke.move(to: NSPoint(x: -258, y: 0))
            stroke.line(to: NSPoint(x: 258, y: 0))
            stroke.stroke()
            context.rotate(by: .pi / 4)
        }
        NSGraphicsContext.restoreGraphicsState()
        let file = "icon_\(size)x\(size)" + (scale == 2 ? "@2x.png" : ".png")
        try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(file))
    }
}
