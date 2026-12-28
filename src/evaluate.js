import { dt, allZeros, isnanMarker } from "./constants"
import { clone, tablessTrim } from "./utils"
import { plugValsIntoEcho } from "./echo"
import { fromAssignment } from "./operand.js"
import { Functions, multivarFunction } from "./functions"
import { Operators, isDivByZero } from "./operations"
import { unitFromUnitName, unitsAreCompatible } from "./units"
import { Matrix, isMatrix, isVector } from "./matrix"
import { map } from "./map"
import { DataFrame } from "./dataframe"
import { LabeledMatrix } from "./labeledMatrix"
import { propertyFromDotAccessor, cellOprnd } from "./property"
import { textRange, findfirst } from "./text"
import { compare } from "./compare"
import { errorOprnd } from "./error"
import { Rnl } from "./rational"
import { format } from "./format"
import { insertOneHurmetVar } from "./insertOneHurmetVar"
import { formatResult, writeSavedResult } from "./result"
import { Cpx } from "./complex"
import { draw } from "./draw"
import { beamDiagram } from "./beam/beamAnalysis.js"
import { dateInSecondsFromIsoString, dateInSecondsFromToday } from "./date"

// evaluate.js

/*
 *  This module receives an RPN string and a object containing Hurmet variables.
 *  It does the calculation, doing unit-compatibility checks along the way.
 *  It returns a result in two formats: (1) a TeX string that can be displayed and
 *  (2) numeric and unit data that can used for calculations by other cells.
 *
 *  Hurmet does automatic unit conversions and checks for unit compatibility.
 *  Compatibility checks are done by keeping track of the unit exponents.
 *  So for instance if we divide an area by a length, the unit exponent calculation runs as:
 *     LENGTH^2 / LENGTH^1 = LENGTH^(2-1) = LENGTH^1
 *  We keep track of unit exponents for each of 9 base dimensions. That's why
 *  you see an array of 9 integers occuring in the code below.
 *
 *  Inside evalRpn(), Hurmet operands are each an object with three fields:
 *     value: the value of the operand
 *     unit:  holds unit info, either unit name, an array of exponents, or a unitMap
 *     dtype: an integer indicating data type.
 *
 *     Note that an operand can be two data types at once, such as RATIONAL and MATRIX.
 *     In such cases, dtype is the sum of the two underlying integers.
 *     So, in constants.js, we have enumerated the data types in powers of two.
 *     That way, we can use a bit-wise "&" operator to test for an individual type.
 *
 *     Numeric matrices and numeric maps can have math operations done to them.
 *     We distinguish numeric matrices from other matrices by the fact that
 *     (oprnd.dtype & dt.RATIONAL) returns a true if the matrix is numeric.
 *
 *     File operands.js contains further explanation of Hurmet operands.
 */

// Some helper functions

const setComparisons = ["in", "!in", "∈", "∉", "∋", "∌", "⊂", "⊄", "⊃", "⊅"]

const shapeOf = oprnd => {
  return oprnd.dtype === dt.COMPLEX
    ? "complex"
    : oprnd.dtype < 128
    ? "scalar"
    : isVector(oprnd)
    ? "vector"
    : (oprnd.dtype & dt.MATRIX)
    ? "matrix"
    : oprnd.dtype === dt.DATAFRAME
    ? "dataFrame"
    : (oprnd.dtype & dt.MAP)
    ? "map"
    : "other"
}

const containsZero = oprnd => {
  // Is a numeric operand, or any element of it, equal to zero? Such a divisor would make
  // mod(), rem(), and modulo throw an exception.
  const isZero = e => Rnl.isRational(e) && Rnl.isZero(e)
  return isVector(oprnd)
    ? oprnd.value.some(isZero)
    : isMatrix(oprnd)
    ? oprnd.value.some(row => row.some(isZero))
    : isZero(oprnd.value)
}

const binaryShapesOf = (o1, o2) => {
  let shape1 = shapeOf(o1)
  let shape2 = shapeOf(o2)
  let needsMultBreakdown = false
  if (isMatrix(o1) && isMatrix(o2)) {
    // If both operands are matrices, we need to return more information.
    // That enables the various ways to multiply two matrices.
    needsMultBreakdown = true
    if (shape1 === "vector") {
      shape1 = (o1.dtype & dt.ROWVECTOR) ? "rowVector" : "columnVector"
    }
    if (shape2 === "vector") {
      shape2 = (o2.dtype & dt.ROWVECTOR) ? "rowVector" : "columnVector"
    }
  }
  return [shape1, shape2, needsMultBreakdown]
}

// Operators and functions that work element-wise on a labeled matrix, with their number
// of operands. A reducer, e.g. max(), reads its number of operands from the next token.
// See labeledMatrix.js.
const labeledOps = (() => {
  const ops = new Map()
  const binary = ["+", ".+", "-", ".-", "×", "·", "*", "∗", "∘", ".*", "⌧", "/", "./", "//",
    "///", "∕", "^", ".^", "modulo", "=", "==", "⩵", "<", ">", "<=", "≤", ">=", "≥",
    "≠", "!=", "and", "&&", "or", "||", "∧", "∨", "⊻", "logn", "atan2", "mod", "rem",
    "roundn", "string"]
  const unary = ["~", "√", "∛", "∜", "abs", "cos", "sin", "tan", "acos", "asin", "atan",
    "sec", "csc", "cot", "asec", "acsc", "acot", "exp", "log", "ln", "log10", "log2", "cosh",
    "sinh", "tanh", "sech", "csch", "coth", "acosh", "asinh", "atanh", "asech", "acsch",
    "acoth", "gamma", "Γ", "lgamma", "lfact", "factorial", "cosd", "sind", "tand", "acosd",
    "asind", "atand", "secd", "cscd", "cotd", "asecd", "acscd", "acotd", "ceil", "floor",
    "round", "sqrt", "sign"]
  const reducers = ["max", "min", "sum", "product", "mean", "median", "variance", "stddev"]
  binary.forEach(tkn => ops.set(tkn, 2))
  unary.forEach(tkn => ops.set(tkn, 1))
  reducers.forEach(tkn => ops.set(tkn, "reducer"))
  return ops
})()

// Operators that would give a misleading result on a labeled matrix, with their number
// of operands. E.g. |𝐀| is a determinant.
const labeledNotAvailable = new Map([["|", 1], ["‖", 1], ["!", 1], ["‼", 1], ["!!", 1],
  ["%", 1], ["not", 1], ["¬", 1], ["&", 2], ["trace", 1], ["hcat", "reducer"],
  ["vcat", "reducer"]])

const isMatrixLike = oprnd => oprnd.dtype === dt.LABELEDMATRIX || isMatrix(oprnd)
const minusOne = [BigInt(-1), BigInt(1)]
const isMinusOne = oprnd => oprnd.dtype === dt.RATIONAL && Rnl.areEqual(oprnd.value, minusOne)

const hasLabeledOperand = (stack, numArgs) => {
  for (let k = Math.max(0, stack.length - numArgs); k < stack.length; k++) {
    if (stack[k] && stack[k].dtype === dt.LABELEDMATRIX) { return true }
  }
  return false
}

// Math on a map or a data frame is limited to multiplication by a unit-less number.
// Concatenation, with & or hcat, is not math, so it is allowed.
const tableMultTokens = ["×", "·", "*", "∗", "∘", ".*", "⌧"]
const isTable = oprnd => Boolean(oprnd) &&
  (oprnd.dtype === dt.DATAFRAME || Boolean(oprnd.dtype & dt.MAP))
const isUnitless = (oprnd, unitAware) => oprnd.dtype === dt.RATIONAL &&
  (!unitAware || (Boolean(oprnd.unit) && Boolean(oprnd.unit.expos) &&
  oprnd.unit.expos.every(e => e === 0)))

const tableMathError = (tkn, tokens, i, stack, unitAware) => {
  // Return an error operand if tkn is math on a map or a data frame. Otherwise null.
  const arity = labeledOps.has(tkn)
    ? labeledOps.get(tkn)
    : labeledNotAvailable.has(tkn) && !["&", "hcat", "vcat"].includes(tkn)
    ? labeledNotAvailable.get(tkn)
    : 0
  if (arity === 0) { return null }
  const numArgs = arity === "reducer" ? Number(tokens[i + 1]) : arity
  let table = null
  for (let k = Math.max(0, stack.length - numArgs); k < stack.length; k++) {
    if (isTable(stack[k])) { table = stack[k]; break }
  }
  if (!table) { return null }
  if (tableMultTokens.includes(tkn) && numArgs === 2 && stack.length > 1 &&
      (table.dtype === dt.DATAFRAME || (table.dtype & dt.RATIONAL))) {
    const o1 = stack[stack.length - 2]
    const o2 = stack[stack.length - 1]
    if ((isTable(o1) && isUnitless(o2, unitAware)) ||
        (isUnitless(o1, unitAware) && isTable(o2))) {
      return null
    }
  }
  return errorOprnd("MAP_OP", table.dtype === dt.DATAFRAME ? "data frame" : "map")
}

const matrixMults = { "×": "cross", "·": "dot", "∘": "circ", ".*": "circ",
  "*": "multiply", "∗": "multiply", "⌧": "multiply", "modulo": "modulo" }

const nextToken = (tokens, i) => {
  if (tokens.length < i + 2) { return undefined }
  return tokens[i + 1]
}

// array of function names that return a real number from a complex argument.
const arfn = ["abs", "angle", "imag", "real", "Γ", "gamma"]

const stringFromOperand = (oprnd, formats) => {
  return oprnd.dtype === dt.STRING
    ? oprnd.value
    : oprnd.dtype === dt.RATIONAL
    ? format(oprnd.value, "h15", formats.decimalFormat, "plain")
    : isMatrix(oprnd)
    ? Matrix.displayAlt(oprnd, "h15", formats.decimalFormat)
    : (oprnd.dtype & dt.MAP)
    ? DataFrame.displayAlt(oprnd.value, "h15", formats)
    : oprnd.value
}

// For isnan(). True if an operand is an error, missing, or not numeric.
const isNotANumber = oprnd => {
  return !oprnd || oprnd.dtype === dt.ERROR || !(oprnd.dtype & dt.RATIONAL)
}

const concatenate = (o1, o2, tkn, vars, formats, unitAware) => {
  // Concatenate two operands. tkn is "&", "hcat", or "vcat".
  // Returns a frozen operand, or an error operand.
  const opName = tkn === "vcat" ? "unshift" : "concat"
  const [shape1, shape2, _] = binaryShapesOf(o1, o2)
  let o3 = Object.create(null)
  if (o1.dtype === dt.STRING) {
    // A string on the left makes the result a string.
    const str1 = stringFromOperand(o1, formats)
    const str2 = stringFromOperand(o2, formats)
    o3.value = str1 + str2
    o3.unit = null
    o3.dtype = dt.STRING
  } else if ((o1.dtype & dt.DATAFRAME) && isVector(o2) && tkn !== "vcat") {
    o3 = DataFrame.append(o1, o2, vars.format.value, unitAware)
    if (o3.dtype === dt.ERROR) { return o3 }
  } else if (isVector(o1) && (o2.dtype & dt.DATAFRAME) && tkn !== "vcat") {
    o3 = DataFrame.append(o1, o2, vars.format.value, unitAware)
    if (o3.dtype === dt.ERROR) { return o3 }
  } else if (((o1.dtype & dt.DATAFRAME) && shape2 === "scalar") ||
              (shape1 === "scalar" && (o2.dtype & dt.DATAFRAME))) {
    o3 = DataFrame.append(o1, o2, vars.format.value, unitAware)
    if (o3.dtype === dt.ERROR) { return o3 }
  } else if ((o1.dtype & dt.MAP) || (o2.dtype & dt.MAP)) {
    o3 = map.append(o1, o2, tkn, unitAware)
    if (o3.dtype === dt.ERROR) { return o3 }
  } else {
    if (tkn === "vcat" && ((shape1 === "scalar" && (o2.dtype & dt.ROWVECTOR)) ||
        ((o1.dtype & dt.ROWVECTOR) && shape2 === "scalar"))) {
      // A scalar can't be stacked above or below a row vector.
      return errorOprnd("BAD_CONCAT")
    }
    if (unitAware) {
      // Text has a null unit.
      const exposOf = oprnd => oprnd.unit && oprnd.unit.expos ? oprnd.unit.expos : allZeros
      if (!unitsAreCompatible(exposOf(o1), exposOf(o2))) {
        return errorOprnd("UNIT_APEND")
      }
    }
    o3.value = Operators.binary[shape1][shape2][opName](o1.value, o2.value)
    if (o3.value.dtype) { return o3.value } // Error
    o3.dtype = Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, tkn)
    if (o1.dtype === dt.COLUMNVECTOR && shape2 === "scalar") {
      // Appending an element to an empty column vector
      o3.dtype = o1.dtype + o2.dtype
    }
    o3.unit = o1.unit
  }
  return Object.freeze(o3)
}

