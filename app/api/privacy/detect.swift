import Foundation
import Vision

let data = FileHandle.standardInput.readDataToEndOfFile()
let faces = VNDetectFaceRectanglesRequest()
let text = VNDetectTextRectanglesRequest()
let codes = VNDetectBarcodesRequest()
let handler = VNImageRequestHandler(data: data, options: [:])
do { try handler.perform([faces, text, codes]) } catch { exit(1) }
var boxes: [[Double]] = []
for request: VNRequest in [faces, text, codes] {
    for case let region as VNDetectedObjectObservation in request.results ?? [] {
        let b = region.boundingBox
        let padding = region is VNFaceObservation ? 0.18 : 0.05
        boxes.append([b.minX-b.width*padding, 1-b.maxY-b.height*padding,
                      b.width*(1+2*padding), b.height*(1+2*padding)])
    }
}
FileHandle.standardOutput.write(try JSONEncoder().encode(boxes))
