import { dt } from "./constants"
import { Rnl } from "./rational"
import { parse } from "./parser"
import { format } from "./format"
import { formatDate, plainDate, isoDateString } from "./date"
import { addTextEscapes, clone } from "./utils"
import { Matrix, isMatrix, isVector } from "./matrix"
import { DataFrame } from "./dataframe"
import { LabeledMatrix } from "./labeledMatrix"
import { Tuple } from "./tuple"
import { Cpx } from "./complex"
import { draw } from "./draw"

// A result has been sent here from evaluate.js or updateCalculations.js.
// Format the result for display.

const numMisMatchError = _ => {
  const str = "Error. Mismatch in number of multiple assignment."
  return [`\\textcolor{firebrick}{\\text{${str}}}`, str]
}
const percentRegEx = / *\\⦂/
const times100 = n => Rnl.multiply(n, Rnl.fromNumber(100))
const testRegEx = /^@{1,2}test /
const compRegEx = /\u00a0([⩵≠><>≤≥∋∈∉∌⊂⊃⊄⊅]|==|in|!in|!=|=>|<=)$/
const negatedComp = {
  "⩵": ["≠", "≠"],
  "==": ["≠", "≠"],
  "≠": ["==", "=="],
  ">": ["\\ngtr ", "!>"],
  "<": ["\\nless ", "!<"],
  "≤": ["\\nleq ", "!≤"],
  "≥": ["\\ngeq ", "!≥"],
  "∋": ["∌", "∌"],
  "∈": ["∉", "∉"],
  "⊂": ["⊄", "⊄"],
  "⊃": ["⊅", "⊅"],
  "∉": ["∈", "∈"],
  "∌": ["∋", "∋"],
  "⊄": ["⊂", "⊂"],
  "⊅": ["⊃", "⊃"],
  "in": ["∉", "∉"],
  "!in": ["in", "in"],
  "!=": ["==", "=="],
  "=>": ["\\ngeq ", "!≥"],
  "<=": ["\\ngeq ", "!≥"]
}

