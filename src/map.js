import { dt } from "./constants"
import { Rnl } from "./rational"
import { clone } from "./utils"
import { errorOprnd } from "./error"
import { identifyRange } from "./dataframe"

/*
 * This file deals with Hurmet maps, which are similar to hash maps.
 * In a map, every value is of the same data type and has the same unit-of-measure.
 */

const append = (o1, o2, tkn, unitAware) => {
  // Append a variable onto a map, as a new column. The variable name becomes the column
  // heading. A scalar can be appended to a map with one row of data. A column vector can
  // be appended to a map with the same number of rows.
  if (tkn === "vcat") { return errorOprnd("BAD_CONCAT") }
  const isLeft = Boolean(o1.dtype & dt.MAP)
  const oprnd = clone(isLeft ? o1 : o2)
  const addend = isLeft ? o2 : o1
  if ((addend.dtype & dt.MAP) || (addend.dtype & dt.ROWVECTOR) ||
      (addend.dtype & dt.MATRIX) || addend.dtype >= dt.DATAFRAME) {
    return errorOprnd("BAD_APPEND", "map, row vector, matrix, or table to a map")
  }
  if (!addend.name) { return errorOprnd("BAD_APPEND", "value without a variable name") }

  // Check the data type and unit.
  const baseType = dtype => {
    const type = dtype & ~(dt.MAP | dt.COLUMNVECTOR | dt.QUANTITY)
    return type === dt.BOOLEANFROMCOMPARISON ? dt.BOOLEAN : type
  }
  if (baseType(addend.dtype) !== baseType(oprnd.dtype)) { return errorOprnd("MAP_APPEND") }
  if (unitAware && (oprnd.dtype & dt.RATIONAL)) {
    const mapExpos = oprnd.unit && oprnd.unit.expos ? oprnd.unit.expos : null
    const addendExpos = addend.unit && addend.unit.expos ? addend.unit.expos : null
    if (!mapExpos || !addendExpos || mapExpos.some((e, k) => e !== addendExpos[k])) {
      return errorOprnd("UNIT_APEND")
    }
  }

  // Check the number of rows.
  const data = oprnd.value.data
  const numRows = data[0].length
  const column = (addend.dtype & dt.COLUMNVECTOR) ? [...addend.value] : [addend.value]
  if (column.length !== numRows) { return errorOprnd("MIS_ELNUM") }

  // Insert the column. A scalar on the left goes in front of the existing data,
  // but after any column of row names.
  const headings = oprnd.value.headings
  const pos = isLeft ? headings.length : (oprnd.value.rowMap ? 1 : 0)
  data.splice(pos, 0, column)
  headings.splice(pos, 0, addend.name)
  oprnd.value.columnMap = Object.create(null)
  headings.forEach((heading, k) => { oprnd.value.columnMap[heading] = k })
  return oprnd
}

const convertFromBaseUnits = (data, gauge, factor) => {
  data = data.map(column => Rnl.isRational(column[0])
    ? column.map(e => Rnl.divide(e, factor))
    : column
  )
  if (!Rnl.isZero(gauge)) {
    data = data.map(column => Rnl.isRational(column[0])
      ? column.map(e => Rnl.subtract(e, gauge))
      : column
    )
  }
  return data
}

const convertToBaseUnits = (data, gauge, factor) => {
  if (!Rnl.isZero(gauge)) {
    data = data.map(column => Rnl.isRational(column[0])
      ? column.map(e => Rnl.add(e, gauge))
      : column
    )
  }
  data = data.map(column => Rnl.isRational(column[0])
    ? column.map(e => Rnl.multiply(e, factor))
    : column
  )
  return data
}

const range = (map, keys) => {
  let unit = clone(map.unit)
  const [rowList, columnList, iStart, iEnd] = identifyRange(map, keys)
  if (rowList.length === 0 && iStart === iEnd && columnList.length === 1) {
    // Return one value.
    const value = map.value.data[columnList[0]][iStart];
    return { value, unit, dtype: map.dtype - dt.MAP }

  } else if (columnList.length === 1) {
    // Return data from one column, in a column vector or a quantity
    const value = map.value.data[columnList[0]].slice(iStart, iEnd + 1)
    const dtype = columnList[0] === 0
      ? dt.COLUMNVECTOR + (typeof value[0] === "string" ? dt.STRING : map.dtype - dt.MAP)
      : map.dtype - dt.MAP + dt.COLUMNVECTOR
    if (columnList[0] === -1) { unit = null }
    return { value, unit, dtype }

  } else {
    // Return a map.
    const headings = []
    const data = []
    const columnMap = Object.create(null)
    const rowMap = rowList.length === 0 ? false : Object.create(null)
    for (let j = 0; j < columnList.length; j++) {
      headings.push(map.value.headings[columnList[j]])
      columnMap[map.value.headings[j]] = j
      if (rowList.length > 0) {
        const elements = []
        for (let i = 0; i < rowList.length; i++) {
          const rowName = rowList[i]
          elements.push(map.value.data[columnList[j]][map.value.rowMap[rowName]])
          rowMap[rowName] = i
        }
        data.push(elements)
      } else {
        data.push(map.value.data[columnList[j]].slice(iStart, iEnd + 1))
      }
    }
    return {
      value: { data, headings, columnMap, rowMap },
      unit,
      dtype: map.dtype
    }
  }
}

export const map = Object.freeze({
  append,
  convertFromBaseUnits,
  convertToBaseUnits,
  range
})
