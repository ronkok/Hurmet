import { adjustForSnapAndLock } from './snap.js'
import { dwgMgr } from './dwg.js'
import { utils } from './utils.js'
import { formatFloat } from '../format.js'

// The Measure Area tool. Multi-click the corners of a polygon. The rubber band
// always runs back to the first point. Click the first point again, or
// double-click, to finish. The area is then written into the input box, e.g.
//   Area = 12.5 ft² = 1,800 inch²
// Nothing is added to the drawing or to the undo history.

// For each sketch unit: [factor, label] pairs. A factor converts an area in
// model units² (ft-in model units are inches) to the labeled unit.
const areaUnits = {
  px: [[1, "px²"]],
  pt: [[1, "pt²"]],
  in: [[1, "inch²"], [1 / 144, "ft²"]],
  ft: [[1, "ft²"], [144, "inch²"]],
  'ft-in': [[1 / 144, "ft²"], [1, "inch²"]],
  mile: [[1, "mile²"], [640, "acre"]],
  mm: [[1, "mm²"], [1e-6, "m²"]],
  cm: [[1, "cm²"], [1e-4, "m²"]],
  m: [[1, "m²"], [1e6, "mm²"]],
  km: [[1, "km²"], [100, "ha"]]
}

// format.js writes Hurmet's TeX, e.g. 1{,}500, so convert it to plain text,
// as dimensionLabel in elementObject.js does.
const formatNum = (num, appState) => formatFloat(num, appState.roundingSpec, appState.decimalFormat)
  .replace(/{,}/g, ",").replace(/\\/g, "")

export const areaText = (area, appState) => {
  const units = areaUnits[appState.unit] || [[1, appState.unit + "²"]]
  return "Area = " + units.map(([factor, label]) => {
    return `${formatNum(area * factor, appState)} ${label}`
  }).join(" = ")
}

// Shoelace formula.
export const polygonArea = points => {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const q = points[(i + 1) % points.length]
    sum += p.x * q.y - q.x * p.y
  }
  return Math.abs(sum) / 2
}

// The rubber band runs through the clicked points, then the cursor, then back
// to the first point.
const shapeD = (points, cursor) => {
  const pts = cursor ? [...points, cursor] : points
  return "M " + pts.map(p => `${p.x} ${p.y}`).join(" L ") + " Z"
}

const createElement = modelPoint => ({
  tag: 'path',
  attrs: {
    d: shapeD([modelPoint], null),
    fill: "#0074D9",
    'fill-opacity': 0.12,
    stroke: "#0074D9",
    'stroke-width': '1.5px',
    'stroke-dasharray': "4,2"
  },
  // points holds the clicked points. snap.js reads the last one as the
  // anchor for a lock and for the Local Δx, Δy readout.
  points: [{ x: modelPoint.x, y: modelPoint.y, r: 0 }],
  firstPoint: { x: modelPoint.x, y: modelPoint.y }
})

export const isAreaText = str => /^Area = /.test(str.trim())

export const measureAreaTool = {
  createTempElement(event, appState, domRefs, dwg) {
    const modelPoint = adjustForSnapAndLock(event, appState, dwg)
    if (isAreaText(domRefs.inputBox.textContent)) { domRefs.inputBox.textContent = "" }
    dwgMgr.pushTemp(dwg, createElement(modelPoint))
  },
  update(event, appState, domRefs, dwg) {
    const modelPoint = adjustForSnapAndLock(event, appState, dwg)
    const element = dwgMgr.popRubberBand(dwg, appState)
    element.attrs.d = shapeD(element.points, modelPoint)
    dwgMgr.pushTemp(dwg, element)
    utils.updateLocalCoords(domRefs, element.points.at(-1), modelPoint, appState)
  },
  // Add a clicked point. Return true if the click closed the polygon.
  addPoint(event, appState, domRefs, dwg) {
    const modelPoint = adjustForSnapAndLock(event, appState, dwg)
    const element = dwgMgr.popRubberBand(dwg, appState)
    const first = element.points[0]
    // The temporary shape offers no snap points, so accept a click within
    // the snap distance (10 screen pixels) of the first point.
    const closeDistance = 10 / (appState.scaleFactor * appState.zoom)
    if (element.points.length > 2 &&
        Math.hypot(modelPoint.x - first.x, modelPoint.y - first.y) <= closeDistance) {
      this.writeArea(element.points, appState, domRefs)
      return true
    }
    const last = element.points.at(-1)
    if (modelPoint.x !== last.x || modelPoint.y !== last.y) {
      element.points.push({ x: modelPoint.x, y: modelPoint.y, r: 0 })
    }
    element.attrs.d = shapeD(element.points, null)
    dwgMgr.pushTemp(dwg, element)
    return false
  },
  finalize(appState, dwg, domRefs) {
    // A double-click. Its two clicks have already added the final point.
    const element = dwgMgr.popRubberBand(dwg, appState)
    if (element) { this.writeArea(element.points, appState, domRefs) }
  },
  writeArea(points, appState, domRefs) {
    utils.clearLocalCoords(domRefs)
    if (points.length < 3) { return }
    domRefs.inputBox.textContent = areaText(polygonArea(points), appState)
  },
  cancel(domRefs, dwg, appState) {
    utils.clearLocalCoords(domRefs)
    dwgMgr.popRubberBand(dwg, appState)
  }
}
