import { dt } from "./constants"
import { Rnl } from "./rational"
import { addTextEscapes } from "./utils"
import { errorOprnd } from "./error"
import { Matrix, isMatrix, isVector } from "./matrix"

/*
 * A labeled matrix is a matrix annotated with column names and, optionally, row names.
 * The labels are for legibility. Operations act on the data alone.
 *
 * Operand: { value: { corner, rowNames, columnNames, data, dtype }, unit,
 *            dtype: dt.LABELEDMATRIX }
 *   corner:      a string for the top left cell, e.g. "Location". "" if there is none.
 *                Only a labeled matrix with row names can have a corner.
 *   rowNames:    an array of strings, or null if there are no row names.
 *   columnNames: an array of strings, one per data column. No entry for the corner.
 *   data:        the numbers, stored in the shape that value.dtype implies:
 *                a 2D array for a MATRIX, a 1D array for a ROWVECTOR or COLUMNVECTOR.
 *   dtype:       the dtype that data would have as an ordinary Hurmet operand,
 *                e.g. dt.RATIONAL + dt.MATRIX.
 * In a stored cell, data may be { plain, inBaseUnits }, as in a map.
 *
 * Literal, also written as the saved result in a Markdown file. The labels go by position:
 * the first row holds the corner and the column names; each later row begins with its name.
 *   (: "Location", "DC", "LC", "SC"; "A1-0", 1.2, 3.3, 4.5; "A2-0", 2.1, 3.2, 3.3 :)
 * Without a corner or without row names, those names are "":
 *   (: "", "DC", "LC", "SC"; "", 1.2, 3.3, 4.5; "", 2.1, 3.2, 3.3 :)
 *
 * Labeled-matrix functions always return new value and data objects. They never
 * modify their inputs. Keep it that way. It would permit pass-by-reference later.
 */

const dimensions = (data, dtype) => {
  // Return [numRows, numCols]
  return (dtype & dt.MATRIX)
    ? [data.length, data.length === 0 ? 0 : data[0].length]
    : (dtype & dt.ROWVECTOR)
    ? [1, data.length]
    : [data.length, 1]
}

const rowsOf = (data, dtype) => {
  // Return the data as a 2D array, whatever its shape.
  return (dtype & dt.MATRIX)
    ? data
    : (dtype & dt.ROWVECTOR)
    ? [data]
    : data.map(e => [e])
}

const namesFrom = (oprnd, count, description) => {
  // Get an array of strings from a string, or from a vector of strings.
  if (oprnd.dtype === dt.STRING) {
    if (count !== 1) { return errorOprnd("LM_COUNT", description) }
    return [oprnd.value]
  }
  if (!(isVector(oprnd) && (oprnd.dtype & dt.STRING))) {
    return errorOprnd("LM_NAMES", description)
  }
  if (oprnd.value.length !== count) { return errorOprnd("LM_COUNT", description) }
  return oprnd.value.map(e => String(e))
}

const fromArgs = args => {
  // labeledMatrix(matrix, columnNames, optionalRowNames, optionalCorner)
  if (args.length < 2 || args.length > 4) { return errorOprnd("BAD_ARGS", "labeledMatrix") }
  const matrix = args[0]
  if (!isMatrix(matrix)) { return errorOprnd("LM_MATRIX") }
  const [numRows, numCols] = dimensions(matrix.value, matrix.dtype)
  if (numRows === 0 || numCols === 0) { return errorOprnd("LM_MATRIX") }
  const columnNames = namesFrom(args[1], numCols, "column names")
  if (columnNames.dtype === dt.ERROR) { return columnNames }
  let rowNames = null
  if (args.length >= 3) {
    rowNames = namesFrom(args[2], numRows, "row names")
    if (rowNames.dtype === dt.ERROR) { return rowNames }
  }
  let corner = ""
  if (args.length === 4) {
    if (args[3].dtype !== dt.STRING) { return errorOprnd("LM_CORNER") }
    corner = args[3].value
  }
  return Object.freeze({
    value: { corner, rowNames, columnNames, data: matrix.value, dtype: matrix.dtype },
    unit: matrix.unit,
    dtype: dt.LABELEDMATRIX
  })
}

const scalarTypes = dt.RATIONAL + dt.COMPLEX + dt.STRING + dt.BOOLEAN