export const formatResult = (stmt, result, formatSpec, formats, assert, isUnitAware) => {
  if (!result) { return stmt }
  const decimalFormat = formats.decimalFormat

  if (result.dtype === dt.DRAWING) {
    stmt.resultdisplay = result.value
    draw.fitToContent(stmt.resultdisplay)
    delete stmt.resultdisplay.temp
    return stmt
  }

  const isPercent = (stmt.unit && stmt.unit.name && stmt.unit.name === "\\⦂")

  const numNames = !stmt.name
    ? 0
    : !Array.isArray(stmt.name)
    ? 1
    : stmt.name.length

  if (stmt.resulttemplate.indexOf("?") > -1 ||
      stmt.resulttemplate.indexOf("!") > -1 ||
      stmt.resulttemplate.indexOf("@") > -1 ||
      stmt.resulttemplate.indexOf("%") > -1) {
    stmt.value = result.value
    /* eslint-disable no-useless-assignment */
    let resultDisplay = ""
    let altResultDisplay = ""   // plain text, for screen display
    // A valid Hurmet literal, written into a saved Markdown file.
    // Defaults to altResultDisplay.
    let mdResultDisplay
    if (stmt.resulttemplate.indexOf("!") > -1) {
      // Suppress display of the result
      resultDisplay = ""
      altResultDisplay = ""
      /* eslint-enable no-useless-assignment */
      return stmt

    } else if (result.dtype & dt.BOOLEAN && testRegEx.test(stmt.entry) &&
      compRegEx.test(stmt.rpn)) {
      if (testValue(result) === true) {
        resultDisplay = parse(stmt.entry.replace(testRegEx, "")) +
          ",\\text{ ok }✓"
        altResultDisplay = stmt.entry.replace(testRegEx, "") + ", ok ✓"
      } else {
        const op = compRegEx.exec(stmt.rpn)[0].slice(1)
        const negOp = negatedComp[op]
        if (assert) {
          const assertStr = assert.value.replace(/\.$/, "")
          const addendum = stmt.entry.replace(testRegEx, "").replace(op, negOp[0])
          resultDisplay = "\\colorbox{Salmon}{" + assertStr + ", but $" +
              parse(addendum) + "$}"
          altResultDisplay = assertStr + ", but " +
              stmt.entry.replace(testRegEx, "").replace(op, negOp[1])
        } else {
          resultDisplay = parse(stmt.entry.replace(testRegEx, "").replace(op, negOp[0])) +
              ",\\colorbox{Salmon}{ n.g.}"
          altResultDisplay = stmt.entry.replace(testRegEx, "").replace(op, negOp[1]) +
              ", n.g."
        }
        // eslint-disable-next-line no-console
        console.log(altResultDisplay)
      }

    } else if (result.dtype === dt.LABELEDMATRIX && (result.value.dtype & dt.BOOLEAN) &&
      testRegEx.test(stmt.entry) && compRegEx.test(stmt.rpn)) {
      // A test of a labeled matrix, as in @test 𝐏_u ≤ ϕ𝐑_n.
      const expression = stmt.entry.replace(testRegEx, "")
      const [matrixTex, matrixAlt, failures] = LabeledMatrix.testDisplay(result.value)
      if (failures.length === 0) {
        // One line for the whole matrix.
        resultDisplay = parse(expression) + ",\\text{ ok }✓"
        altResultDisplay = expression + ", ok ✓"
      } else {
        // Show which elements failed, with one short word in each cell.
        const lead = assert ? assert.value.replace(/\.$/, "") + ", but " : ""
        resultDisplay = (assert ? "\\text{" + addTextEscapes(lead) + "}" : "") +
          parse(expression) + ",\\;" + matrixTex
        altResultDisplay = lead + expression + ", " + matrixAlt
        // eslint-disable-next-line no-console
        console.log(lead + expression + ", ng at " + failures.join("; "))
      }

    } else if (isMatrix(result)) {
      // A unit-aware numeric result has a plain value, converted to the display unit.
      // A boolean result, e.g. from a comparison, has none.
      const matrix = result.value.plain
        ? { value: result.value.plain, dtype: result.dtype }
        : isPercent && isVector(result)
        ? { value: result.value.map(e => times100(e)), dtype: result.dtype }
        : isPercent
        ? { value: result.value.map(row => row.map(e => times100(e))), dtype: result.dtype }
        : result
      resultDisplay = Matrix.display(matrix, formatSpec, decimalFormat)
      altResultDisplay = Matrix.displayAlt(matrix, formatSpec, decimalFormat)
      mdResultDisplay = Matrix.displayAlt(matrix, formatSpec, decimalFormat, "literal")
      if (isPercent) {
        resultDisplay += "\\%"
        altResultDisplay += "%"
      }

    } else if (result.dtype === dt.LABELEDMATRIX) {
      let value = result.value
      if (value.data && value.data.plain) {
        // A numeric result, converted to the display unit. (A boolean result has no plain.)
        value = LabeledMatrix.withData(value, value.data.plain)
      }
      const showPercent = isPercent && LabeledMatrix.isNumeric(result)
      if (showPercent) {
        value = LabeledMatrix.withData(value, (value.dtype & dt.MATRIX)
          ? value.data.map(row => row.map(e => times100(e)))
          : value.data.map(e => times100(e)))
      }
      resultDisplay = LabeledMatrix.display(value, formatSpec, decimalFormat,
        showPercent ? "\\%" : "")
      altResultDisplay = LabeledMatrix.displayAlt(value, formatSpec, decimalFormat,
        showPercent ? "%" : "")
      if (showPercent) {
        mdResultDisplay = LabeledMatrix.displayAlt(value, formatSpec, decimalFormat)
      }

    } else if (result.dtype === dt.DATAFRAME) {
      if (numNames > 1 && numNames !== result.value.data.length) {
        [resultDisplay, altResultDisplay] = numMisMatchError()
      } else {
        const omitHeading = stmt.name && Array.isArray(stmt.name) && stmt.name.length > 1
        resultDisplay = DataFrame.display(result.value, formatSpec,
                                          decimalFormat, omitHeading)
        altResultDisplay = DataFrame.displayAlt(result.value, formatSpec, omitHeading)
      }

    } else if (result.dtype & dt.MAP) {
      let localValue
      if (isUnitAware || result.value.data.plain) {
        localValue = clone(result.value)
        localValue.data = result.value.data.plain
      } else {
        localValue = result.value
      }
      const omitHeading = stmt.name && Array.isArray(stmt.name) && stmt.name.length > 1
      resultDisplay = DataFrame.display(localValue, formatSpec, decimalFormat, omitHeading)
      altResultDisplay = DataFrame.displayAlt(localValue, formatSpec,
                                              decimalFormat, omitHeading)

    } else if (result.dtype === dt.TUPLE) {
      if (numNames > 1 && numNames !== result.value.size) {
        [resultDisplay, altResultDisplay] = numMisMatchError()
      } else {
        resultDisplay = Tuple.display(result.value, formatSpec, decimalFormat)
        altResultDisplay = Tuple.displayAlt(result.value, formatSpec)
      }

    } else if (result.dtype & dt.STRING) {
      resultDisplay = "\\text{" + addTextEscapes(result.value) + "}"
      if (result.unit) {
        // This is a hack to return a color
        resultDisplay = `\\textcolor{${result.unit}}{${resultDisplay}}`
      }
      altResultDisplay = result.value
      // Write a string literal. A doubled quotation mark, "", escapes a quotation mark.
      mdResultDisplay = '"' + String(result.value).replace(/"/g, '""') + '"'

    } else if (result.dtype & dt.RICHTEXT) {
      resultDisplay = parse(result.value, formats, false)
      altResultDisplay = result.value

    } else if (result.dtype & dt.BOOLEAN) {
      resultDisplay = "\\text{" + result.value + "}"
      altResultDisplay = String(result.value)

    } else if (result.dtype === dt.COMPLEX) {
      const z = result.value;
      [resultDisplay, altResultDisplay] = Cpx.display(z, formatSpec, decimalFormat)

    } else if (result.dtype === dt.DATE) {
      resultDisplay = formatDate(result.value, formats.dateFormat)
      altResultDisplay = plainDate(result.value, formats.dateFormat)
      mdResultDisplay = "'" + isoDateString(result.value) + "'"  // a date literal

    } else if (result.value.plain) {
      resultDisplay = format(result.value.plain, formatSpec, decimalFormat)
      if (resultDisplay.dtype && resultDisplay.dtype === dt.ERROR) {
        resultDisplay = "\\textcolor{firebrick}{\\text{" + resultDisplay.value + "}}"
        altResultDisplay = resultDisplay.value
      } else {
        altResultDisplay = format(result.value.plain, formatSpec, decimalFormat, "plain")
        mdResultDisplay = format(result.value.plain, formatSpec, decimalFormat, "literal")
      }

    } else if (Rnl.isRational(result.value)) {
      resultDisplay = isPercent
        ? format(times100(result.value), formatSpec, decimalFormat) + "\\%"
        : format(result.value, formatSpec, decimalFormat)
      if (resultDisplay.dtype && resultDisplay.dtype === dt.ERROR) {
        resultDisplay = "\\textcolor{firebrick}{\\text{" + resultDisplay.value + "}}"
        altResultDisplay = resultDisplay.value
      } else {
        const value = isPercent ? times100(result.value) : result.value
        const pct = isPercent ? "%" : ""
        altResultDisplay = format(value, formatSpec, decimalFormat, "plain") + pct
        mdResultDisplay = format(value, formatSpec, decimalFormat, "literal")
      }

    } else if (result.dtype === dt.IMAGE) {
      return stmt

    } else {
      resultDisplay = result.value
      altResultDisplay = resultDisplay

    }

    if (mdResultDisplay === undefined) { mdResultDisplay = altResultDisplay }

    // Write the string to be plugged into echos of dependent nodes
    const resultCapture = /(\? *\??|@ *@?|%%?)/.exec(stmt.resulttemplate)
    stmt.resultdisplay = stmt.resulttemplate.slice(0, resultCapture.index) + resultDisplay +
      stmt.resulttemplate.slice(resultCapture.index + resultCapture[0].length)

    // Write the Markdown for a saved document. Do this before stmt.alt is changed.
    writeSavedResult(stmt, mdResultDisplay)

    // Write the TeX for this node
    if (stmt.resulttemplate.indexOf("@") > -1) {
      stmt.tex = stmt.resultdisplay
      stmt.alt = stmt.altresulttemplate.replace(/@@?/, altResultDisplay)
    } else if (stmt.resulttemplate.indexOf("?") > -1) {
      let pos = stmt.tex.lastIndexOf("?")
      stmt.tex = stmt.tex.slice(0, pos).replace(/\? *$/, "") + resultDisplay + stmt.tex.slice(pos + 1)
      pos = stmt.alt.lastIndexOf(stmt.displaySelector)
      stmt.alt = stmt.alt.slice(0, pos) + altResultDisplay
          + stmt.alt.slice(pos + stmt.displaySelector.length)
    } else if (stmt.resulttemplate.indexOf("%") > -1) {
      let pos = stmt.tex.lastIndexOf("%")
      stmt.tex = stmt.tex.slice(0, pos).replace(/% *$/, "") + resultDisplay + stmt.tex.slice(pos + 1)
      pos = stmt.alt.lastIndexOf(stmt.displaySelector)
      stmt.alt = stmt.alt.slice(0, pos) + altResultDisplay
          + stmt.alt.slice(pos + stmt.displaySelector.length)
    }
  }
  stmt.tex = stmt.tex.replace(percentRegEx, "")
  stmt.alt = stmt.alt.replace(percentRegEx, "")
  return stmt
}

export const writeSavedResult = (stmt, savedResult) => {
  // Write stmt.md, the Markdown for a saved document, with the result between 〔…〕.
  // savedResult is a Hurmet literal, or an error message. Call this function before
  // the display selector in stmt.alt is replaced by a result.
  const template = stmt.resulttemplate
  if (template.indexOf("@") > -1) {
    stmt.displaySelector = stmt.altresulttemplate.indexOf("@@") > -1 ? "@@" : "@"
    if (testRegEx.test(stmt.entry)) {
      stmt.md = stmt.entry + ` 〔${savedResult}〕`
    } else {
      // The entry may contain a local rounding spec. It is saved in the prefix, not here.
      const selector = stmt.displaySelector + (stmt.formatSpec || "")
      const pos = stmt.entry.lastIndexOf(selector)
      stmt.md = stmt.entry.slice(0, pos) + `〔${savedResult}〕`
          + stmt.entry.slice(pos + selector.length)
    }
  } else if (template.indexOf("?") > -1 || template.indexOf("%") > -1) {
    const ch = template.indexOf("?") > -1 ? "?" : "%"
    stmt.displaySelector = stmt.altresulttemplate.indexOf(ch + ch) > -1 ? ch + ch : ch
    const pos = stmt.alt.lastIndexOf(stmt.displaySelector)
    stmt.md = stmt.alt.slice(0, pos) + `〔${savedResult}〕`
        + stmt.alt.slice(pos + stmt.displaySelector.length)
  }
  // A % written by the author is saved after the result, as any other unit would be.
  if (stmt.md) { stmt.md = stmt.md.replace("\\⦂", "%") }
}

const testValue = oprnd => {
  if (isVector(oprnd)) {
    for (let i = 0; i < oprnd.value.length; i++) {
      if (!oprnd.value[i]) { return false }
    }
  } else if (isMatrix(oprnd)) {
    for (let i = 0; i < oprnd.value.length; i++) {
      for (let j = 0; j < oprnd.value[0].length; j++) {
        if (!oprnd.value[i][j]) { return false }
      }
    }
  } else if (oprnd.dtype & dt.MAP) {
    for (let j = 0; j < oprnd.value.data.length; j++) {
      for (let i = 0; i < oprnd.value.data[0].length; i++) {
        if (!oprnd.value.data[j][i]) { return false }
      }
    }
  } else {
    return oprnd.value
  }
  return true
}