const concatenateAll = (args, tkn, vars, formats, unitAware) => {
  // Concatenate any number of operands, folding from the left:
  // hcat(a, b, c) = hcat(hcat(a, b), c)
  let result = args[0]
  for (let j = 1; j < args.length; j++) {
    result = concatenate(result, args[j], tkn, vars, formats, unitAware)
    if (result.dtype === dt.ERROR) { return result }
  }
  return result
}

export const evalRpn = (rpn, vars, formats, unitAware, lib) => {
  // This is the function that does calculations with the rpn string.
  const tokens = rpn.split("\u00A0")
  const stack = []
  let oPrev
  for (let i = 0; i < tokens.length; i++) {
    const tkn = tokens[i]
    const ch = tkn.charAt(0)

    if (tkn === isnanMarker) {
      // The start of the argument of isnan(). Find the matching isnan token.
      let depth = 1
      let j = i + 1
      for (; j < tokens.length; j++) {
        if (tokens[j] === isnanMarker) {
          depth += 1
        } else if (tokens[j] === "isnan") {
          depth -= 1
          if (depth === 0) { break }
        }
      }
      // Evaluate the argument on its own. An error ends only this sub-evaluation.
      const arg = evalRpn(tokens.slice(i + 1, j).join(" "), vars, formats,
        unitAware, lib)
      stack.push(Object.freeze({ value: isNotANumber(arg), unit: null, dtype: dt.BOOLEAN }))
      i = j  // Skip past the isnan token.
      continue
    }

    if (ch === "®") {
      // A rational number.⌾
      const r = new Array(2)
      const pos = tkn.indexOf("/")
      r[0] = BigInt(tkn.slice(1, pos))   // numerator
      r[1] = BigInt(tkn.slice(pos + 1))  // denominator
      const num = Object.create(null)
      num.value = r
      num.unit = Object.create(null)
      num.unit.expos = allZeros
      num.dtype = dt.RATIONAL
      stack.push(Object.freeze(num))

    } else if (ch === "⌾") {
      const date = Object.create(null)
      date.value = [BigInt(tkn.slice(1)), BigInt(1)];
      date.unit = Object.create(null)
      date.unit.expos = [0, 0, 1, 0, 0, 0, 0, 0],
      date.dtype = dt.DATE
      stack.push(Object.freeze(date))

    } else if (ch === "©") {
      // A complex number.
      const ints = tkn.slice(1).split(",")
      const z = new Array(2)
      z[0] = [BigInt(ints[0]), BigInt(ints[1])]  // real part
      z[1] = [BigInt(ints[2]), BigInt(ints[3])]  // imaginary part
      const num = Object.create(null)
      num.value = z
      num.unit = Object.create(null)
      num.unit.expos = allZeros
      num.dtype = dt.COMPLEX
      stack.push(Object.freeze(num))

    } else if (ch === "¿") {
      // A variable. Get the value from vars
      const varName = tkn.substring(1)
      let oprnd = Object.create(null)
      if (varName === "undefined") {
        oprnd.value = undefined
        oprnd.unit = null
        oprnd.dtype = 0
      } else if (varName === "T" && nextToken(tokens, i) === "^" && stack.length > 0 &&
            (isMatrix(stack[stack.length - 1]) ||
             stack[stack.length - 1].dtype === dt.LABELEDMATRIX)) {
        i += 1
        const base = stack.pop()
        oprnd = base.dtype === dt.LABELEDMATRIX
          ? LabeledMatrix.transpose(base) // Swap the labels, too.
          : Matrix.transpose(base)
        if (oprnd.dtype === dt.ERROR) { return oprnd }
      } else if (varName === "j" && !vars.j) {
        oprnd.value = [Rnl.zero, Rnl.one];
        oprnd.unit = Object.create(null)
        oprnd.unit.expos = allZeros
        oprnd.dtype = dt.COMPLEX
      } else {
        const cellAttrs = vars[varName];
        if (!cellAttrs) { return errorOprnd("V_NAME", varName) }
        oprnd = fromAssignment(cellAttrs, unitAware)
        if (oprnd.dtype === dt.ERROR) { return oprnd }
      }
      stack.push(Object.freeze(oprnd))

    } else if (ch === '"') {
      // A string literal.
      const chEnd = tkn.charAt(tkn.length - 1)
      const str = ch === '"' && chEnd === '"' ? tkn.slice(1, -1) : tkn
      stack.push(Object.freeze({ value: str, unit: null, dtype: dt.STRING }))

    } else if (/^``/.test(tkn)) {
      stack.push(DataFrame.dataFrameFromTSV(tablessTrim(tkn.slice(2, -2)), vars))

    } else if (ch === '`') {
      // A rich text literal
      const chEnd = tkn.charAt(tkn.length - 1)
      const str = ch === '`' && chEnd === '`' ? tkn.slice(1, -1).trim() : tkn.trim()
      stack.push(Object.freeze({ value: str, unit: null, dtype: dt.RICHTEXT }))

    } else {
      // Maps and data frames can only be multiplied by a unit-less number.
      const tableError = tableMathError(tkn, tokens, i, stack, unitAware)
      if (tableError) { return tableError }

      // Labeled matrices. See labeledMatrix.js.
      // Transpose swaps the labels. (𝐀^T is handled where T is read, above.)
      if (tkn === "transpose" && hasLabeledOperand(stack, 1)) {
        const transposed = LabeledMatrix.transpose(stack.pop())
        if (transposed.dtype === dt.ERROR) { return transposed }
        stack.push(transposed)
        continue
      }
      if (labeledNotAvailable.has(tkn)) {
        const arity = labeledNotAvailable.get(tkn)
        const numArgs = arity === "reducer"
          ? Number(tokens[i + 1])
          : arity === "accessor"
          ? Number(tokens[i + 1]) + 1 // The indices, plus the matrix
          : arity
        if (hasLabeledOperand(stack, numArgs)) { return errorOprnd("LM_OP", tkn) }
      }
      // For an element-wise operation, unwrap each labeled operand into a plain matrix.
      // labels is not null if the result is to be wrapped again, after the switch.
      let labels = null
      if (((tkn === "*" || tkn === "∗" || tkn === "⌧" || tkn === "×" || tkn === "·")
            && stack.length > 1 && isMatrixLike(stack[stack.length - 1])
            && isMatrixLike(stack[stack.length - 2]))
          || (tkn === "^" && stack.length > 1 && isMinusOne(stack[stack.length - 1])
            && stack[stack.length - 2].dtype === dt.LABELEDMATRIX)) {
        // A matrix product, as in 𝐊 * 𝐝 or 𝐊 𝐝, a cross product, 𝐀 × 𝐁, a dot product,
        // 𝐀 · 𝐁, or a matrix inverse, 𝐊^(-1). Such a result is not labeled.
        for (let k = stack.length - 2; k < stack.length; k++) {
          if (stack[k].dtype === dt.LABELEDMATRIX) {
            stack[k] = LabeledMatrix.unwrap(stack[k])
          }
        }
      } else if (labeledOps.has(tkn)) {
        const arity = labeledOps.get(tkn)
        const isReducer = arity === "reducer"
        const numArgs = isReducer ? Number(tokens[i + 1]) : arity
        labels = LabeledMatrix.prepareOperands(stack, numArgs, !isReducer)
        if (labels && labels.dtype === dt.ERROR) { return labels }
      }

      switch (tkn) {
        case "true":
        case "false": {
          const bool = Object.create(null)
          bool.value = tkn === "true"
          bool.unit = null
          bool.dtype = dt.BOOLEAN
          stack.push(Object.freeze(bool))
          break
        }

        case "pi":
        case "π": {
          const pi = Object.create(null)
          pi.value = Rnl.pi
          pi.dtype = dt.RATIONAL
          pi.unit = Object.create(null)
          pi.unit.expos = allZeros
          stack.push(Object.freeze(pi))
          break
        }

        case "e": {
          const e = Object.create(null)
          e.value = "e"
          e.dtype = dt.RATIONAL
          e.unit = Object.create(null)
          e.unit.expos = allZeros
          stack.push(Object.freeze(e))
          break
        }

        case "ℏ": {
          // Reduced Plank constant
          const hbar = Object.create(null)
          hbar.value = Rnl.hbar
          hbar.dtype = dt.RATIONAL
          hbar.unit = Object.create(null)
          hbar.unit.expos = Object.freeze(unitAware ? [2, 1, -1, 0, 0, 0, 0, 0] : allZeros)
          stack.push(Object.freeze(hbar))
          break
        }

        case "∠": {
          // Complex number in polar notation.
          const o2 = stack.pop()
          const o1 = stack.pop()
          if (o1.dtype !== dt.RATIONAL || o2.dtype !== dt.RATIONAL) {
            return errorOprnd("NAN_OP")
          }
          const theta = Rnl.toNumber(o2.value)
          const z = Object.create(null)
          z.value = [
            Rnl.multiply(o1.value, Rnl.fromNumber(Math.cos(theta))), // real part
            Rnl.multiply(o1.value, Rnl.fromNumber(Math.sin(theta)))  // imaginary part
          ];
          z.unit = Object.create(null)
          z.unit.expos = allZeros
          z.dtype = dt.COMPLEX
          stack.push(Object.freeze(z))
          break
        }

        case "+":
        case ".+":
        case "-":
        case ".-": {
          const o2 = stack.pop()
          const o1 = stack.pop()
          const op = tkn === "+" || tkn === ".+" ? "add" : "subtract"
          if (!(((o1.dtype & dt.RATIONAL) || (o1.dtype & dt.DATE) || (o1.dtype & dt.COMPLEX))
           && ((o2.dtype & dt.RATIONAL) || (o2.dtype & dt.DATE) || (o2.dtype & dt.COMPLEX)))) {
            return errorOprnd("NAN_OP")
          }
          if (unitAware) {
            if (!unitsAreCompatible(o1.unit.expos, o2.unit.expos)) {
              return errorOprnd("UNIT_ADD")
            }
          }
          const [shape1, shape2, _] = binaryShapesOf(o1, o2)
          const sum = Object.create(null)
          // See file operations.js for an explanation of what goes on in the next line.
          sum.value = Operators.binary[shape1][shape2][op](o1.value, o2.value)
          if (sum.value.dtype && sum.value.dtype === dt.ERROR) { return sum.value }
          sum.unit = o1.unit
          sum.dtype = Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, tkn)
          stack.push(Object.freeze(sum))
          break
        }

        case "~": {
          // Unary minus
          const o1 = stack.pop()
          if (!((o1.dtype & dt.RATIONAL) || o1.dtype === dt.COMPLEX)) {
            return errorOprnd("NAN_OP")
          }
          const neg = Object.create(null)
          neg.value = Operators.unary[shapeOf(o1)]["negate"](o1.value)
          if (neg.value.dtype && neg.value.dtype === dt.ERROR) { return neg.value }
          neg.unit = o1.unit
          neg.dtype = o1.dtype
          stack.push(Object.freeze(neg))
          break
        }

        case "×":
        case "·":
        case "*":
        case "∗":
        case "∘":
        case ".*":
        case "⌧": {
          // A map or data frame is changed in place below, so copy it.
          const oprnd2 = stack.pop()
          const o2 = isTable(oprnd2) ? clone(oprnd2) : oprnd2
          const oprnd1 = stack.pop()
          const o1 = isTable(oprnd1) ? clone(oprnd1) : oprnd1
          if ((tkn === "*" || tkn === "∗")
               && o1.dtype === dt.STRING && o1.dtype === dt.STRING) {
            // Julia's string concatenation operator
            const str1 = stringFromOperand(o1, formats)
            const str2 = stringFromOperand(o2, formats)
            return { value: str1 + str2, unit: null, dtype: dt.STRING }
          }
          if (!(((o1.dtype & dt.RATIONAL) || (o1.dtype & dt.COMPLEX) ||
            o1.dtype === dt.DATAFRAME) &&
            ((o2.dtype & dt.RATIONAL) || (o2.dtype & dt.COMPLEX) ||
            o2.dtype === dt.DATAFRAME))) {
            return errorOprnd("NAN_OP")
          }
          const product = Object.create(null)
          const table = isTable(o1) ? o1 : isTable(o2) ? o2 : null
          if (table) {
            // The other operand is a unit-less number. The product keeps the table's units.
            product.unit = table.unit ? clone(table.unit) : null
          } else {
            const unit = Object.create(null)
            unit.expos = unitAware
              ? o1.unit.expos.map((e, j) => e + o2.unit.expos[j])
              : allZeros
            product.unit = Object.freeze(unit)
          }

          const [shape1, shape2, needsMultBreakdown] = binaryShapesOf(o1, o2)
          const op = needsMultBreakdown ? matrixMults[tkn] : "multiply"

          product.dtype = (tkn === "∘" || tkn === ".*" || labels || shape1 === "scalar" ||
            shape1 === "map" ||
            shape1 === "complex" || shape2 === "scalar" ||
            shape2 === "map" || shape2 === "complex")
              ? Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, op)
              : tkn === "·"
              ? dt.RATIONAL
              : tkn === "×"
              ? dt.RATIONAL + dt.COLUMNVECTOR
              : Matrix.multResultType(o1, o2)

          product.value = Operators.binary[shape1][shape2][op](o1.value, o2.value)
          if (product.value.dtype && product.value.dtype === dt.ERROR) {
            return product.value
          }

          stack.push(Object.freeze(product))
          break
        }

        case "/":
        case "./":
        case "//":
        case "///":
        case "\u2215": {
          const o2 = stack.pop()
          const o1 = stack.pop()
          if (!(((o1.dtype & dt.RATIONAL) || o1.dtype === dt.COMPLEX) &&
                ((o2.dtype & dt.RATIONAL) || o2.dtype === dt.COMPLEX))) {
            return errorOprnd("NAN_OP")
          }
          const quotient = Object.create(null)
          const unit = Object.create(null)
          unit.expos = unitAware
            ? o1.unit.expos.map((e, j) => e - o2.unit.expos[j])
            : allZeros
          quotient.unit = Object.freeze(unit)
          const [shape1, shape2, _] = binaryShapesOf(o1, o2)
          quotient.value = Operators.binary[shape1][shape2]["divide"](o1.value, o2.value)
          if (quotient.value.dtype && quotient.value.dtype === dt.ERROR) {
            return quotient.value
          }
          quotient.dtype = Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, "divide")
          if (isDivByZero(quotient.value, shapeOf(quotient))) { return errorOprnd("DIV") }
          stack.push(Object.freeze(quotient))
          break
        }

        case "^":
        case ".^": {
          const o2 = stack.pop()
          const o1 = stack.pop()
          if (!(((o1.dtype & dt.RATIONAL) || o1.dtype === dt.COMPLEX) &&
                ((o2.dtype & dt.RATIONAL) || o2.dtype === dt.COMPLEX) ||
                (isMatrix(o1) && o2.value === "T"))) {
            return errorOprnd("NAN_OP")
          }
          const power = Object.create(null)
          const unit = Object.create(null)
          unit.expos = allZeros
          if (unitAware) {
            // TODO: lots to do here
            const d = typeof o2.unit === "number" ? o2.unit : Rnl.toNumber(o2.value)
            unit.expos = o1.unit.expos.map(e => e * d)
          }
          power.unit = Object.freeze(unit)
          const [shape1, shape2, _] = binaryShapesOf(o1, o2)
          // 𝐀 .^ x is element-wise. So is 𝐀^x for a labeled matrix, except 𝐀^(-1), which
          // is unwrapped before it gets here and is a matrix inverse.
          const isElementWise = tkn === ".^" || labels
          const powerOp = isElementWise && shape1 === "matrix" && shape2 === "scalar"
            ? "elementPower"
            : "power"
          power.value = Operators.binary[shape1][shape2][powerOp](o1.value, o2.value)
          if (power.value.dtype) { return power.value } // Error
          power.dtype = Cpx.isComplex(power.value)
            ? dt.COMPLEX
            : Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, tkn)
          stack.push(Object.freeze(power))
          break
        }

        case "modulo": {
          if (unitAware) { return errorOprnd( "UNIT_UN", "modulo" ) }
          const o2 = stack.pop()
          const o1 = stack.pop()
          if (!(o1.dtype & dt.RATIONAL) || !(o2.dtype & dt.RATIONAL)) {
            return errorOprnd("NAN_OP")
          }
          if (containsZero(o2)) { return errorOprnd("DIV") }
          const [shape1, shape2, _] = binaryShapesOf(o1, o2)
          const result = Object.create(null)
          result.unit = allZeros
          result.dtype = Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, "modulo")
          result.value = Operators.binary[shape1][shape2]["modulo"](o1.value, o2.value)
          stack.push(Object.freeze(result))
          break
        }

        case "&": {
          // Concatenation
          const o2 = stack.pop()
          const o1 = stack.pop()
          const o3 = concatenate(o1, o2, tkn, vars, formats, unitAware)
          if (o3.dtype === dt.ERROR) { return o3 }
          stack.push(o3)
          break
        }

        case "labeledMatrix": {
          // labeledMatrix(matrix, columnNames, optionalRowNames, optionalCorner)
          const numArgs = Number(tokens[i + 1])
          i += 1
          const args = stack.splice(stack.length - numArgs, numArgs)
          const result = LabeledMatrix.fromArgs(args)
          if (result.dtype === dt.ERROR) { return result }
          stack.push(result)
          break
        }

        case "hcat":
        case "vcat": {
          const numArgs = Number(tokens[i + 1])
          i += 1
          if (numArgs === 0) { return errorOprnd("BAD_CONCAT") }
          const args = stack.splice(stack.length - numArgs, numArgs)
          const result = concatenateAll(args, tkn, vars, formats, unitAware)
          if (result.dtype === dt.ERROR) { return result }
          stack.push(result)
          break
        }

        case "√":
        case "∛":
        case "∜": {
          const index = tkn.charCodeAt(0) - 8728
          const pow = [BigInt(1), BigInt(index)]
          const o1 = stack.pop()
          if (!((o1.dtype & dt.RATIONAL) || (o1.dtype & dt.COMPLEX))) {
            return errorOprnd("NAN_OP")
          }
          const root = Object.create(null)
          const unit = Object.create(null)
          unit.expos = allZeros
          if (unitAware) { unit.expos = o1.unit.expos.map(e => e / index) }
          root.unit = Object.freeze(unit)

          const shape1 = shapeOf(o1)
          root.value = Operators.binary[shape1]["scalar"]["power"](o1.value, pow)
          if (root.value.dtype && root.value.dtype === dt.ERROR) { return root.value }

          root.dtype = Cpx.isComplex(root.value)
            ? dt.COMPLEX
            : Operators.dtype[shape1]["scalar"](o1.dtype, dt.RATIONAL, tkn)

          stack.push(Object.freeze(root))
          break
        }

        case "root": {
          const o2 = stack.pop()
          const o1 = stack.pop()
          if (!((o1.dtype & dt.RATIONAL) & (o2.dtype & dt.RATIONAL))) {
            return errorOprnd("NAN_OP")
          }
          const root = Object.create(null)
          const unit = Object.create(null)
          unit.expos = allZeros
          if (unitAware) { unit.expos = o2.unit.expos.map(e => e / Number(o1.value[0])) }
          root.unit = Object.freeze(unit)

          const pow = Rnl.reciprocal(o1.value)
          const shape1 = shapeOf(o1)
          root.value = Operators.binary[shape1]["scalar"]["power"](o2.value, pow)
          if (root.value.dtype && root.value.dtype === dt.ERROR) { return root.value }

          root.dtype = Operators.dtype[shape1]["scalar"](o1.dtype, dt.RATIONAL, tkn)
          stack.push(Object.freeze(root))
          break
        }

        case ".": {
          // Accessor of a object's property in dot notation
          const o2 = stack.pop()
          const o1 = stack.pop()
          let property
          if ((o1.dtype === dt.DATAFRAME || o1.dtype === dt.SPREADSHEET)
                && tokens.length - i > 2 && tokens[i + 2] === ".") {
            // Skip creation of a vector and go straight to a call to a single cell
            const o3 = { value: tokens[i + 1].replace(/"/g, ""), unit: null, dtype: dt.STRING }
            const args = o1.dtype === dt.SPREADSHEET
              ? [o2, o3]
              : (o2.value in o1.value.columnMap)
              ? [o3, o2]
              : [o2, o3];
            property = o1.dtype === dt.DATAFRAME
              ? DataFrame.range(o1, args, unitAware)
              : cellOprnd(o1, args, unitAware)
            i += 2
          } else if ((o1.dtype === dt.DATAFRAME || o1.dtype === dt.SPREADSHEET)
                && tokens.length - i > 3
                && tokens[i + 2] === "[]" && tokens[i + 3] === "1"
                && tokens[i + 1].slice(0, 1) === '"') {
            // Skip creation of a vector and go straight to a call to a single cell
            const o3 = { value: tokens[i + 1].replace(/"/g, ""), unit: null, dtype: dt.STRING }
            const args =  (o2.value in o1.value.columnMap) ? [o3, o2] : [o2, o3];
            property = o1.dtype === dt.DATAFRAME
              ? DataFrame.range(o1, args, unitAware)
              : cellOprnd(o1, args, unitAware)
            i += 3
          } else if (o1.dtype === dt.LABELEDMATRIX) {
            // A chained name, as in 𝐏.A1.DC or 𝐏.A1["DC"], goes straight to one element.
            const next = tokens[i + 1]
            const isChained = next && next.slice(0, 1) === '"' && tokens.length - i > 2 &&
              (tokens[i + 2] === "." || (tokens[i + 2] === "[]" && tokens[i + 3] === "1"))
            if (isChained) {
              const o3 = { value: next.slice(1, -1), unit: null, dtype: dt.STRING }
              property = LabeledMatrix.accessChain(o1, o2, o3)
              i += tokens[i + 2] === "." ? 2 : 3
            } else {
              property = LabeledMatrix.access(o1, [o2])
            }
          } else {
            property = propertyFromDotAccessor(o1, o2, unitAware)
          }
          if (property.dtype === dt.ERROR) { return property }
          stack.push(Object.freeze(property))
          break
        }

        case "[]": {
          // Bracket accessor to a data frame, matrix, string, map, or module.
          const numArgs = Number(tokens[i + 1])
          i += 1
          const args = []
          for (let j = 0; j < numArgs; j++) { args.unshift(stack.pop()) }
          const o1 = stack.pop()
          let property
          if (o1.dtype & dt.DATAFRAME) {
            if (args.length === 1 && args[0].dtype === dt.STRING && tokens.length - i > 2
                  && tokens[i + 2] === ".") {
              // Skip creation of a vector and go straight to a call to a single cell
              const o2 = args[0];
              const o3 = { value: tokens[i + 1].replace(/"/g, ""), unit: null, dtype: dt.STRING }
              const newArgs =  (o2.value in o1.value.columnMap) ? [o3, o2] : [o2, o3];
              property = DataFrame.range(o1, newArgs, unitAware)
              i += 2
            } else if (args.length === 1 && args[0].dtype === dt.STRING
                && tokens.length - i > 3 && tokens[i + 2] === "[]" && tokens[i + 3] === "1"
                && tokens[i + 1].slice(0, 1) === '"') {
              // Skip creation of a vector and go straight to a call to a single cell
              const o2 = args[0];
              const o3 = { value: tokens[i + 1].replace(/"/g, ""), unit: null, dtype: dt.STRING }
              const newArgs =  (o2.value in o1.value.columnMap) ? [o3, o2] : [o2, o3];
              property = DataFrame.range(o1, newArgs, unitAware)
              i += 3
            } else {
              property = DataFrame.range(o1, args, unitAware)
            }

          } else if (o1.dtype & dt.MAP) {
            property = map.range(o1, args, unitAware)

          } else if (o1.dtype === dt.LABELEDMATRIX) {
            // A chained name, as in 𝐏["A1-0"].DC or 𝐏["A1-0"]["DC"], goes straight to one
            // element.
            const next = tokens[i + 1]
            const isChained = args.length === 1 && args[0].dtype === dt.STRING && next &&
              next.slice(0, 1) === '"' && tokens.length - i > 2 &&
              (tokens[i + 2] === "." || (tokens[i + 2] === "[]" && tokens[i + 3] === "1"))
            if (isChained) {
              const o3 = { value: next.slice(1, -1), unit: null, dtype: dt.STRING }
              property = LabeledMatrix.accessChain(o1, args[0], o3)
              i += tokens[i + 2] === "." ? 2 : 3
            } else {
              property = LabeledMatrix.access(o1, args)
            }

          } else if (o1.dtype === dt.STRING) {
            property = textRange(o1.value, args[0])

          } else if (o1.dtype === dt.MODULE) {
            if (numArgs === 1) {
              property = fromAssignment(o1.value[args[0].value], unitAware)
            } else {
              // Multiple assignment.
              property = { value: new Map(), unit: null, dtype: dt.TUPLE }
              for (let j = 0; j < args.length; j++) {
                const name = args[j].value
                property.value.set(name, fromAssignment(o1.value[name], unitAware))
              }
            }

          } else {
            // o1 is a matrix or a data frame
            const rowIndex = args[0]
            const colIndex = (numArgs === 2)
              ? args[1]
              : isVector(o1)
              ? null
              : { value: Rnl.zero, unit: allZeros, dtype: dt.RATIONAL }
            property = (o1.dtype & dt.DATAFRAME)
              ? DataFrame.range(o1, rowIndex, colIndex, unitAware)
              : Matrix.submatrix(o1, rowIndex, colIndex)
          }
          if (property.dtype === dt.ERROR) { return property }
          stack.push(Object.freeze(property))
          break
        }

        case ":": {
          // range separator.
          const end = stack.pop()
          const o1 = stack.pop()
          if (!(o1.dtype === dt.RATIONAL || o1.dtype === dt.RANGE)) {
            return errorOprnd("NAN_OP")
          }
          const range = Object.create(null)
          range.unit = null
          range.dtype = dt.RANGE
          const step = o1.dtype !== dt.RATIONAL
            ? o1.value[2]
            : end.value === "∞" || Rnl.lessThanOrEqualTo(o1.value, end.value)
            ? Rnl.one
            : Rnl.negate(Rnl.one)
          range.value = o1.dtype === dt.RATIONAL
            ? [o1.value, step, end.value]
            : [o1.value[0], o1.value[2], end.value];
          stack.push((Object.freeze(range)))
          break
        }

        case "normal":
        case "uniform":
        case "lognormal": {
          // eslint-disable-next-line no-unused-vars
          const high = stack.pop()
          // eslint-disable-next-line no-unused-vars
          const low = stack.pop()
          // low and high define a probablility distribution. They are the ends of a
          // uniform distribution or they mark the 90% confidence interval of (log)normal.
          // TODO: Implement probability distributions as a data type.
          break
        }

        case "!":
        case "‼":
        case "!!": {
          // TODO: "!!" and "¡"
          const o1 = stack.pop()
          if (!(o1.dtype & dt.RATIONAL)) { return errorOprnd("NAN_OP") }
          if (unitAware) {
            if (!unitsAreCompatible(o1.unit.expos, allZeros)) { return errorOprnd("FACT") }
          }
          const x = o1.value
          if (!Rnl.isInteger(x) || Rnl.isNegative(x)) { return errorOprnd("FACT") }
          const factorial = Object.create(null)
          factorial.unit = allZeros
          factorial.dtype = dt.RATIONAL
          factorial.value = tkn === "!"
            ? Operators.unary[shapeOf(o1)]["factorial"](x)
            : Operators.unary[shapeOf(o1)]["doubleFactorial"](x)
          if (factorial.value.dtype) { return factorial.value } // Error
          stack.push(Object.freeze(factorial))
          break
        }

        case "%": {
          // TODO: per thousand, ‰
          const o1 = stack.pop()
          if (!(o1.dtype & dt.RATIONAL)) { return errorOprnd("NAN_OP") }
          const percentage = Object.create(null)
          percentage.unit = o1.unit
          percentage.dtype = o1.dtype
          percentage.value = Operators.unary[shapeOf(o1)]["percent"](o1.value)
          if (percentage.value) { return percentage.value } // Error
          stack.push(Object.freeze(percentage))
          break
        }

        case "|":
        case "‖": {
            // Find |x| or ‖x‖
          const o1 = stack.pop()
          if (!((o1.dtype & dt.RATIONAL) || o1.dtype === dt.COMPLEX)) {
            return errorOprnd("NAN_OP")
          }
          const op = tkn === "|" ? "abs" : "norm"
          const abs = Object.create(null)
          abs.unit = o1.unit
          abs.dtype = dt.RATIONAL
          abs.value = Operators.unary[shapeOf(o1)][op](o1.value)
          if (abs.value.dtype && abs.value.dtype === dt.ERROR) { return abs.value }
          stack.push(Object.freeze(abs))
          break
        }

        case "labeledMatrixLiteral": {
          // (: "corner", "col1", "col2"; "row1", a, b :)
          const result = LabeledMatrix.fromLiteral(stack, Number(tokens[i + 1]),
            Number(tokens[i + 2]), tokens[i + 3])
          i += 3
          if (result.dtype === dt.ERROR) { return result }
          stack.push(result)
          break
        }

        case "rangeInMatrix":
          // The parser found a range used as a matrix element.
          return errorOprnd("RANGE_IN_MAT")

        case "matrix": {
          // matrix
          const numRows = Number(tokens[i + 1])
          const numCols = Number(tokens[i + 2])
          i += 2
          let result

          if (stack.length > 0 && stack[stack.length - 1].dtype === dt.RANGE) {
            // Input was [start:step:end]
            if (unitAware) { return errorOprnd("UNIT_IN_EL") }
            result = Matrix.operandFromRange(stack.pop().value)
          } else if (numRows === 1 && numCols > 1 &&
              stack.slice(-numCols).some(el => el.dtype & dt.COLUMNVECTOR)) {
            // Column vectors, side by side, as in (𝐚, 𝐛). Same as hcat(𝐚, 𝐛).
            const args = stack.splice(-numCols)
            if (!args.every(el => el.dtype & dt.COLUMNVECTOR)) {
              return errorOprnd("BAD_CONCAT")
            }
            result = concatenateAll(args, "hcat", vars, formats, unitAware)
          } else {
            result = Matrix.operandFromTokenStack(stack, numRows, numCols)
          }
          if (result.dtype === dt.ERROR) { return result }
          stack.push(Object.freeze(result))
          break
        }

        case "tuple": {
          const numItems = Number(tokens[i + 1])
          i += 1
          const oprnd = { value: [], unit: null, dtype: dt.TUPLE }
          for (let j = 0; j < numItems; j++) {
            oprnd.value.unshift(stack.pop())
          }
          stack.push(oprnd)
          break
        }

        case "startSvg":
          stack.push({
            value: draw.startSvg(formats.decimalFormat, formats.format),
            unit: null,
            dtype: dt.DRAWING
          })
          break

        case "beamDiagram": {
          const numArgs = Number(tokens[i + 1])
          i += 1
          let combinations = "service"
          if (numArgs === 2)  { combinations = stack.pop().value }
          const beam = stack.pop()
          if (!(beam.dtype & dt.MAP)) { return errorOprnd("BAD_TYPE", "beamDiagram") }
          const diagram = beamDiagram(beam.value.data, combinations)
          if (diagram.dtype && diagram.dtype === dt.ERROR) { return diagram }
          stack.push({ value: diagram, resultdisplay: diagram, unit: null, dtype: dt.DRAWING })
          break
        }

        case "abs":
        case "cos":
        case "sin":
        case "tan":
        case "acos":
        case "asin":
        case "atan":
        case "sec":
        case "csc":
        case "cot":
        case "asec":
        case "acsc":
        case "acot":
        case "exp":
        case "log":
        case "ln":
        case "log10":
        case "log2":
        case "cosh":
        case "sinh":
        case "tanh":
        case "sech":
        case "csch":
        case "coth":
        case "acosh":
        case "asinh":
        case "atanh":
        case "asech":
        case "acsch":
        case "acoth":
        case "gamma":
        case "Γ":
        case "lgamma":
        case "lfact":
        case "factorial":
        case "cosd":
        case "sind":
        case "tand":
        case "acosd":
        case "asind":
        case "atand":
        case "secd":
        case "cscd":
        case "cotd":
        case "asecd":
        case "acscd":
        case "acotd":
        case "real":
        case "imag":
        case "angle":
        case "conj":
        case "ceil":
        case "floor":
        case "Char":
        case "round":
        case "sqrt":
        case "sign": {
          // Functions with one real or complex argument.
          const arg = stack.pop()
          if (!((arg.dtype & dt.RATIONAL) || (arg.dtype & dt.COMPLEX))) {
            return errorOprnd("UNREAL", tkn)
          }

          const output = Object.create(null)
          const unit = Object.create(null)
          unit.expos = unitAware ? Functions.functionExpos(tkn, [arg]) : allZeros
          if (unit.expos.dtype && unit.expos.dtype === dt.ERROR) { return unit.expos }
          output.unit = tkn === "Char" ? null : Object.freeze(unit)

          const shape = (arg.dtype & dt.RATIONAL) ? "scalar" : "complex"
          const value = isVector(arg)
            ? arg.value.map(e => Functions.unary[shape][tkn](e))
            : isMatrix(arg)
            ? arg.value.map(row => row.map(e => Functions.unary[shape][tkn](e)))
            : Functions.unary[shape][tkn](arg.value)
          if (value.dtype && value.dtype === dt.ERROR) { return value }
          output.value = Object.freeze(value)

          output.dtype = tkn === "Char"
            ? arg.dtype - dt.RATIONAL + dt.STRING
            : (arg.dtype & dt.COMPLEX) && arfn.includes(tkn)
            ? arg.dtype - dt.COMPLEX + dt.RATIONAL
            : arg.dtype

          stack.push(Object.freeze(output))
          break
        }

        case "logn":
        case "atan2":
        case "gcd":
        case "rms":
        case "binomial":
        case "ones":
        case "zeros":
        case "mod":
        case "rem": {
          // Functions with two real arguments.
          const args = []
          args.push(stack.pop())
          args.unshift(stack.pop())
          if (!(args[0].dtype & dt.RATIONAL)) { return errorOprnd("") }

          const output = Object.create(null)
          const unit = Object.create(null)
          unit.expos = unitAware ? Functions.functionExpos(tkn, args) : allZeros
          if (unit.expos.dtype === dt.ERROR) { return unit.expos }
          output.unit = Object.freeze(unit)
          if ((tkn === "mod" || tkn === "rem") && containsZero(args[1])) {
            return errorOprnd("DIV")
          }

          const [value, dtype] = multivarFunction("binary", tkn, args)
          if (dtype === dt.ERROR) { return value }
          output.value = Object.freeze(value)
          output.dtype = dtype
          stack.push(Object.freeze(output))
          break
        }

        case "hypot": {
          const numArgs = Number(tokens[i + 1])
          i += 1

          const args = [];
          args.push(stack.pop())
          if (!(args[0].dtype & dt.RATIONAL)) { return errorOprnd("") }
          /* eslint-disable no-useless-assignment */
          let expos = null
          let dtype = 0
          /* eslint-enable no-useless-assignment */
          for (let j = 0; j < numArgs - 1; j++) {
            args.push(stack.pop())
            if (!(args[1].dtype & dt.RATIONAL)) { return errorOprnd("") }
            expos = unitAware ? Functions.functionExpos("hypot", args) : allZeros
            const [value, localDtype] = multivarFunction("binary", "hypot", args)
            if (localDtype === dt.ERROR) { return value }
            dtype = localDtype
            args.pop()
            args.pop()
            args.push({ value, unit: { expos }, dtype })
          }
          const output = Object.freeze(args[0])
          stack.push(output)
          break

        }

        case "today":
        case "savedate" : {
          if (tkn === "savedate" && !vars["@savedate"]) {
            return errorOprnd("UNSAVED")
          }
          const oprnd = { unit: { expos: [0, 0, 1, 0, 0, 0, 0, 0] }, dtype: dt.DATE }
          const numSeconds = tkn === "today"
            ? dateInSecondsFromToday()
            : dateInSecondsFromIsoString("'" + vars["@savedate"] + "'")
          oprnd.value = Rnl.fromNumber(numSeconds)
          stack.push(oprnd)
          break
        }

        case "Int": {
          const arg = stack.pop()
          const output = Object.create(null)
          output.unit = { expos: allZeros }
          if (!(arg.dtype & dt.BOOLEAN)) { return errorOprnd("LOGIC", "Int") }
          output.value = isVector(arg)
            ? arg.value.map(e => Rnl.fromNumber(Number(e)))
            : isMatrix(arg)
            ? arg.value.map(row => row.map(e => Rnl.fromNumber(Number(e))))
            : Rnl.fromNumber(Number(arg.value))
          output.dtype = arg.dtype - dt.BOOLEAN + dt.RATIONAL
          stack.push(Object.freeze(output))
          break
        }

        case "number": {
          const arg = stack.pop()
          const output = Object.create(null)
          output.unit = { expos: allZeros }
          if (!(arg.dtype & dt.STRING)) { return errorOprnd("STRING") }
          output.value = isVector(arg)
            ? arg.value.map(e => Rnl.fromString(e))
            : isMatrix(arg)
            ? arg.value.map(row => row.map(e => Rnl.fromString(e)))
            : Rnl.fromString(arg.value)
          output.dtype = arg.dtype - dt.STRING + dt.RATIONAL
          stack.push(Object.freeze(output))
          break
        }

        case "findmax": {
          const arg = stack.pop()
          let max = arg.value[0];
          let index = 1
          if (!(isVector(arg) && (arg.dtype & dt.RATIONAL))) {
            return errorOprnd("NOT_VECTOR", "findmax")
          }
          for (let i = 1; i < arg.value.length; i++) {
            if (Rnl.greaterThan(arg.value[i], max)) {
              max = arg.value[i];
              index = Rnl.fromNumber(i + 1)
            }
          }
          const tuple = { value: new Map(), unit: null, dtype: dt.TUPLE }
          tuple.value.set("max", { value: max, unit: allZeros, dtype: dt.RATIONAL })
          tuple.value.set("index", { value: index, unit: allZeros, dtype: dt.RATIONAL })
          stack.push(tuple)
          break
        }

        case "findfirst": {
          const numArgs = Number(tokens[i + 1])
          i += 1
          const args = []
          args.push(stack.pop())
          if (numArgs === 2) {args.unshift(stack.pop()) }
          const isString = numArgs === 2 && (args[1].dtype & dt.STRING)
          const output = Object.create(null)
          output.unit = { expos: allZeros }
          output.value = isString && isVector(args[1])
            ? args[1].value.map(e => findfirst(args[0], e))
            : isString && isMatrix(args[1])
            ? args[1].value.map(row => row.map(e => findfirst(args[0], e)))
            : isString
            ? findfirst(args[0], args[1])
            : numArgs === 1
            ? Matrix.findfirst(true, args[0])
            : isVector(args[1])
            ? Matrix.findfirst(args[0].value, args[1])
            : errorOprnd("ERR_FUNC", "Error. Did not understand arguments")
          if (isString) {
            output.dtype = args[1].dtype - dt.STRING + dt.RATIONAL
          } else {
            output.dtype = dt.RATIONAL
          }
          stack.push(Object.freeze(output))
          break
        }

        case "roundn":
        case "string": {
          // Round a numeric value.
          const spec = stack.pop()
          const num = stack.pop()
          if (!(num.dtype & dt.RATIONAL)) { return errorOprnd("") }
          if (!(spec.dtype & dt.STRING)) { return errorOprnd("") }
          if (!/(?:[fr])\d+/.test(spec.value)) { return errorOprnd("") }
          let funcName = ""
          const output = Object.create(null)
          if (tkn === "string") {
            funcName = spec.value.charAt() === "f" ? "stringFixed" : "stringSignificant"
            output.unit = null
            output.dtype = num.dtype - dt.RATIONAL + dt.STRING
          } else {
            funcName = spec.value.charAt() === "f" ? "roundFixed" : "roundSignificant"
            output.unit = num.unit
            output.dtype = num.dtype
          }
          const n = Number(spec.value.slice(1))
          const value = isVector(num)
            ? num.value.map(e => Functions.binary[funcName]([e, n]))
            : isMatrix(num)
            ? num.value.map(row => row.map(e => Functions.binary[funcName]([e, n])))
            : Functions.binary[funcName]([num.value, n])
          if (value.dtype && value.dtype === dt.ERROR) { return value }
          output.value = Object.freeze(value)
          if (num.name) { output.name = num.name }
          stack.push(Object.freeze(output))
          break
        }

        case "dataframe":
        case "max":
        case "min":
        case "sum":
        case "product":
        case "range":
        case "mean":
        case "median":
        case "variance":
        case "stddev":
        case "accumulate": {
          // Functions that reduce multiple arguments to one result.
          // TODO: unit-aware reducing functions.
          const numArgs = Number(tokens[i + 1])
          i += 1
          const args = []
          for (let j = 0; j < numArgs; j++) {
            const datum = stack.pop()
            if (tkn !== "dataframe" && !(datum.dtype & dt.RATIONAL)) {
              return errorOprnd("NANARG", tkn)
            }
            args.unshift(datum)
          }

          if (tkn === "dataframe") {
            const df = DataFrame.dataFrameFromVectors(args, vars.format.value)
            if (df.dtype && df.dtype === dt.ERROR) { return df }
            stack.push(df)
            break
          }

          const output = Object.create(null)
          const unit = Object.create(null)
          unit.expos = unitAware ? Functions.functionExpos(tkn, args) : allZeros
          if (unit.dtype && unit.dtype === dt.ERROR) { return errorOprnd("") }
          output.unit = Object.freeze(unit)

          const [value, dtype] = multivarFunction("reduce", tkn, args)
          if (dtype === dt.ERROR) { return value }
          output.value = Object.freeze(value)
          output.dtype = dtype
          stack.push(Object.freeze(output))
          break
        }

        case "spreadsheetSum": {
          const arg = stack.pop()
          const spreadsheet = stack.pop()
          stack.push(spreadsheetSum(spreadsheet, arg.value, unitAware))
          break
        }

        case "rand": {
          const numArgs = Number(tokens[i + 1])
          i += 1
          if (numArgs === 0) {
            const value = Rnl.fromNumber(Math.random())
            stack.push({ value, unit: allZeros, dtype: dt.RATIONAL })
          } else if (numArgs === 1) {
            const n = Rnl.toNumber(stack.pop().value)
            if (!Number.isInteger(n)) { return errorOprnd("INT_ARG", "rand") }
            const value = new Array(n).fill(0)
              .map(e => Rnl.fromNumber(Math.random()))
            stack.push({ value, unit: allZeros, dtype: dt.RATIONAL + dt.COLUMNVECTOR })
          } else if (numArgs === 2) {
            const n = Rnl.toNumber(stack.pop().value)
            if (!Number.isInteger(n)) { return errorOprnd("INT_ARG", "rand") }
            const m = Rnl.toNumber(stack.pop().value)
            if (!Number.isInteger(m)) { return errorOprnd("INT_ARG", "rand") }
            let value = new Array(m).fill(new Array(n).fill(0))
            value = value.map(row => row.map(e => Rnl.fromNumber(Math.random())))
            stack.push({ value, unit: allZeros, dtype: dt.RATIONAL + dt.MATRIX })
          } else {
            return errorOprnd("BAD_ARGS", "rand")
          }
          break
        }

        case "isnan": {
          // Usually handled at isnanMarker, above. This handles any other case.
          const oprnd = stack.pop()
          const output = Object.create(null)
          output.value = isNotANumber(oprnd)
          output.unit = null
          output.dtype = dt.BOOLEAN
          stack.push(Object.freeze(output))
          break
        }

        case "length": {
          const arg = stack.pop()
          const value = arg.value
          const length = isVector(arg)
            ? value.length
            : (arg.dtype & dt.MATRIX)
            ? value.length * value[0].length
            : (arg.dtype === dt.STRING)
            ? Array.from(value).length
            : (arg.dtype & dt.MAP)
            // The number of data values. A column of row names does not count.
            ? (value.data.length - (value.rowMap ? 1 : 0)) * value.data[0].length
            : 0
          const output = Object.create(null)
          output.value = Object.freeze(Rnl.fromNumber(length))
          output.unit = Object.create(null)
          output.unit.expos = allZeros
          output.dtype = dt.RATIONAL
          stack.push(Object.freeze(output))
          break
        }

        case "count": {
          const pattern = stack.pop()
          const str = stack.pop()
          if (pattern.dtype !== dt.STRING || str.dtype !== dt.STRING) {
            return errorOprnd("COUNT")
          }
          const output = Object.create(null)
          output.value = Object.freeze(
            Rnl.fromNumber(str.value.split(pattern.value).length - 1)
          )
          output.unit = Object.create(null)
          output.unit.expos = allZeros
          output.dtype = dt.RATIONAL
          stack.push(Object.freeze(output))
          break
        }

        case "lerp": {
          // linear interpolation function
          const args = new Array(3)
          args[2] = stack.pop()
          args[1] = stack.pop()
          args[0] = stack.pop()
          const result = Functions.lerp(args, unitAware)
          if (result.dtype === dt.ERROR) { return result }
          stack.push(result)
          break
        }

        case "matrix2table": {
          const numArgs = Number(tokens[i + 1])
          i += 1
          const rowNames = numArgs === 3 ? stack.pop().value : [];
          const colNames = stack.pop().value
          const matrix = stack.pop()
          const result = DataFrame.matrix2table(matrix, colNames, rowNames)
          if (result.dtype === dt.ERROR) { return result }
          stack.push(result)
          break
        }

        case "transpose":
          stack.push(Matrix.transpose(stack.pop()))
          break

        case "trace":
          stack.push(Matrix.trace(stack.pop()))
          break

        case "fetch":
          // fetch() is handled in updateCalculations.js.
          // It's easier from there to coordinate an async function with ProseMirror.
          // So if control flow get here, we have an error.
          return errorOprnd("FETCH")

        case "function": {
          // User defined function.
          const functionName = tokens[i + 1]
          const numArgs = Number(tokens[i + 2])
          i += 2
          const args = new Array(numArgs)
          for (let j = numArgs - 1; j >= 0; j--) {
            args[j] = stack.pop()
          }
          let oprnd
          if (vars.svg && (functionName === "plot" || (draw.functions[functionName]))) {
            if (functionName === "plot") {
              args.splice(1, 0, formats.decimalFormat)
              oprnd = plot(...args)
            } else if (functionName === "path") {
              oprnd = draw.functions[functionName](args[0], args.slice(1))
            } else {
              oprnd = draw.functions[functionName](...args)
            }
          } else if (nextToken(tokens, i) === ".") {
            // Function from a module
            let lib = stack.pop().value         // remote module
            if (lib.value) { lib = lib.value }  // local module
            const udf = lib[functionName]
            if (udf === undefined) { return errorOprnd("F_NAME", functionName) }
            if (udf.dtype === dt.ERROR) { return udf }
            oprnd = evalCustomFunction(udf, args, formats, unitAware, lib)
            i += 1
          } else if (lib && lib[functionName]) {
            // A module, "lib", was passed to this instance of evalRpn().
            const udf = lib[functionName]
            oprnd = evalCustomFunction(udf, args, formats, unitAware, lib)
          } else if (vars[functionName] && vars[functionName].dtype === dt.MODULE) {
            // User-defined function from a calculation node.
            const udf = vars[functionName]["value"]
            oprnd = evalCustomFunction(udf, args, formats, unitAware)
          } else {
            return errorOprnd("BAD_FUN_NM", functionName)
          }
          if (oprnd.dtype === dt.ERROR) { return oprnd }
          stack.push(oprnd)
          break
        }

        case "=":
        case "==":
        case "⩵":
        case "<":
        case ">":
        case "<=":
        case "≤":
        case ">=":
        case "≥":
        case "≠":
        case "!=":
        case "∈":
        case "in":
        case "∉":
        case "!in":
        case "∋":
        case "∌":
        case "⊂":
        case "⊄":
        case "⊃":
        case "⊅": {
          const o2 = stack.pop()
          const o1 = stack.pop()
          if (unitAware &&
            !((o1.dtype & dt.STRING) || (o2.dtype & dt.STRING) ||
               o1.dtype === dt.NULL || o2.dtype === dt.NULL)) {
            if (!unitsAreCompatible(o1.unit.expos, o2.unit.expos)) {
              return errorOprnd("UNIT_COMP")
            }
          }
          const bool = Object.create(null)
          bool.unit = null
          const prevValue = (o1.dtype === dt.BOOLEANFROMCOMPARISON) ? oPrev.value : undefined

          if (setComparisons.includes(tkn)) {
            bool.value = compare(tkn, o1.value, o2.value, prevValue)
            bool.dtype = o1.dtype + dt.BOOLEANFROMCOMPARISON
          } else {
            const [shape1, shape2, _] = binaryShapesOf(o1, o2)
            bool.value = Operators.relations[shape1][shape2].relate(tkn, o1.value,
              o2.value, prevValue)
            bool.dtype = Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, tkn)
                         + dt.BOOLEANFROMCOMPARISON
          }
          if (bool.value.dtype && bool.value.dtype === dt.ERROR) { return bool.value }
          if (bool.dtype & dt.RATIONAL) { bool.dtype -= dt.RATIONAL }
          if (bool.dtype & dt.COMPLEX) { bool.dtype -= dt.COMPLEX }
          if (bool.dtype & dt.STRING) { bool.dtype -= dt.STRING }
          oPrev = o2
          stack.push(Object.freeze(bool))
          break
        }

        case "and":
        case "&&":
        case "or":
        case "||":
        case "∧":
        case "∨":
        case "⊻": {
          const o2 = stack.pop()
          const o1 = stack.pop()
          if (!(o1.dtype & dt.BOOLEAN) || !(o2.dtype & dt.BOOLEAN)) {
            return errorOprnd("LOGIC", tokens[i])
          }
          const op = { "and": "and", "&&": "and", "or": "or", "∧": "and",
            "||": "or", "∨": "or", "⊻": "xor" }[tkn]
          const [shape1, shape2, _] = binaryShapesOf(o1, o2)

          const bool = Object.create(null)
          bool.unit = null
          bool.value = Operators.binary[shape1][shape2][op](o1.value, o2.value)
          if (bool.value.dtype && bool.value.dtype === dt.ERROR) { return bool.value }

          bool.dtype = Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, tkn)
          stack.push(Object.freeze(bool))
          break
        }

        case "not":
        case "¬": {
          const o1 = stack.pop()
          if (!(o1.dtype & dt.BOOLEAN)) { return errorOprnd("LOGIC", tkn) }
          const bool = Object.create(null)
          bool.unit = null
          bool.value = Operators.unary[shapeOf(o1)]["not"](o1.value)
          if (bool.value.dtype && bool.value.dtype === dt.ERROR) { return bool.value }
          bool.dtype = dt.BOOLEAN
          stack.push(Object.freeze(bool))
          break
        }

        case "cases": {
          // A multi-line cases expression. Hurmet's ternary expression.
          const numArgs = Number(tokens[i + 1])
          i += 1
          // We evaluate cases expressions lazily. Pop the conditions into an array.
          const conditions = new Array(numArgs)
          for (let j = numArgs - 1; j >= 0; j--) {
            conditions[j] = stack.pop()
          }
          // Check each condition.
          // When we reach the first true condition, evaluate the corresponding expression.
          for (let j = 0; j < numArgs; j++) {
            if ((conditions[j].dtype & dt.BOOLEAN) === 0) {
              return errorOprnd("LOGIC", "if")
            }
            const val = Operators.condition[shapeOf(conditions[j])](conditions[j].value)
            if (val) {
              const rpnLocal = tokens[i + j + 1].replace(/§/g, "\u00A0")
              const oprnd = evalRpn(rpnLocal, vars, formats, unitAware, lib)
              if (oprnd.dtype === dt.ERROR) { return oprnd }
              stack.push(oprnd)
              break
            }
          }
          i += numArgs  // Discard the unused expressions
          break
        }

        case "applyUnit": {
          // Pop a magnitude off the stack and apply a unit.
          // This happens where a user writes a QUANTITY literal.
          if (!unitAware) { return errorOprnd("UNIT_AWARE", tokens[i + 1]) }
          // A unit after a labeled matrix, as in (: … :) 'kips', applies to its data.
          const magnitude = stack.pop()
          const labels = magnitude.dtype === dt.LABELEDMATRIX ? magnitude.value : null
          const o1 = labels ? LabeledMatrix.unwrap(magnitude) : magnitude
          if (!(o1.dtype & dt.RATIONAL)) { return errorOprnd("QUANT_NUM") }
          const unitName = tokens[i + 1]
          i += 1
          const output = Object.create(null)
          output.unit = Object.create(null)
          output.dtype = o1.dtype
          if (!unitAware) {
            output.value = o1.value
            if (o1.dtype & dt.MAP) {
              output.unit = unitFromUnitName(unitName)
            } else {
              output.unit.name = unitName
            }
          } else {
            // Convert the magnitude to base units.
            const unit = unitFromUnitName(unitName)
            if (unit.dtype && unit.dtype === dt.ERROR) { return unit }
            if (isMatrix(o1)) {
              output.unit.expos = o1.unit.expos.map((e, j) => e + unit.expos[j])
              output.value = Matrix.convertToBaseUnits(o1, unit.gauge, unit.factor)
            } else if (o1.dtype & dt.MAP) {
              output.unit = unit
              output.value = o1.value
              output.value.data = map.convertToBaseUnits(
                o1.value.data,
                unit.gauge,
                unit.factor
              )
            } else {
              output.unit.expos = o1.unit.expos.map((e, j) => e + unit.expos[j])
              output.value = Rnl.multiply(Rnl.add(o1.value, unit.gauge), unit.factor)
            }
          }
          stack.push(labels
            ? LabeledMatrix.rewrap(Object.freeze(output), labels)
            : Object.freeze(output))
          break
        }

        case "rem%": {
          const o2 = stack.pop()
          const o1 = stack.pop()
          if (!((o1.dtype & dt.RATIONAL) & (o2.dtype & dt.RATIONAL))) {
            return errorOprnd("NAN_OP")
          }
          const [shape1, shape2, _] = binaryShapesOf(o1, o2)
          const mod = Object.create(null)
          mod.unit = Object.create(null)
          mod.unit.expos = allZeros
          mod.value = Operators.binary[shape1][shape2]["rem"](o1.value, o2.value)
          if (mod.value.dtype && mod.value.dtype === dt.ERROR) { return mod.value }
          mod.dtype = Operators.dtype[shape1][shape2](o1.dtype, o2.dtype, tkn)
          stack.push(Object.freeze(mod))
          break
        }

        case "⎾⏋":
        case "⎿⏌": {
          // ceiling or floor
          const o1 = stack.pop()
          if (!(o1.dtype & dt.RATIONAL)) { return errorOprnd("NAN_OP") }
          if (unitAware) {
            if (!unitsAreCompatible(o1.unit.expos, allZeros)) {
              // TODO: Write an error message.
              { return errorOprnd("") }
            }
          }
          const op = tkn === "⎾⏋" ? "ceil" : "floor"
          const output = Object.create(null)
          output.value = Operators.unary[shapeOf(o1)][op](o1.value)
          if (output.value.dtype && output.value.dtype === dt.ERROR) { return output.value }
          output.unit = o1.unit
          output.dtype = o1.dtype
          stack.push(Object.freeze(output))
          break
        }

        case "()": {
          // binomial
          const args = []
          args.unshift(stack.pop())
          args.unshift(stack.pop())
          if (unitAware) {
            if (!unitsAreCompatible(args[0].unit.expos, allZeros) ||
              !unitsAreCompatible(args[1].unit.expos, allZeros)) {
              return errorOprnd("BINOM")
            }
          }
          const binom = Object.create(null)
          binom.unit = Object.create(null)
          binom.unit.expos = allZeros
          const [value, dtype] = multivarFunction("binary", "binomial", args)
          binom.value = value
          binom.dtype = dtype
          stack.push(Object.freeze(binom))
          break
        }

        case "→": {
          // Anonymous function, e.g., x → cos x
          const rpnLocal = stack.pop().value.replace(/§/g, "\xa0")
          const parameter = stack.pop().value
          stack.push({
            dtype: dt.MODULE,
            unit: null,
            value: {
              parameters: [ { name: parameter }],
              statements: [{ rpn: rpnLocal, stype: "return" }]
            } })
          break
        }

        case "∑": {
          const rpnLocal = stack.pop().value.replace(/§/g, "\xa0")
          const endOfRange = stack.pop().value
          let index = stack.pop().value
          const parameter = stack.pop().value
          let sum = Rnl.zero
          while (Rnl.lessThanOrEqualTo(index, endOfRange)) {
            vars[parameter] = { value: index, unit: allZeros, dtype: dt.RATIONAL }
            const localResult = evalRpn(rpnLocal, vars, formats, false)
            sum = Rnl.add(sum, localResult.value)
            index = Rnl.add(index, Rnl.one)
          }
          delete vars[parameter]
          stack.push({ value: sum, unit: allZeros, dtype: dt.RATIONAL })
          break
        }

        case "throw":
          return { value: stack.pop().value, unit: null, dtype: dt.ERROR }

        case "\\blue":
        case "\\gray":
        case "\\green":
        case "\\orange":
        case "\\pink":
        case "\\purple":
        case "\\red": {
          const color = clone(stack.pop())
          if (color.dtype === dt.STRING) { color.unit = tkn.slice(1) }
          stack.push(color)
          break
        }

        default:
          // TODO: Write an error message
      }

      if (labels) {
        // Restore the labels to the result of an element-wise operation.
        stack.push(LabeledMatrix.rewrap(stack.pop(), labels))
      }
    }
  } // next i

  const oprnd = stack.pop()
  if (stack.length > 0) {
    return errorOprnd("ERROR")
  }

  return oprnd
}

const plot = (svg, formats, fun, numPoints, xMin, xMax) => {
  // Plot a function.
  // To avoid a circular reference, this function has to be here instead of in draw.js.
  const attrs = svg.value.temp
  numPoints = (numPoints == null) ? Rnl.fromNumber(250) : numPoints.value
  const min = (xMin == null) ? Rnl.fromNumber(attrs.xmin) : xMin.value
  const max = (xMax == null) ? Rnl.fromNumber(attrs.xmax) : xMax.value
  // Vectorize the evaluation. Start by finding a vector of the input.
  const step = Rnl.divide(Rnl.subtract(max, min), numPoints)
  const vector = Matrix.operandFromRange([min, step, max])
  // Transpose the row vector into a column vector.
  const arg = { value: vector.value, unit: null, dtype: dt.COLUMNVECTOR + dt.RATIONAL }
  // Run the function on the vector.
  let funResult
  let pathValue
  if (fun.value.dtype && fun.value.dtype === dt.MODULE) {
    funResult = evalCustomFunction(fun.value, [arg], formats, false)
    pathValue = arg.value.map((e, i) => [e, funResult.value[i]])
  } else if (fun.dtype === dt.STRING) {
    if (/§matrix§1§2$/.test(fun.value)) {
      arg.name = "t"
      pathValue = evalRpn(fun.value.replace(/§/g, "\xa0"), { t: arg }, formats, false).value
    } else {
      arg.name = "x"
      funResult = evalRpn(fun.value.replace(/§/g, "\xa0"), { x: arg }, formats, false)
      pathValue = arg.value.map((e, i) => [e, funResult.value[i]])
    }
  } else {
    //TODO: error message.
  }
  const path = { value: pathValue, unit: null, dtype: dt.MATRIX + dt.RATIONAL }
  return draw.functions.path(svg, [path])
}

const elementFromIterable = (iterable, index, step) => {
  // A helper function. This is called by `for` loops in evalCustomFunction()
  let value
  let nextIndex = Rnl.increment(index)
  const i = Rnl.toNumber(index)
  // eslint-disable-next-line no-useless-assignment
  let dtype = 0
  if (iterable.dtype === dt.RANGE) {
    value = index
    nextIndex = Rnl.add(index, step)
    dtype = dt.RATIONAL
  } else if (iterable.dtype === dt.STRING) {
    if (iterable.value.slice(i - 1, i) === "\uD835") {
      value = "\uD835" + iterable.value.slice(i + 1, i + 2)
      nextIndex = Rnl.add(index, 1)
    } else {
      value = iterable.value.slice(i, i + 1)
    }
    dtype = dt.STRING
  } else {
    value = iterable.value[i];
    dtype = (iterable.dtype & dt.STRING)
      ? dt.STRING
      : (iterable.dtype & dt.ROWVECTOR)
      ? iterable.dtype - dt.ROWVECTOR
      : (iterable.dtype & dt.COLUMNVECTOR)
      ? iterable.dtype - dt.COLUMNVECTOR
      : iterable.dtype - dt.MATRIX
  }
  const oprnd = { value: value, unit: iterable.unit, dtype: dtype }
  return [oprnd, nextIndex]
}

const loopTypes = ["while", "for"];

const evalCustomFunction = (udf, args, formats, isUnitAware, lib) => {
  // UDF stands for "user-defined function"
  // lib is short for library. If not omitted, it contains a module with more functions.

  if (udf.dtype === dt.ERROR) {
    return udf
  }

  // Populate the function parameters.
  if (args.length > udf.parameters.length) { return errorOprnd("NUMARGS", udf.name) }
  const vars = Object.create(null)
  for (let i = 0; i < args.length; i++) {
    vars[udf.parameters[i].name] = args[i]
  }
  if (udf.parameters.length > args.length) {
    for (let i = args.length; i < udf.parameters.length; i++) {
      vars[udf.parameters[i].name] = udf.parameters[i].default
    }
  }
  if (udf.dtype === dt.DRAWING) {
    vars["svg"] = {
      value: draw.startSvg(formats.decimalFormat, formats.format),
      unit: null,
      dtype: dt.DRAWING
    }
  }

  // Execute the function statements.
  // There will be nested flow of control, of course. So we'll create a
  // "control" stack. The topmost element contains info about the control
  // that applies to the current nesting level.
  const control = [{ type: "if", condition: true, endOfBlock: udf.statements.length - 1 }]
  for (let i = 0; i < udf.statements.length; i++) {
    const statement = udf.statements[i]
    const stype = statement.stype
    const level = control.length - 1
    switch (stype) {
      case "statement": {
        if (control[level].condition) {
          const result = evalRpn(statement.rpn, vars, formats, isUnitAware, lib)
          if (result.dtype === dt.ERROR) {
            // eslint-disable-next-line no-console
            console.log(statement.rpn)
            return result
          }
          if (statement.name) {
            statement.resultdisplay = isUnitAware ? "!!" : "!"
            const [stmt, _] = conditionResult(statement, result, isUnitAware)
            insertOneHurmetVar(vars, stmt, null, formats)
          }
        }
        break
      }

      case "if": {
        if (control[level].condition) {
          const result = evalRpn(statement.rpn, vars, formats, isUnitAware, lib)
          if (result.dtype === dt.ERROR) { return result }
          const val = Operators.condition[shapeOf(result)](result.value)
          control.push({
            type: "if",
            condition: val,
            endOfBlock: statement.endOfBlock
          })
        } else {
          // Skip this block
          i = statement.endOfBlock
        }
        break
      }

      case "elseif": {
        if (control[level].type === "if" && control[level].condition) {
          i = control[level].endOfBlock
          control.pop()
        } else {
          const result = evalRpn(statement.rpn, vars, formats, isUnitAware, lib)
          if (result.dtype === dt.ERROR) { return result }
          const val = Operators.condition[shapeOf(result)](result.value)
          control[control.length - 1].condition = val
        }
        break
      }

      case "else":
        if (control[level].type === "if" && control[level].condition) {
          i = control[level].endOfBlock
          control.pop()
        } else {
          control[level].condition = true
        }
        break

      case "while": {
        if (control[level].condition) {
          const cntrl = {
            type: "while",
            startStatement: i,
            rpn: statement.rpn,
            endOfBlock: statement.endOfBlock
          }
          const result = evalRpn(statement.rpn, vars, formats, isUnitAware, lib)
          if (result.dtype === dt.ERROR) { return result }
          const val = Operators.condition[shapeOf(result)](result.value)
          cntrl.condition = val
          if (cntrl.condition === true) {
            control.push(cntrl)
          } else {
            i = statement.endOfBlock
          }
        } else {
          i = statement.endOfBlock
        }
        break
      }

      case "for": {
        if (control[level].condition) {
          const ctrl = {
            type: "for",
            condition: true,
            startStatement: i,
            endOfBlock: statement.endOfBlock
          }
          const tokens = statement.rpn.split("\u00A0")
          ctrl.dummyVariable = tokens.shift().slice(1)
          const iterable = evalRpn(tokens.join("\u00A0"), vars,
                                   formats, isUnitAware, lib)
          ctrl.index = (iterable.dtype & dt.RANGE) ? iterable.value[0] : Rnl.fromNumber(0)
          ctrl.step = (iterable.dtype & dt.RANGE) ? iterable.value[1] : Rnl.fromNumber(1)
          ctrl.endIndex = (iterable.dtype & dt.RANGE)
            ? iterable.value[2]
            : Rnl.fromNumber(iterable.value.length - 1)
          const [oprnd, nextIndex] = elementFromIterable(iterable, ctrl.index, ctrl.step)
          ctrl.nextIndex = nextIndex
          ctrl.iterable = iterable
          control.push(ctrl)
          vars[ctrl.dummyVariable] = oprnd
        } else {
          i = statement.endOfBlock
        }
        break
      }

      case "break": {
        if (control[level].condition) {
          // Find the enclosing loop and pop out of it.
          for (let j = control.length - 1; j > 0; j--) {
            if (loopTypes.includes(control[j].type) || j === 0) {
              i = control[j].endOfBlock
              control.pop()
              break
            } else {
              control.pop()
            }
          }
        }
        break
      }

      case "end": {
        // end of code block
        if (control[level].type === "if" && i >= control[level].endOfBlock) {
          control.pop()
        } else if (control[level].type === "if" && control[level].condition) {
          // Jump ahead to end of if block
          if (i < control[level].endOfBlock) { i = control[level].endOfBlock }
          control.pop()
        } else if (control[level].type === "while") {
          const result = evalRpn(control[level].rpn, vars, formats, isUnitAware, lib)
          if (result.dtype === dt.ERROR) { return result }
          control[level].condition = result.value
          if (control[level].condition) {
            i = control[level].startStatement
          } else {
            control.pop()
          }
        } else if (control[level].type === "for") {
          control[level].index = control[level].nextIndex
          const proceed = Rnl.isRational(control[level].index)
            && Rnl.isPositive(control[level].step)
            ? Rnl.lessThanOrEqualTo(control[level].index, control[level].endIndex)
            : Rnl.isRational(control[level].index)
            ? Rnl.greaterThanOrEqualTo(control[level].index, control[level].endIndex)
            : control[level].index <= control[level].endIndex
          if (proceed) {
            const [oprnd, nextIndex] = elementFromIterable(
              control[level].iterable,
              control[level].index, control[level].step
            )
            vars[control[level].dummyVariable] = oprnd
            control[level].nextIndex = nextIndex
            i = control[level].startStatement
          } else {
            control.pop()
          }
        }
        break
      }

      case "return":
        if (control[level].condition) {
          if (statement.rpn) {
            const result = evalRpn(statement.rpn, vars, formats, isUnitAware, lib)
            return result
          } else {
            return { value: Rnl.zero, unit: allZeros, dtype: dt.RATIONAL }
          }
        }
        break

      case "print":
        if (control[level].condition) {
          if (statement.rpn) {
            const result = evalRpn(statement.rpn, vars, formats, isUnitAware, lib)
            if (result.dtype === dt.ERROR) { return result }
            const msg = result.dtype === dt.RATIONAL
              ? Rnl.toNumber(result.value)
              : result.dtype === dt.STRING || result.dtype === dt.BOOLEAN
              ? result.value
              : isVector(result) && (result.dtype & dt.RATIONAL)
              ? result.value.map(e => Rnl.toNumber(e))
              : result.dtype === dt.MATRIX + dt.RATIONAL
              ? result.value.map(row => row.map(e => Rnl.toNumber(e)))
              : result.value
            // eslint-disable-next-line no-console
            console.log(msg)
          }
        }
        break

      case "throw":
        if (control[level].condition) {
          if (statement.rpn) {
            const result = evalRpn(statement.rpn, vars, formats, isUnitAware, lib)
            return { value: result.value, unit: null, dtype: dt.ERROR }
          } else {
            return { value: statement.rpn, unit: null, dtype: dt.ERROR }
          }
        }
        break

      default:
        // TODO: Error message.
    }
  }
}

const errorResult = (stmt, result) => {
  stmt.value = null
  // Wrap the message in a \mathord so that browsers will put
  // operator spacing on the previous = sign.
  stmt.resultDisplay = "\\textcolor{firebrick}{\\text{" +
                        result.value.replace(/%/g, "\\%") + "}}"
  stmt.altResultDisplay = result.value
  stmt.error = true
  stmt.dtype = dt.ERROR
  if (stmt.resulttemplate.indexOf("!") === -1) {
    // Write the error message into the saved Markdown, between 〔…〕, unquoted.
    writeSavedResult(stmt, result.value)
  }
  if (stmt.resulttemplate.indexOf("!") > -1) {
    stmt.tex += "= " + stmt.resultDisplay
    stmt.alt += result.value
  } else if (stmt.resulttemplate.indexOf("@") > -1) {
    stmt.tex = stmt.resulttemplate.replace(/@@?/, stmt.resultDisplay)
    stmt.alt = stmt.altresulttemplate.replace(/@@?/, stmt.altResultDisplay)
  } else {
    stmt.tex = stmt.tex.replace(/[?%] *[?%]|[?%]/, stmt.resultDisplay)
    stmt.alt = stmt.alt.replace(/[?%] *[?%]|[?%]/, stmt.altResultDisplay)
  }
  return [stmt, result]
}

const spreadsheetSum = (sheet, index, unitAware) => {
  let sum = Rnl.zero
  if (/^[A-Z]$/.test(index)) {
    // Sum a column
    const L = sheet.numRows - 1 // Do not include the top row.
    for (let i = 1; i <= L - 1; i++) {
      const cellOprnd = fromAssignment(sheet.value[index + String(i)], unitAware)
      if (cellOprnd.dtype === dt.ERROR) { return cellOprnd }
      sum = Rnl.add(sum, cellOprnd.value)
    }
  } else if (isNaN(index)) {
    return errorOprnd("SHEET_INDEX")
  } else {
    // Sum a row
    const L = Object.keys(sheet.columnMap).length
    for (let j = 1; j <= L - 1; j++) {
      const cellName = String.fromCodePoint(65 + j) + index
      const cellOprnd = fromAssignment(sheet.value[cellName], unitAware)
      if (cellOprnd.dtype === dt.ERROR) { return cellOprnd }
      sum = Rnl.add(sum, cellOprnd.value)
    }
  }
  return { value: sum, unit: allZeros, dtype: dt.RATIONAL }
}

const conditionResult = (stmt, oprnd, unitAware) => {
  let result = Object.create(null)
  // A data frame is copied on write. A drawing is built in place (see fromAssignment).
  result.value = oprnd.dtype === dt.DATAFRAME || oprnd.dtype === dt.DRAWING
    ? oprnd.value
    : clone(oprnd.value)
  result.unit = clone(oprnd.unit)
  result.dtype = oprnd.dtype

  if (result.dtype === dt.COMPLEX && Rnl.isZero(Cpx.imag(result.value))) {
    result.value = Cpx.real(result.value)
    result.dtype = 1
  }

  // Check unit compatibility.
  if (result.dtype !== dt.ERROR && unitAware && stmt.resultdisplay.indexOf("!") === -1 &&
    (stmt.unit && stmt.unit.expos ||
      (result.unit && result.unit.expos && Array.isArray(result.unit.expos)))) {
    const expos = result.dtype === dt.DATE && stmt.unit === undefined
      ? [0, 0, 1, 0, 0, 0, 0, 0]
      : stmt.unit && stmt.unit.expos
      ? stmt.unit.expos
      : allZeros
    if (!(result.unit && result.unit.expos)) {
      // A boolean or string result, as in [true, false] = @@ kips, has no unit.
      result = errorOprnd("UNIT_NAN")
    } else if (!unitsAreCompatible(result.unit.expos, expos)) {
      const message = stmt.unit && stmt.unit.expos ? "UNIT_RES" : "UNIT_MISS"
      result = errorOprnd(message)
    }
  }
  if (result.dtype === dt.ERROR) { return errorResult(stmt, result) }

  // Check for a valid display indicator.
  if (stmt.resulttemplate && stmt.resulttemplate.indexOf("!") > -1 &&
    !(result.dtype === dt.DATAFRAME || (result.dtype & dt.MAP) || isMatrix(result)
    || (result.dtype & dt.TUPLE) || result.dtype === dt.LABELEDMATRIX)) {
    return errorResult(stmt, errorOprnd("BAD_DISPLAY"))
  }

  if (result.dtype & dt.RATIONAL) {
    if (result.dtype & dt.MAP) {
      result.value.data = result.value.data.map(column => Rnl.isRational(column[0])
        ? column.map(e => Rnl.normalize(e))
        : column)
    } else {
      result.value = isVector(result)
        ? result.value.map(e => Rnl.normalize(e))
        : isMatrix(result)
        ? result.value.map(row => row.map(e => Rnl.normalize(e)))
        : result.dtype === dt.RATIONAL
        ? Rnl.normalize(result.value)
        : result.value
    }
  } else if (result.dtype === dt.COMPLEX) {
    result.value = [Rnl.normalize(result.value[0]), Rnl.normalize(result.value[1])]
  } else if (LabeledMatrix.isNumeric(result)) {
    result.value = LabeledMatrix.normalize(result.value)
  }
  stmt.dtype = result.dtype

  // If unit-aware, convert result to desired result units.
  const unitInResultSpec = (stmt.unit && stmt.unit.factor &&
      (!Rnl.areEqual(stmt.unit.factor, Rnl.one) || stmt.unit.gauge))
  const isPercent = (stmt.unit && stmt.unit.name && stmt.unit.name === "\\⦂")
  if ((result.dtype & dt.DATAFRAME) ||
      (typeof stmt.resultdisplay === "string" && stmt.resultdisplay.indexOf("!") > -1)) {
    stmt.unit = result.unit
  } else if (unitAware && ((result.dtype & dt.RATIONAL) || LabeledMatrix.isNumeric(result))
             && !isPercent) {
    if (!unitInResultSpec & unitsAreCompatible(result.unit.expos, allZeros)) {
      stmt.unit = { factor: Rnl.one, gauge: Rnl.zero, expos: allZeros }
    }
    if (result.dtype === dt.LABELEDMATRIX) {
      result.value = LabeledMatrix.withData(result.value, {
        plain: LabeledMatrix.convertFromBaseUnits(result.value, stmt.unit.gauge,
          stmt.unit.factor),
        inBaseUnits: result.value.data
      })
    } else if (result.dtype & dt.MAP) {
      result.value.data = {
        plain: map.convertFromBaseUnits(result.value.data, stmt.unit.gauge, stmt.unit.factor),
        inBaseUnits: result.value.data
      }
    } else {
      result.value = {
        plain: (isMatrix(result))
          ? Matrix.convertFromBaseUnits(
            { value: result.value, dtype: result.dtype },
            stmt.unit.gauge,
            stmt.unit.factor
            )
          : Rnl.subtract(Rnl.divide(result.value, stmt.unit.factor), stmt.unit.gauge),
        inBaseUnits: result.value
      }
    }
    stmt.dtype += dt.QUANTITY
    stmt.expos = result.unit.expos
  } else if (unitInResultSpec && !isPercent) {
    // A non-unit aware calculation, but with a unit attached to the result.
    if (result.dtype === dt.LABELEDMATRIX) {
      result.value = LabeledMatrix.withData(result.value, {
        plain: result.value.data,
        inBaseUnits: LabeledMatrix.convertToBaseUnits(result.value, stmt.unit.gauge,
          stmt.unit.factor)
      })
    } else if (result.dtype & dt.MAP) {
      const data = {
        plain: result.value.data,
        inBaseUnits: map.convertToBaseUnits(result.value.data,
                                            stmt.unit.gauge, stmt.unit.factor)
      }
      result.value.data = data
    } else {
      result.value = {
        plain: result.value,
        inBaseUnits: (isMatrix(result))
          ? Matrix.convertToBaseUnits(
            { value: result.value, dtype: result.dtype },
            stmt.unit.gauge,
            stmt.unit.factor
            )
          : Rnl.multiply(Rnl.add(result.value, stmt.unit.gauge), stmt.unit.factor)
      }
    }
    stmt.dtype += dt.QUANTITY

  } else if ((result.dtype & dt.RATIONAL) || (result.dtype & dt.COMPLEX) ||
             LabeledMatrix.isNumeric(result)) {
    if (isPercent) {
      // Take no action. The result is a percentage.
    } else {
      // A numeric result with no unit specified.
      stmt.unit = { expos: allZeros }
    }
  }
  if (Object.prototype.hasOwnProperty.call(result, "value")) {
    stmt.value = result.value
  }
  return [stmt, result]
}

export const evaluateDrawing = (
  stmt,
  vars,
  formats = { decimalFormat: "1,000,000.", dateFormat: "yyyy-mm-dd" }
) => {
  const udf = stmt.value
  const args = [];
  for (let i = 0; i < udf.parameters.length; i++) {
    const argName = udf.parameters[i].name
    args.push(evalRpn("¿" + argName, vars, formats, false, {}))
  }
  // Dimension labels use the format that is active at this point in the document,
  // unless the drawing contains a format statement of its own.
  const drawFormats = vars.format ? { ...formats, format: vars.format.value } : formats
  const funcResult = evalCustomFunction(udf, args, drawFormats, false, {})
  if (funcResult.dtype === dt.ERROR) {
    stmt.error = true
    stmt.tex = "\\textcolor{firebrick}{\\text{" + funcResult.value + "}}"
    stmt.value = null
    stmt.dtype = dt.ERROR
  } else {
    stmt.resultdisplay = funcResult.value
    draw.fitToContent(stmt.resultdisplay)
    delete stmt.resultdisplay.temp
  }
  return stmt
}

export const evaluate = (
  stmt,
  vars,
  formats = { decimalFormat: "1,000,000.", dateFormat: "yyyy-mm-dd" }
) => {
  stmt.tex = stmt.template ? stmt.template : ""
  stmt.alt = stmt.altTemplate ? stmt.altTemplate : ""
  stmt.md = null  // Don't let a result from a previous calculation linger in a saved file.
  const isUnitAware = /\?\?|!!|%%|@@|¡¡/.test(stmt.resulttemplate)

  const formatSpec = vars.format ? vars.format.value : "h15"

  if (stmt.tex.indexOf("〖") > -1) {
    const eqnWithVals = plugValsIntoEcho(stmt.tex, vars, isUnitAware, formatSpec, formats)
    if (eqnWithVals.dtype && eqnWithVals.dtype === dt.ERROR) {
      const [newStmt, _] = errorResult(stmt, eqnWithVals)
      return newStmt
    } else {
      stmt.tex = eqnWithVals
    }
  }

  if (stmt.rpn) {
    let oprnd = evalRpn(stmt.rpn, vars, formats, isUnitAware)
    // eslint-disable-next-line no-useless-assignment
    if (oprnd.dtype === dt.ERROR) { [stmt, oprnd] = errorResult(stmt, oprnd); return stmt}
    let result
    ;[stmt, result] = conditionResult(stmt, oprnd, isUnitAware)
    if (stmt.error) { return stmt }
    const assert = vars.assert ? vars.assert : null
    // A local rounding spec, as in ??f2, takes precedence over a format statement.
    stmt = formatResult(stmt, result, stmt.formatSpec || formatSpec, formats, assert,
                        isUnitAware)
  }
  return stmt
}