const fromLiteral = (stack, numRows, numCols, flag) => {
  // A literal, (: "corner", "col1", "col2"; "row1", a, b; "row2", c, d :)
  // The parser has pushed numRows × numCols elements, row by row. The labels go by
  // position: the first row holds the corner and then the column names, and each later
  // row begins with its row name. If every row name is "", there are no row names.
  // The flag is "ok" or names a parse error.
  if (flag === "range") { return errorOprnd("RANGE_IN_MAT") }
  if (flag === "ragged") { return errorOprnd("MIS_ELNUM") }
  if (numRows < 2 || numCols < 2) { return errorOprnd("LM_DATA") }
  const elements = stack.splice(stack.length - numRows * numCols)
  const numDataCols = numCols - 1

  const isString = oprnd => oprnd.dtype === dt.STRING
  const header = elements.slice(0, numCols)
  if (!header.every(isString)) { return errorOprnd("LM_LIT_NAME") }
  const corner = header[0].value
  const columnNames = header.slice(1).map(e => e.value)
  let rowNames = []
  const data = []
  for (let i = 1; i < numRows; i++) {
    const row = elements.slice(i * numCols, (i + 1) * numCols)
    const name = row.shift()
    if (!isString(name)) { return errorOprnd("LM_LIT_NAME") }
    rowNames.push(name.value)
    data.push(...row)
  }
  if (rowNames.every(name => name === "")) { rowNames = null }

  // As in other matrices, the data elements must all be of one scalar type.
  // A comparison returns BOOLEANFROMCOMPARISON. As an element, it's a plain BOOLEAN.
  const typeOf = e => e.dtype === dt.BOOLEANFROMCOMPARISON ? dt.BOOLEAN : e.dtype
  const dtype = typeOf(data[0])
  if (!data.every(e => typeOf(e) === dtype) || (dtype & ~scalarTypes) !== 0) {
    return errorOprnd("LM_MIXED")
  }
  if (dtype === dt.BOOLEAN) {
    data.forEach((e, k) => { data[k] = { value: e.value, unit: e.unit, dtype } })
  }
  // A unit goes after the literal, as in (: … :) 'kips', and applies to all the data.
  const hasUnit = e => e.unit && Array.isArray(e.unit.expos) && e.unit.expos.some(x => x !== 0)
  if (data.some(hasUnit)) { return errorOprnd("UNIT_IN_MAT") }
  const numDataRows = numRows - 1
  const matrix = numDataRows === 1 && numDataCols === 1
    // One datum. Hold it as a column vector, since a labeled matrix needs a matrix.
    ? { value: [data[0].value], unit: data[0].unit, dtype: dtype + dt.COLUMNVECTOR }
    : Matrix.operandFromTokenStack(data, numDataRows, numDataCols)
  if (matrix.dtype === dt.ERROR) { return matrix }

  return Object.freeze({
    value: { corner, rowNames, columnNames, data: matrix.value, dtype: matrix.dtype },
    unit: matrix.unit,
    dtype: dt.LABELEDMATRIX
  })
}

const isNumeric = oprnd => {
  return oprnd.dtype === dt.LABELEDMATRIX && Boolean(oprnd.value.dtype & dt.RATIONAL)
}

const withData = (value, data, dtype = value.dtype) => {
  // Return a new value object with the same labels and new data.
  return {
    corner: value.corner || "",
    rowNames: value.rowNames,
    columnNames: value.columnNames,
    data,
    dtype
  }
}

const normalize = value => {
  const data = (value.dtype & dt.MATRIX)
    ? value.data.map(row => row.map(e => Rnl.normalize(e)))
    : value.data.map(e => Rnl.normalize(e))
  return withData(value, data)
}

/*
 * Operations on labeled matrices.
 * evaluate.js calls prepareOperands() before it runs an element-wise operator or function.
 * That unwraps each labeled operand into an ordinary vector or matrix operand, so the
 * existing matrix code does the work. Then evaluate.js calls rewrap() on the result.
 */

const shapeBits = dt.ROWVECTOR + dt.COLUMNVECTOR + dt.MATRIX

const sameShape = (data1, dtype1, data2, dtype2) => {
  if ((dtype1 & shapeBits) !== (dtype2 & shapeBits)) { return false }
  const [r1, c1] = dimensions(data1, dtype1)
  const [r2, c2] = dimensions(data2, dtype2)
  return r1 === r2 && c1 === c2
}

const sameNames = (a, b) => {
  if (a === null || b === null) { return a === b }
  return a.length === b.length && a.every((name, i) => name === b[i])
}

const sameLabels = (v1, v2) => {
  // The corner is a heading, not a label of data, so it need not match.
  return sameNames(v1.rowNames, v2.rowNames) && sameNames(v1.columnNames, v2.columnNames)
}

const unwrap = oprnd => {
  return Object.freeze({ value: oprnd.value.data, unit: oprnd.unit, dtype: oprnd.value.dtype })
}

