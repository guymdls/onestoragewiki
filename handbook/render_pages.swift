import Foundation
import PDFKit
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count >= 3 else {
    fputs("Usage: swift handbook/render_pages.swift <pdfPath> <outDir> [scale]\n", stderr)
    exit(2)
}

let pdfPath = args[1]
let outDir = args[2]
let scale: CGFloat = args.count >= 4 ? CGFloat(Double(args[3]) ?? 2.0) : 2.0

let pdfURL = URL(fileURLWithPath: pdfPath)
guard let doc = PDFDocument(url: pdfURL) else {
    fputs("Error: failed to open PDF at \(pdfPath)\n", stderr)
    exit(1)
}

let fileManager = FileManager.default
do {
    try fileManager.createDirectory(atPath: outDir, withIntermediateDirectories: true)
} catch {
    fputs("Error: failed to create output directory \(outDir): \(error)\n", stderr)
    exit(1)
}

let pageCount = doc.pageCount
let colorSpace = CGColorSpaceCreateDeviceRGB()
let bitmapInfo = CGImageAlphaInfo.premultipliedLast.rawValue

for i in 0..<pageCount {
    guard let page = doc.page(at: i) else {
        fputs("Error: failed to read page \(i + 1)\n", stderr)
        exit(1)
    }

    let bounds = page.bounds(for: .mediaBox)
    let width = max(1, Int((bounds.width * scale).rounded()))
    let height = max(1, Int((bounds.height * scale).rounded()))

    guard let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: bitmapInfo
    ) else {
        fputs("Error: failed to allocate CGContext for page \(i + 1)\n", stderr)
        exit(1)
    }

    ctx.setFillColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 1.0)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))

    ctx.saveGState()
    ctx.scaleBy(x: scale, y: scale)
    ctx.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
    ctx.interpolationQuality = .high
    page.draw(with: .mediaBox, to: ctx)
    ctx.restoreGState()

    guard let cgImage = ctx.makeImage() else {
        fputs("Error: failed to create image for page \(i + 1)\n", stderr)
        exit(1)
    }

    let filename = String(format: "page-%02d.png", i + 1)
    let outURL = URL(fileURLWithPath: outDir).appendingPathComponent(filename)
    guard let dest = CGImageDestinationCreateWithURL(
        outURL as CFURL,
        UTType.png.identifier as CFString,
        1,
        nil
    ) else {
        fputs("Error: failed to create PNG destination \(outURL.path)\n", stderr)
        exit(1)
    }
    CGImageDestinationAddImage(dest, cgImage, nil)
    if !CGImageDestinationFinalize(dest) {
        fputs("Error: failed to finalize PNG \(outURL.path)\n", stderr)
        exit(1)
    }
}

print("PAGE_COUNT=\(pageCount)")
