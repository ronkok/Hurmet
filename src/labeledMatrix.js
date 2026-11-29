import { dt } from "./constants"
import { Rnl } from "./rational"
import { addTextEscapes } from "./utils"
import { errorOprnd } from "./error"
import { Matrix, isMatrix, isVector } from "./matrix"

/*
 * A labeled matrix is a matrix annotated with column names and, optionally, row names.
 * The labels are for legibility. Operations act on the data alone.
 *
 * Operand: { value: { rowNames, columnNames, data, dtype }, unit, dtype: dt.LABELEDMATRIX }
 *   rowNames:    an array of strings, or null if there are no row names.
 *   columnNames: an array of strings, one per data column. No entry for the corner.
 *   data:        the numbers, stored in the shape that value.dtype implies:
 *                a 2D array for a MATRIX, a 1D array for a ROWVECTOR or COLUMNVECTOR.
 *   dtype:       the dtype that data would have as an ordinary Hurmet operand,
 *                e.g. dt.RATIONAL + dt.MATRIX.
 * In a stored cell, data may be { plain, inBaseUnits }, as in a map.
 *
 * Literal, also written as the saved result in a Markdown file:
 *   (: "": "DC", "LC", "SC"; "A1-0": 1.2, 3.3, 4.5; "A2-0": 2.1, 3.2, 3.3 :)
 * Without row names:
 *   (: "DC", "LC", "SC"; 1.2, 3.3, 4.5; 2.1, 3.2, 3.3 :)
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
  // labeledMatrix(matrix, columnNames, optionalRowNames)
  if (args.length < 2 || args.length > 3) { return errorOprnd("BAD_ARGS", "labeledMatrix") }
  const matrix = args[0]
  if (!isMatrix(matrix)) { return errorOprnd("LM_MATRIX") }
  const [numRows, numCols] = dimensions(matrix.value, matrix.dtype)
  if (numRows === 0 || numCols === 0) { return errorOprnd("LM_MATRIX") }
  const columnNames = namesFrom(args[1], numCols, "column names")
  if (columnNames.dtype === dt.ERROR) { return columnNames }
  let rowNames = null
  if (args.length === 3) {
    rowNames = namesFrom(args[2], numRows, "row names")
    if (rowNames.dtype === dt.ERROR) { return rowNames }
  }
  return Object.freeze({
    value: { rowNames, columnNames, data: matrix.value, dtype: matrix.dtype },
    unit: matrix.unit,
    dtype: dt.LABELEDMATRIX
  })
}

const isNumeric = oprnd => {
  return oprnd.dtype === dt.LABELEDMATRIX && Boolean(oprnd.value.dtype & dt.RATIONAL)
}

const withData = (value, data) => {
  // Return a new value object with the same labels and new data.
  return {
    rowNames: value.rowNames,
    columnNames: value.columnNames,
    data,
    dtype: value.dtype
  }
}

const normalize = value => {
  const data = (value.dtype & dt.MATRIX)
    ? value.data.map(row => row.map(e => Rnl.normalize(e)))
    : value.data.map(e => Rnl.normalize(e))
  return withData(value, data)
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
  let str = "\\bordermatrix{ & " + value.columnNames.map(label).join(" & ") + " \\cr "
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
  const hasRowNames = Boolean(value.rowNames)
  let str = "(: " + (hasRowNames ? '"": ' : "") + value.columnNames.map(quote).join(", ")
  for (let i = 0; i < rows.length; i++) {
    str += "; " + (hasRowNames ? quote(value.rowNames[i]) + ": " : "")
    str += rows[i].map(e => Matrix.elementDisplay(e, value.dtype, formatSpec,
      decimalFormat, "literal") + suffix).join(", ")
  }
  return str + " :)"
}

export const LabeledMatrix = Object.freeze({
  fromArgs,
  isNumeric,
  withData,
  normalize,
  convertFromBaseUnits,
  convertToBaseUnits,
  display,
  displayAlt
})