const prepareOperands = (stack, numArgs, checkShape = true) => {
  // Check the top numArgs operands on the stack. If any is a labeled matrix, replace each
  // labeled matrix with its unwrapped data and return the labels (the value object of the
  // first labeled matrix). Return null if there is no labeled matrix, or an error operand.
  if (numArgs < 1 || stack.length < numArgs) { return null }
  const start = stack.length - numArgs
  let labels = null
  for (let k = start; k < stack.length; k++) {
    const oprnd = stack[k]
    if (oprnd && oprnd.dtype === dt.LABELEDMATRIX) {
      if (labels === null) {
        labels = oprnd.value
      } else if (!sameLabels(labels, oprnd.value)) {
        return errorOprnd("LM_LABELS")
      }
    }
  }
  if (labels === null) { return null }
  for (let k = start; k < stack.length; k++) {
    const oprnd = stack[k]
    if (oprnd.dtype === dt.LABELEDMATRIX) {
      stack[k] = unwrap(oprnd)
    } else if (checkShape && (isMatrix(oprnd) || (oprnd.dtype & dt.MAP) ||
                oprnd.dtype === dt.DATAFRAME)) {
      const fits = isMatrix(oprnd) &&
        sameShape(oprnd.value, oprnd.dtype, labels.data, labels.dtype)
      if (!fits) { return errorOprnd("LM_SHAPE") }
    }
  }
  return labels
}

const rewrap = (oprnd, labels) => {
  // If oprnd is a vector or matrix the same shape as the labeled data, return it labeled.
  // Otherwise, e.g. a scalar from max(), return it unchanged.
  if (!isMatrix(oprnd) || !sameShape(oprnd.value, oprnd.dtype, labels.data, labels.dtype)) {
    return oprnd
  }
  return Object.freeze({
    value: withData(labels, oprnd.value, oprnd.dtype),
    unit: oprnd.unit,
    dtype: dt.LABELEDMATRIX
  })
}

const transpose = oprnd => {
  // Swap the row names and column names. Keep the corner. A matrix without row names
  // can't be transposed, because the result would have no column names.
  const value = oprnd.value
  if (value.rowNames === null) { return errorOprnd("LM_TRANSPOSE") }
  const result = Matrix.transpose(unwrap(oprnd))
  if (result.dtype === dt.ERROR) { return result }
  return Object.freeze({
    value: {
      corner: value.corner || "",
      rowNames: value.columnNames,
      columnNames: value.rowNames,
      data: result.value,
      dtype: result.dtype
    },
    unit: oprnd.unit,
    dtype: dt.LABELEDMATRIX
  })
}

const convertFromBaseUnits = (value, gauge, factor) => {
  return Matrix.convertFromBaseUnits({ value: value.data, dtype: value.dtype }, gauge, factor)
}

const convertToBaseUnits = (value, gauge, factor) => {
  return Matrix.convertToBaseUnits({ value: value.data, dtype: value.dtype }, gauge, factor)
}

const quote = str => '"' + String(str).replace(/"/g, '""') + '"'

const display = (value, formatSpec, decimalFormat, suffix = "") => {
  // TeX, rendered by Temml as a \bordermatrix.
  const rows = rowsOf(value.data, value.dtype)
  const label = str => "\\text{" + addTextEscapes(String(str)) + "}"
  const corner = value.corner ? label(value.corner) + " " : ""
  let str = "\\bordermatrix{ " + corner + "& " + value.columnNames.map(label).join(" & ") +
    " \\cr "
  for (let i = 0; i < rows.length; i++) {
    str += (value.rowNames ? label(value.rowNames[i]) : "") + " & "
    str += rows[i].map(e => Matrix.elementDisplay(e, value.dtype, formatSpec,
      decimalFormat) + suffix).join(" & ")
    str += " \\cr "
  }
  return str + "}"
}

const displayAlt = (value, formatSpec, decimalFormat, suffix = "") => {
  // A Hurmet literal, used both for screen-reader text and for the saved Markdown file.
  const rows = rowsOf(value.data, value.dtype)
  // Every row begins with its name. Without row names, each name is "".
  let str = "(: " + quote(value.corner || "") + ", " + value.columnNames.map(quote).join(", ")
  for (let i = 0; i < rows.length; i++) {
    str += "; " + quote(value.rowNames ? value.rowNames[i] : "") + ", "
    str += rows[i].map(e => Matrix.elementDisplay(e, value.dtype, formatSpec,
      decimalFormat, "literal") + suffix).join(", ")
  }
  return str + " :)"
}

const access = (oprnd, args) => {
  // Key access, as in 𝐏.DC, 𝐏["A1-0"], 𝐏["A1-0", "DC"], or 𝐏[2, 1].
  // Names become numeric indices. The plain data then goes to Matrix.submatrix, so the
  // result is a plain matrix, vector, or scalar, with the unit of the labeled matrix.
  const value = oprnd.value
  const data = unwrap(oprnd)
  const all = { value: Rnl.zero, unit: null, dtype: dt.RATIONAL }
  const indexOf = n => ({ value: Rnl.fromNumber(n + 1), unit: null, dtype: dt.RATIONAL })
  const isName = arg => arg.dtype === dt.STRING
  if (!args.some(isName)) {
    // Numeric indices work as they do on the plain matrix.
    const colIndex = args.length === 2 ? args[1] : isVector(data) ? null : all
    return Matrix.submatrix(data, args[0], colIndex)
  }
  // Treat the data as two-dimensional, so that a named row or column of a single-row or
  // single-column labeled matrix gets the right shape.
  const grid = {
    value: rowsOf(value.data, value.dtype),
    unit: data.unit,
    dtype: value.dtype - (value.dtype & (dt.ROWVECTOR + dt.COLUMNVECTOR + dt.MATRIX)) +
      dt.MATRIX
  }
  if (args.length === 1) {
    // One name. A column wins over a row, and a row wins over the corner.
    const name = args[0].value
    const j = value.columnNames.indexOf(name)
    if (j > -1) { return Matrix.submatrix(grid, all, indexOf(j)) }
    const i = value.rowNames ? value.rowNames.indexOf(name) : -1
    if (i > -1) { return Matrix.submatrix(grid, indexOf(i), all) }
    if (value.rowNames && value.corner && name === value.corner) {
      return Object.freeze({
        value: Object.freeze(value.rowNames.slice()),
        unit: null,
        dtype: dt.STRING + dt.COLUMNVECTOR
      })
    }
    return errorOprnd("LM_KEY", name)
  }
  // Two keys: a row, then a column. Either may be a name or a number.
  const [rowArg, colArg] = args
  let rowIndex = rowArg
  if (isName(rowArg)) {
    const i = value.rowNames ? value.rowNames.indexOf(rowArg.value) : -1
    if (i < 0) { return errorOprnd("LM_KEY", rowArg.value) }
    rowIndex = indexOf(i)
  }
  let colIndex = colArg
  if (isName(colArg)) {
    const j = value.columnNames.indexOf(colArg.value)
    if (j < 0) { return errorOprnd("LM_KEY", colArg.value) }
    colIndex = indexOf(j)
  }
  return Matrix.submatrix(grid, rowIndex, colIndex)
}

const accessChain = (oprnd, first, second) => {
  // Chained access to one element, as in 𝐏.A1.DC or 𝐏["A1-0"]["DC"].
  // As with a data frame, the two names may come in either order.
  const value = oprnd.value
  const isColumn = name => value.columnNames.includes(name)
  const isRow = name => Boolean(value.rowNames) && value.rowNames.includes(name)
  if (isColumn(first.value) && isRow(second.value)) {
    return access(oprnd, [second, first])
  }
  if (isRow(first.value)) { return access(oprnd, [first, second]) }
  if (isColumn(first.value)) { return errorOprnd("LM_KEY", second.value) }
  return errorOprnd("LM_KEY", first.value)
}

const testDisplay = value => {
  // The result of a test, as in @test 𝐏_u ≤ ϕ𝐑_n, on a labeled matrix of booleans.
  // Each cell gets a short word, "ok" or "ng", so that a large matrix stays legible
  // and the engineer can see the location and load case of each failure.
  // Returns the TeX, the plain-text literal, and a list of the failing locations.
  const rows = rowsOf(value.data, value.dtype)
  const label = str => "\\text{" + addTextEscapes(String(str)) + "}"
  const corner = value.corner ? label(value.corner) + " " : ""
  let tex = "\\bordermatrix{ " + corner + "& " + value.columnNames.map(label).join(" & ") +
    " \\cr "
  let alt = "(: " + quote(value.corner || "") + ", " + value.columnNames.map(quote).join(", ")
  const failures = []
  for (let i = 0; i < rows.length; i++) {
    const rowName = value.rowNames ? value.rowNames[i] : ""
    tex += (value.rowNames ? label(rowName) : "") + " & "
    tex += rows[i].map(e => e ? "\\text{ok}" : "\\colorbox{Salmon}{\\text{ng}}").join(" & ")
    tex += " \\cr "
    alt += "; " + quote(rowName) + ", " + rows[i].map(e => e ? '"ok"' : '"ng"').join(", ")
    rows[i].forEach((e, j) => {
      if (!e) {
        const row = value.rowNames ? rowName + " " : rows.length > 1 ? `row ${i + 1} ` : ""
        failures.push(row + value.columnNames[j])
      }
    })
  }
  return [tex + "}", alt + " :)", failures]
}

export const LabeledMatrix = Object.freeze({
  fromArgs,
  fromLiteral,
  isNumeric,
  withData,
  unwrap,
  prepareOperands,
  rewrap,
  transpose,
  normalize,
  convertFromBaseUnits,
  convertToBaseUnits,
  display,
  displayAlt,
  testDisplay,
  access,
  accessChain
})
