/* eslint-disable max-len */
/* eslint-disable comma-spacing */
/* eslint-disable indent-legacy */
/* eslint-disable no-console */

const fs = require('fs') // Node.js file system
const hurmet = require('../utils/hurmet.cjs');
const currencyString = fs.readFileSync('./site/currencyRates.json').toString('utf8')
globalThis.currencyRates = JSON.parse(currencyString)

/* Unit tests.
 * For unit tests, I merely check if module outputs match their expected output.
 * I may switch to Jest when it can handle BigInt. Code coverage data would be nice.
 */

const parserTests = [
  // This array tests the parser's TeX output. RPN output is tested below.
  // input, expected output
  ["sin(a+b)/2", "\\dfrac{\\sin(a + b)}{2}"],
  ["a/b c", "\\dfrac{a}{b} c"],
  ["(w L)/8 (e)", "\\dfrac{w L}{8}\\, (e)"],
  ["(w length)/8 (e)", "\\dfrac{w \\,\\mathrm{length}}{8}\\, (e)"],
  ["M = (w L^2)/8", "M = \\dfrac{w L^{2}}{8}"],
  ["M = sin x/8", "M = \\dfrac{\\sin{x}}{8}"],
  ["a/b", "\\dfrac{a}{b}"],
  ["(a b)", "(a b)"],
  ["{a b}", "\\{a b \\}"],
  ["(a)³/4", "\\dfrac{(a)^{3}}{4}"],
  ["(a)^3/4", "\\dfrac{(a)^{3}}{4}"],
  ["a (b \\atop c) d", "a \\left({{b}\\atop{c}}\\right) d"],
  ["(a	b; c	d)", "\\begin{pmatrix}a & b \\\\ c & d \\end{pmatrix}"],
  [
    "{a if b; c if d}",
    "\\begin{cases}a & \\text{if}~ b \\\\ c & \\text{if}~ d \\end{cases}"
  ],
  ["f_c′=4500 'psi'", "f_\\text{c}' = 4,500 \\; {\\text{psi}}"],
  ["f_c′=4500psi", "f_\\text{c}' = 4,500 \\; {\\text{psi}}"],
  ["root 3 x", "\\sqrt[3]{x}"],
  ["5 modulo 4", "5 \\mathbin{modulo} 4"],
  ["sqrt(a b)", "\\sqrt{a b}"],
  ["sin^2 x", "\\sin^{2}{x}"],
  ["sin^(-1) x", "\\sin^{\\text{-}1}{x}"],
  ["log10 x", "\\log_{10}{x}"],
  ["v_(x=0)/n", "\\dfrac{v_{x = 0}}{n}"],
  ["w^sin x y", "w^{\\sin{x}} y"],
  ["x_wind L", "x_\\text{wind} L"],
  ["root 3 (a + b)", "\\sqrt[3]{a + b}"],
  ["sin^(a+b) x", "\\sin^{a + b}{x}"],
  ["(π (D - I))/4", "\\dfrac{π (D - I)}{4}"],
  ["f_c′/200", "\\dfrac{f_\\text{c}'}{200}"],
  ["(b^2/2)", "\\left(\\dfrac{b^{2}}{2}\\right)"],
  ["sqrt f_c′", "\\sqrt{f_\\text{c}'}"],
  ["sqrt \\hat θ^2", "\\sqrt{\\hat{θ}^{2}}"],
  ["sin^2 \\hat θ", "\\sin^{2}{\\hat{θ}}"],
  ["((n (n+1))/2)", "\\left(\\dfrac{n (n + 1)}{2}\\right)"],
  [
    "β_1 = {0.85 if f_c′ <= 4000; 0.65 if f_c′ >= 8000; 0.85 - f_c′/20000 otherwise}",
    "β_\\text{1} = \\begin{cases}0.85 & \\text{if}~ f_\\text{c}' ≤ 4,000 \\\\ 0.65 & \\text{if}~ f_\\text{c}' ≥ 8,000 \\\\ 0.85 - \\dfrac{f_\\text{c}'}{20,000}& \\text{otherwise}~ \\end{cases}"
  ],
  ["x = (-b +- sqrt(b^2-4 a c))/(2 a)", "x = \\dfrac{\\text{-} b ± \\sqrt{b^{2}- 4 \\, a c}}{2 \\, a}"],
  [
    `f(x) = \\int_(-∞)^∞ \\hat f (ξ)  e^(2 π i ξ x)  "d" ξ`,
    "f(x)= ∫_{\\text{-} ∞}^{∞}\\hat{f} (ξ) e^{2 \\, π i ξ x}\\text{d}ξ"
  ],
  ["\\int_(-∞)^∞ \\hat f", "∫_{\\text{-} ∞}^{∞}\\hat{f}"],
  [
    "r = 1/((|cos θ|^p + |sin θ|^p)^(1///p))",
    "r = \\dfrac{1}{(|\\cos{θ}|^{p}+ |\\sin{θ}|^{p})^{1 / p}}"
  ],
  [
    'b \\uarr n = \\underbrace(b·b·b \\cdots b)_(n " copies of " b) =',
    "b \\uarr n = \\underbrace{b ⋅ b ⋅ b ⋯ b}_{n \\text{ copies of\\,}b}="
  ],
  ["\\underbrace(b·b)_(n)", "\\underbrace{b ⋅ b}_{n}"],
  ["|y^n|/3", "\\dfrac{|y^{n}|}{3}"],
  ["A_0^n n/k", "A_\\text{0}^{n} \\dfrac{n}{k}"],
  ["C = <<n \\atop k>>", "C = \\left\u27E8{{n}\\atop{k}}\\right\u27E9"],
  ["(exp(-exp(u)))/((u+γ)^2+π^2)", "\\dfrac{\\exp(\\text{-} \\exp(u))}{(u + γ)^{2}+ π^{2}}"],
  [
    'α = ``B	C	D\n7.0	9.5	11.5``["C"]',
    "α = \\renewcommand{\\arraycolsep}{8pt}\\renewcommand{\\arraystretch}{1.15}\\begin{array}{ccc}{B}&{C}&{D} \\\\ \\hline 7&9.5&11.5\\end{array}[\\text{C}]"
  ],
  ["H^2 = \\dot a/a", "H^{2}= \\dfrac{\\dot{a}}{a}"],
  ["P = (1.2(D/H))", "P = \\left(1.2 \\left(\\dfrac{D}{H}\\right)\\right)"],
  ["M = (\\mathcal O (a b))/5", "M = \\dfrac{\\mathcal{O}(a b)}{5}"],
  [
    "c_s = (n_c A_s)/b (√(1 + (2 b d)/(n_c A_s))-1)",
    "c_\\text{s} = \\dfrac{n_\\text{c} A_\\text{s}}{b} \\left(\\sqrt{1 + \\dfrac{2 \\, b d}{n_\\text{c} A_\\text{s}}}- 1 \\right)"
  ],
  ['A --> "heat" B', "A \\xrightarrow{\\text{heat}}B"],
  [
    "i \\mathbf ℏ ∂/(∂t) |ψ (t)⟩ = \\hat 𝐇 |ψ (t)⟩",
    "i \\mathbf{ℏ}\\dfrac{∂}{∂ t}|ψ (t)⟩= \\hat{𝐇}|ψ (t)⟩"
  ],
  ["⟨ϕ|", "⟨ϕ |"],
  ["(n \\atop k) = n!/(n! (n - k)!)", "\\left({{n}\\atop{k}}\\right)= \\dfrac{n!}{n! (n - k)!}"],
  [
    "δ I (y\\; v) = \\lim_(ε→0)(I (y+ε v)-I [y])/ε ≡ \\left. d/(d ε) I (y + ε v) |_(ε=0)",
    "δ I (y ;\\: v)= \\lim_{ε → 0}\\dfrac{I (y + ε v)- I [y]}{ε}≡ \\left.\\dfrac{d}{d ε} I (y + ε v)\\right|_{ε = 0}"
  ],
  ["8 'm2'", "8 \\; {\\text{m}^{2}}"],
  ["7.495e-6 'AU3/days2'", "7.495\\text{e-}6 \\; {\\text{AU}^{3}\\text{/days}^{2}}"],
  ["tan^2 θ", "\\tan^{2}{θ}"],
  [
    "(1 - ε) tan²(θ/2) = (1 - ε) tan²(E/2)",
    "(1 - ε) \\tan^{2}\\left(\\dfrac{θ}{2}\\right)= (1 - ε) \\tan^{2}\\left(\\dfrac{E}{2}\\right)"
  ],
  [
    "σ^2 = 1/(n (n-1)) (n ∑_(i=1)^n x_i^2 - (∑_(i=1)^n x_k)^2)",
    "σ^{2}= \\dfrac{1}{n (n - 1)}\\left(n ∑_{i = 1}^{n} x_\\text{i}^{2}- \\left(∑_{i = 1}^{n} x_\\text{k} \\right)^{2}\\right)"
  ],
  ["(2 n)!!/(2 n+1)^2", "\\dfrac{(2 \\, n)!!}{(2 \\, n + 1)^{2}}"],
  ["(1	2; 3	4)", "\\begin{pmatrix}1 & 2 \\\\ 3 & 4 \\end{pmatrix}"],
  ["cos⁻¹ 0.5", "\\cos^{\\text{-}1}{0.5}"],
  ["(1/2 A + 1/2 B) / 8 =", "\\dfrac{\\frac{1}{2}\\, A + \\frac{1}{2}\\, B}{8}="],
  ["‖a‖", "‖a ‖"],
  ["5 2/3", "5\\,\\sfrac{2}{3}"],
  // Labeled matrix literals
  ["(: \"Location\", \"DC\", \"LC\"; \"A1-0\", 1.2, 3.3; \"A2-0\", 2.1, 3.2 :)", "\\bordermatrix{ \\text{Location} & \\text{DC} & \\text{LC} \\cr \\text{A1-0} & 1.2 & 3.3 \\cr \\text{A2-0} & 2.1 & 3.2}"],
  ["(: \"M\",  \"A\", \"B\"; \"a\", 1, 2; \"b\", 3, 4:)", "\\bordermatrix{ \\text{M} & \\text{A} & \\text{B} \\cr \\text{a} & 1 & 2 \\cr \\text{b} & 3 & 4}"],
  ["(: \"\", \"DC\", \"LC\"; \"\", 1.2, 3.3 :)", "\\bordermatrix{ \\text{} & \\text{DC} & \\text{LC} \\cr \\text{} & 1.2 & 3.3}"],
  ["(: \"\", \"a\"; \"r\", 1/2 :)", "\\bordermatrix{ \\text{} & \\text{a} \\cr \\text{r} & \\dfrac{1}{2}}"]
]

console.log("Now testing the parser…")
console.log("")
let numTests = 0
let numErrors = 0
for (let i = 0; i < parserTests.length; i++) {
  numTests += 1
  const input = parserTests[i][0]
  const output = hurmet.parse(input)
  const expectedOutput = parserTests[i][1]
  if (output !== expectedOutput) {
    numErrors += 1
    console.log("input:    " + input)
    console.log("expected: " + expectedOutput)
    console.log("actual:   " + output)
    console.log("")
  }
}

const resultFormatterTests = [
  // input number, format spec, decimal spec, expected output
  ["1.5", "", "", "1.5"],
  ["-1.5", "", "", "-1.5"],
  ["1", "", "", "1"],
  ["12000", "", "", "12,000"],
  ["4000", "", "", "4,000"],
  ["12000.5", "", "", "12,000.5"],
  ["1.50", "", "", "1.5"],
  ["12000.5", "", "1.000.000,", "12.000,5"],
  ["12000.5", "", "1 000 000.", "12 000.5"],
  ["12.100", "f2", "", "12.10"],
  ["12", "f2", "", "12.00"],
  ["12000", "f2", "1.000.000,", "12.000,00"],
  ["12000", "f2", "1 000 000,", "12 000,00"],
  ["12.100", "r2", "", "12"],
  ["1.100", "h3", "", "1.1"],
  ["1", "r3", "", "1.00"],
  ["1", "h3", "", "1"],
  ["-155.75", "h3", "", "-156"],
  ["155.75", "h3", "", "156"],
  ["-155.75", "h4", "", "-155.8"],
  ["155.75", "h4", "", "155.8"],
  ["12.100", "h3", "1.000.000,", "12,1"],
  ["12.100", "r3", "", "12.1"],
  ["12.100", "r4", "", "12.10"],
  ["12.100", "h4", "", "12.1"],
  ["49.999999999999999", "f2", "", "50.00"],
  ["49.999999999999999", "f0", "", "50"],
  ["49.999999999999999", "h3", "", "50"],
  ["12345.100", "r3", "", "12,300"],
  ["12345.100", "h3", "", "12,345"],
  ["1.23", "h3", "", "1.23"],
  ["12", "r3", "", "12.0"],
  ["12", "h3", "", "12"],
  ["0.5", "S3", "", "5.00×10^{-1}"],
  ["12.348", "S3", "", "1.23×10^{1}"],
  ["12.348", "s3", "", "1.23\\mkern2mu{\\cdot}\\mkern1mu10^{1}"],
  ["0.5", "s3", "", "5.00\\mkern2mu{\\cdot}\\mkern1mu10^{-1}"],
  ["12348", "e3", "", "1.23\\text{e}4"],
  ["12348", "e3", "1.000.000,", "1,23\\text{e}4"],
  ["12348", "E3", "", "1.23\\text{E}4"],
  ["12348", "E3", "1.000.000,", "1,23\\text{E}4"],
  ["12348", "k3", "", "12.3k"],
  ["12348", "k3", "", "12.3k"],
  ["12348", "N3", "", "12.3×10^{3}"],
  ["12348", "n3", "", "12.3\\mkern2mu{\\cdot}\\mkern1mu10^{3}"],
  ["12348", "N3", "1.000.000,", "12,3×10^{3}"],
  ["0.00001234", "N3", "", "12.3×10^{-6}"],
  ["123.48", "N3", "", "123"],
  ["398", "N3", "", "398"],
  ["-12348", "N3", "", "-12.3×10^{3}"],
  ["12.348", "t", "", "12"],
  ["-12.348", "t", "", "-12"],
  ["15", "x", "", "0xf"],
  ["-15", "x", "", "-0xf"],
  ["15.2", "x", "", "\\textcolor{firebrick}{\\text{Error. Hurmet can do binary or hexadecimal format only on integers.}}"],
  ["15", "b", "", "0b1111"],
  ["-15", "b", "", "-0b1111"],
  ["15.2", "b", "", "\\textcolor{firebrick}{\\text{Error. Hurmet can do binary or hexadecimal format only on integers.}}"],
  ["0.15" , "%1", "", "15.0\\%"],
  ["0.151" , "%0", "", "15\\%"],
  ["0.151" , "p3", "", "15.1\\%"],
  ["0.151" , "p2", "", "15\\%"],
  ["0.151" , "p1", "", "20\\%"],
  ["-0.151" , "p1", "", "-20\\%"],
  ["'2025-01-09'", "", "yyyy-mm-dd", "\\class{date-result}{\\text{2025-01-09}}"],
  ["'2025-01-09'", "", "dd.mm.yyyy", "\\class{date-result}{\\text{09.01.2025}}"],
  ["'2025-01-09'", "", "d mmmm yyyy", "\\class{date-result}{\\text{9 January 2025}}"],
  ["'2025-01-09'", "", "d mmm yyyy", "\\class{date-result}{\\text{9 Jan 2025}}"],
  ["'2025-01-09'", "", "mmmm d, yyyy", "\\class{date-result}{\\text{January 9, 2025}}"],
  ["'2025-01-09'", "", "mmm d, yyyy", "\\class{date-result}{\\text{Jan 9, 2025}}"],
  ["'2025-01-09'", "", "d de mmmm de yyyy es", "\\class{date-result}{\\text{9 de enero de 2025}}"],
  ["'2025-01-09'", "", "wwww, mmmm d, yyyy", "\\class{date-result}{\\text{Thursday, January 9, 2025}}"],
  ["'2025-01-09'", "", "wwww, d de mmmm de yyyy es", "\\class{date-result}{\\text{jueves, 9 de enero de 2025}}"]
];

console.log("Now testing the result formatter…")
console.log("")
for (let i = 0; i < resultFormatterTests.length; i++) {
  numTests += 1
  const numStr = resultFormatterTests[i][0]
  const formatSpec = resultFormatterTests[i][1] || "h15"
  const decimalFormat = resultFormatterTests[i][2] || "1,000,000."
  const dateFormat = resultFormatterTests[i][2] || "yyyy-mm-dd"
  const formats = { decimalFormat, dateFormat }
  const expectedOutput = resultFormatterTests[i][3]
  const formatVars = { format: { value: formatSpec } }
  const output = hurmet.calculate(numStr + "= @", formatVars, false, formats)
  if (output !== expectedOutput) {
    numErrors += 1
    console.log("input numStr:    " + numStr)
    console.log("input format:    " + formatSpec + " " + formats)
    console.log("expected output: " + expectedOutput)
    console.log("actual output:   " + output)
    console.log("")
  }
}

// Plain-text results, as shown on screen, e.g., in spreadsheet cells.
const plainFormatterTests = [
  // input, format spec, decimal format (or date format), expected output
  ["12345.678", "h3", "", "12,346"],
  ["12345.678", "f2", "1.000.000,", "12.345,68"],
  ["12348", "e3", "", "1.23e4"],
  ["12348", "e3", "1.000.000,", "1,23e4"],
  ["12348", "s3", "", "1.23·10⁴"],
  ["0.5", "S3", "", "5.00×10⁻¹"],
  ["12348", "N3", "", "12.3×10³"],
  ["12348", "k3", "", "12.3k"],
  ["0.15", "%1", "", "15.0%"],
  ["5.875", "m", "", "5 ⁷⁄₈"],
  ["5", "m", "", "5"],
  ["[1.5; 12348]", "e3", "", "[1.50e0; 1.23e4]"],
  ['"x = " & 12345.5', "h15", "1.000.000,", "x = 12.345,5"],
  ["'2025-01-09'", "", "d mmm yyyy", "9 Jan 2025"]
]

console.log("\nNow testing plain-text results…")
console.log("")
for (const [input, spec, fmt, expectedOutput] of plainFormatterTests) {
  numTests += 1
  const formats = { decimalFormat: /^1/.test(fmt) ? fmt : "1,000,000.",
    dateFormat: /^1/.test(fmt) || !fmt ? "yyyy-mm-dd" : fmt }
  const output = hurmet.calculate(input + " = @", { format: { value: spec || "h15" } }, true, formats)
  if (output !== expectedOutput) {
    numErrors += 1
    console.log("input:    " + input + "  " + spec + "  " + fmt)
    console.log("expected: " + expectedOutput)
    console.log("actual:   " + output)
    console.log("")
  }
}

  /* eslint-disable no-irregular-whitespace */
  // Assignment statements, w/o any calculation.
  // Some of these are here just to enable calculations below.
  const vars = { format: { value: "h15" }, currencies: { "USD": 1, "CAD": 1.33 } }
  const assignmentTests = [
    // input string, template for output, expected output
    ["b = true", "b = @", ""],
    ['str = "abcdef"', "str = @", "abcdef"],
    ['quoteStr = "a ""string"""', "quoteStr = @", 'a "string"'],
    ["num = 4.2", "num = @", "4.2"],
    ["z1 = 2.34 - j 5.67", "z1 = @", "2.34 - j 5.67"],
    ["z2 = -10.2 + j 9.6", "z2 = @", "-10.2 + j 9.6"],
    ["mixedFrac = 0 7/8", "mixedFrac = @", "0.875"],
    ["half = 0.5", "half = @", "0.5"],
    ["unaryMinus = -88.1", "unaryMinus = @", "-88.1"],
    ["sci = 3.3e4", "sci = @", "33,000"],
    ["negExpo = 3.555e-2", "negExpo = @", "0.03555"],
    ["frac = 5 7/8", "frac = @", "5.875"],
    ["negFrac = -3 3/8", "negFrac = @", "-3.375"],
    ['θ = 0.52359877559829887307710723054658', "θ = @", "0.523598775598299"], // π/6
    ["degAngle = 30°", "degAngle = @@ rad", "0.523598775598299 rad"],
    ["D = 25 ft", "D = @@ m", "7.62 m"],
    ["D = 25 'ft'", "D = @@ m", "7.62 m"],
    ["L = 12 'feet'", "L = @@ m", "3.6576 m"],
    ["w = 110 'lbf/ft'", "w = @@ N/m", "1,605.3293230927 N/m"],
    ["n = 10 'N·m/s'", "n = @@ N·m/s", "10 N·m/s"],
    ["P = 1000 'lbf'", "P = @@ N", "4,448.2216152605 N"],
    ["𝐏 = [10; 15]", "𝐏 = @", "[10; 15]"],
    ["𝐏q = [10; 15] 'kips'", "𝐏q = @", "[10; 15]"],
    ["vector = [2.1; -15.3; 11]", "vector = @", "[2.1; -15.3; 11]"],
    ["matrix = (2.1, 7.5; -15.3, 33)", "matrix = @", ""],
    ['frameRow = ``\\#4	#5	area\n 0.22	0.31	0.44``', "frameRow = @", "``#4	#5	area\n0.22	0.31	0.44``"],
    ["radius = [0.375; 0.25; 0.3125; 0.375] 'in'", "radius = @", ""],
    ["barArea = ``\\#4	#5	area\n 0.22	0.31	0.44`` 'in2'", "barArea = @", ""],
    ["unitLessBarArea = ``\\#4	#5	area\n 0.22	0.31	0.44``", "unitLessBarArea = @", ""],
    ["rebar = ``#name	diameter	area\nunit	in	in²\n#3	0.375	0.11\n#4	0.5	0.2\n#5	0.625	0.31\n#6	0.75	0.44``", "rebar = @", ""],
    ["extraArea = 0.6 'in2'", "extraArea = @@ in2", "0.6 in2"],
    ["wf = ``#name\tA\tw\n\tin²\tlbf/ft\nW8X31\t9.13\t31\nW8X18\t5.26\t18``", "wf = @", ""],
    ["lmap = ``#name\tA\tB\na\t1\t2\nb\t3\t4`` kips", "lmap = @@ kips", "``\tA\tB\na\t1\t2\nb\t3\t4`` kips"],
    ["loadVec = [5; 6] 'kips'", "loadVec = @@ kips", "[5; 6] kips"],
    ["mixedUnit = ``#name\tA\tB\na\tfoo\t2`` kips", "mixedUnit = @", "Error. Variable $mixedUnit$ not found."],
    ["wideFlanges = ``#name	weight	area	d	bf	tw	tf	Ix	Sx	rx	Iy	Sy	ry\nunit	lbf/ft	in^2	in	in	in	in	in^4	in^3	in	in^4	in^3	in\nW10X49	49	14.4	10	10	0.34	0.56	272	54.6	4.35	93.4	18.7	2.54\nW8X31	31	9.13	8	8	0.285	0.435	110	27.5	3.47	37.1	9.27	2.02\nW8X18	18	5.26	8.14	5.25	0.23	0.33	61.9	15.2	3.43	7.97	3.04	1.23``", "wideFlanges = @", ""],
    ["aDate = '2025-01-20'", "aDate = @", "2025-01-20"],
    ["x_2= 4", "x₂ = @", "4"],
    ["f_2′= 4", "f₂′ = @", "4"],
    ["ph = 35 psi_", "ph = @", "35"], // trailing underscore does not change assigned value
    ["p = 15%", "p = @", "0.15"],
    ["b2 = false", "b2 = @", "false"],
    ["L_sub = 12ft", "L_sub = @@ m", "3.6576 m"],         // underscore in variable name is allowed
    ["L_sub_sub = 12ft", "L_sub_sub = @@ m", "3.6576 m"], // two underscores in variable name are allowed
    ["L_(1,2) = 12ft", "L_(1,2) = @@ m", "3.6576 m"]      // parentheses in variable name are allowed
  ];

  const tex2CalcTests = [
    ["\\sqrt{f_c'} = 3000", "√(f_c′) = 3000"],
    ["3000 \\text{psi} = 3 \\mathrm{ksi}", '3000 "psi"= 3 ksi'],
    ['\\text{say "hi"}', '"say ""hi"""'],
    ["\\Gamma(\\hat{\\theta}) = \\sin \\alpha = \\cos(y)", "Γ (θ̂) = sin α = cos(y)"],
    ["\\frac{a + b}{c + d} = \\tfrac{a + b}{c + d} = \\dfrac{wL^2}{c + d}", "(a + b)//(c + d) = (a + b)//(c + d) = (w L^2) / (c + d)"],
    ["\\approx a/b = f(a, b) = \\frac{9}{128}ql^2", "≈ a ∕ b = f(a, b) = (9)//(128) q l^2"],
    ["= {a + c \\over c +d} \\approx", "= (a + c)/(c + d) ≈"],
    ["\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", "(a, b; c, d)"],
    ["\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}", "[a, b; c, d]"],
    ["\\begin{cases} a &\\text{if } b \\\\ c &\\text{if } d \\end{cases}", '{a if b; c if d}'],
    ["\\begin{rcases} a &\\text{if } b \\\\ c &\\text{if } d \\end{rcases}", '\\rcases(a, "if "b; c, "if "d)'],
    ["\\begin{array}{cc} a & b \\\\ c & d\\end{array}", "\\array(cc)(a, b; c, d)"],
    ["\\begin{darray}{cc} a & b \\\\ c & d\\end{darray}", "\\darray(cc)(a, b; c, d)"],
    ["\\sum_{\\begin{subarray}{l} i\\in\\Lambda\\\\ 0 \\lt j > n \\end{subarray}}", "∑_(\\subarray(l)(i ∈ Λ; 0 \\lt j > n))"],
    ["\\begin{alignat}{2} 10&x+ &3&y = 2 \\\\ 3&x+&13&y = 4 \\end{alignat}", "\\alignat(2)(10, x +, 3, y = 2; 3, x +, 13, y = 4)"],
    ["\\bordermatrix{ & 1 & 2 & 3 \\\\ 1 & A & B & C \\\\ 2 & D & E & F}", "\\bordermatrix(, 1, 2, 3; 1, A, B, C; 2, D, E, F)"],
    ["\\bordermatrix[{[]}]{ & 1 & 2 & 3 \\\\ 1 & A & B & C \\\\ 2 & D & E & F}", "\\bordermatrix[{[]}](, 1, 2, 3; 1, A, B, C; 2, D, E, F)"],
    [
      "x^2 + x^{a + b}! \\ast x¹² \\times F_i = M_{\\text{max}} \\pm F_{a + c} + \\cancel{M} + \\mathbf{M}",
      "x^2 + x^(a + b)! ∗ x¹²× F_i = M_max ± F_(a + c) + \\cancel(M) + 𝐌"
    ],
    ['\\frac a b', '(a)//(b)'],
    ['\\sqrt[3]{4} + \\sqrt[5]{8}', '∛(4) + root(5)(8)'],
    ['M_i + M_\\text{abc} + M_\\mathrm{abc} + M_{abc}', 'M_i + M_abc + M_abc + M_abc'],
    [`\\textcolor{blue}{F=ma}`, "\\textcolor(blue)(F = m a)"],
    [`a\\kern2emb`, "a \\kern(2em)b"],
    [`a\\kern{2em}b`, "a \\kern(2em)b"]
  ];

  console.log("Now testing tex2Calc…")
  console.log("")
  for (let i = 0; i < tex2CalcTests.length; i++) {
    numTests += 1
    const input = tex2CalcTests[i][0]
    const output = hurmet.tex2Calc(input)
    const expectedOutput = tex2CalcTests[i][1]
    if (output !== expectedOutput) {
      numErrors += 1
      console.log("input:    " + input)
      console.log("expected: " + expectedOutput)
      console.log("actual:   " + output)
      console.log("")
    }
  }

  console.log("Now testing assignments…")
  console.log("")
  for (let i = 0; i < assignmentTests.length; i++) {
    numTests += 1
    const entry = assignmentTests[i][0];
    const template = assignmentTests[i][1];
    const expectedValue = assignmentTests[i][2];
    hurmet.calculate(entry, vars)
    const value = hurmet.calculate(template, vars, true)
    if (expectedValue.length > 0) {
      if (value !== expectedValue) {
        numErrors += 1
        console.log("input:   " + entry)
        if (value !== expectedValue) {
          console.log("expected value: " + expectedValue)
          console.log("actual value:   " + value)
        }
        console.log("")
      }
    }
  }

  // Write a few functions into the vars object, so they can be tested.
  hurmet.calculate(`function isIn(item, array)
  # Binary search to see if an item is in an array.
  # This works only if the array is sorted.
  iHigh = length(array)
  if iHigh = 0
     return false
  end
  iLow = 1
  while iLow < iHigh
     i = ⎿(iLow + iHigh) / 2⏌
     if item > array[i]
        iLow = i + 1
     else
        iHigh = i
     end
  end
  return (item = array[iLow])
end`, vars)

hurmet.calculate(`function testFor(a, b)
   sum = 0
   for i in a:b
      sum = sum + i
   end
   return sum
end`, vars)

hurmet.calculate(`function reverse(str)
   rev = ""
   for ch in str
      rev = ch & rev
   end
   return rev
end`, vars)

hurmet.calculate(`function sumVec(V)
  sum = 0
  for el in V
    sum = sum + el
  end
  return sum
end`, vars)

hurmet.calculate(`function testWhile(b)
   sum = 0
   i = 1
   while i <= b
      sum = sum + i
      i = i + 1
   end
   return sum
end`, vars)

hurmet.calculate(`function testBreak()
   print "This is a print test."
   sum = 0
   for i in 1:100
      if i > 3
         break
      end
      sum = sum + i
   end
   return sum
end`, vars)

hurmet.calculate(`function testThrow()
   sum = 0
   for i in 1:100
      if i > 3
         throw "Error."
      end
      sum = sum + i
   end
   return sum
end`, vars)

hurmet.calculate(`function newton(f, fPrime, guess; ε = 1e-15)
x = guess
for i in 1:1000
    fx = f(x)
    if |fx| ≤ ε return x
    x = x - fx / fPrime(x)
end
throw "Error. Function did not converge."
end`, vars)

hurmet.calculate("loads = ``#location\tdead\tlive\tsnow\nA1-0\t1.2\t3.3\t4.5\nA2-0\t2.1\t3.2\t3.3``", vars)

hurmet.calculate(`function loadCaseBuilder(m)
  DC = 1.4 m.dead
  LC = 1.2 m.dead + 1.6 m.live + 0.5 m.snow
  SC = 1.2 m.dead + 0.5 m.live + 1.6 m.snow
  return labeledMatrix(hcat(DC, LC, SC), ["DC", "LC", "SC"], m.location)
end`, vars)

// Labeled matrices for tests of element-wise operations
hurmet.calculate(`LP = labeledMatrix((1.2, 3.3, 4.5; 2.1, 3.2, 3.3), ["DC", "LC", "SC"], ["A1-0", "A2-0"]) = !`, vars)
hurmet.calculate(`LQ = labeledMatrix((1, 1, 1; 2, 2, 2), ["DC", "LC", "SC"], ["A1-0", "A2-0"]) = !`, vars)
hurmet.calculate(`LR = labeledMatrix((1, 1, 1; 2, 2, 2), ["DC", "LC", "XX"], ["A1-0", "A2-0"]) = !`, vars)
hurmet.calculate(`LN = labeledMatrix((1, 2; 4, 5), ["a", "b"]) = !`, vars)
hurmet.calculate(`LV = labeledMatrix([1.5; 3], "axial", ["A1-0", "A2-0"]) = !`, vars)
hurmet.calculate(`LM = (10, 20, 30; 40, 50, 60) = !`, vars)
hurmet.calculate(`LK = labeledMatrix((1.2, 3.3; 2.1, 3.2), ["DC", "LC"], ["A1", "A2"]) = ? kips`, vars)
hurmet.calculate(`LS = labeledMatrix((200, -100; -100, 200), ["u1", "u2"], ["u1"; "u2"]) = ? kips/in`, vars)
hurmet.calculate(`LC = labeledMatrix((1, 2; 3, 4), ["DC", "LC"], ["A1", "A2"], "Location") = !`, vars)
hurmet.calculate(`LW = labeledMatrix([1, 2, 3], ["x", "y", "z"], "r") = !`, vars)
hurmet.calculate(`LX = labeledMatrix((1, 2; 3, 4), ["X", "c"], ["X", "r"], "c") = !`, vars)
hurmet.calculate(`MS = (1, 2, 3, 4; 5, 6, 7, 8; 9, 10, 11, 12) = !`, vars)
hurmet.calculate(`VS = [1; 2; 3; 4; 5] = !`, vars)
// Column vectors, to be appended side by side into a matrix.
hurmet.calculate(`cvA = [1; 2] 'm'`, vars)
hurmet.calculate(`cvB = [300; 400] 'cm'`, vars)
hurmet.calculate(`cvF = [1; 2] 'kN'`, vars)
hurmet.calculate(`cvP = [1; 2]`, vars)
hurmet.calculate(`cvQ = [3; 4]`, vars)
hurmet.calculate(`cvT = [5; 6; 7]`, vars)
hurmet.calculate(`cvS = ["x"; "y"]`, vars)
hurmet.calculate(`cvU = ["z"; "w"]`, vars)

  // Calculations.
  const calcTests = [
    // input string, expected RPN, expected result
    [`wideFlanges.area.end = @`, `¿wideFlanges "area" . "end" .`, "5.26"],
    [`2^3^4 = @`, "®2/1 ®3/1 ®4/1 ^ ^", "2,417,851,639,229,258,349,412,352"],
    [`2 × 3ft·in = @@ in²`, "®2/1 ®3/1 applyUnit ft·in ×", "72 in²"],
    [`2 × 3ft·in/ft = @@ in`, "®2/1 ®3/1 applyUnit ft·in/ft ×", "6 in"],
    [`5 modulo 4 = @`, `®5/1 ®4/1 modulo`, "1"],
    ["b = @", "¿b", "true"],
    ["str[2] = @", "¿str ®2/1 [] 1", "b"],
    ['"a ""string""" & " works" = @', '"a "string"" " works" &', 'a "string" works'],
    ['"" & "x" = @', '"" "x" &', "x"],
    ["quoteStr = @", "¿quoteStr", 'a "string"'],
    ["str[2:4] = @", "¿str ®2/1 ®4/1 : [] 1", "bcd"],
    ["str[3:end] = @", `¿str ®3/1 "∞" : [] 1`, "cdef"],
    ["1/0 = @", "®1/1 ®0/1 /", "Error. Divide by zero."],
    ["(w L^2)/8 + (P L)/4 = @@ lbf·ft", "¿w ¿L ®2/1 ^ ⌧ ®8/1 / ¿P ¿L ⌧ ®4/1 / +", "4,980 lbf·ft"],
    ["sin(θ) = @", "¿θ sin", "0.5"],
    ["cos(θ) = @", "¿θ cos", "0.866025403784439"],
    ["tan(θ) = @", "¿θ tan", "0.577350269189626"],
    ["sin θ = @", "¿θ sin", "0.5"],
    ["cos θ = @", "¿θ cos", "0.866025403784439"],
    ["tan θ = @", "¿θ tan", "0.577350269189626"],
    ["asin(half) = @", "¿half asin", "0.523598775598299"],
    ["acos(half) = @", "¿half acos", "1.0471975511966"],
    ["atan(half) = @", "¿half atan", "0.463647609000806"],
//    ["sin(degAngle) = @@", "¿degAngle sin", "0.5"],
    ["2 + 2 = @", "®2/1 ®2/1 +", "4"],
    ["1 - 0.9999375^1000 = @", "®1/1 ®9999375/10000000 ®1000/1 ^ -", "0.0605887720523238"],
    ["(3 num)/2 = @", "®3/1 ¿num ⌧ ®2/1 /", "6.3"],
    [`rebar["#3"]["area"] =@`, `¿rebar "#3" [] 1 "area" [] 1`, "0.11"],
    [`{ 5 if n ≤ 4; 2 if n ≥ 12; 5 - (n - 4)/20 otherwise } =@`, "¿n ®4/1 ≤ ¿n ®12/1 ≥ true cases 3 ®5/1 ®2/1 ®5/1§¿n§®4/1§-§®20/1§/§-", "4.7"],
    ["[2:5...] = @", "®2/1 ®5/1 : matrix 1 1", "[2; 3; 4; 5]"],
    ["[1:2:5...] = @", "®1/1 ®2/1 : ®5/1 : matrix 1 1", "[1; 3; 5]"],
    ["vector[2] = @", "¿vector ®2/1 [] 1", "-15.3"],
    ["vector[1:2] = @", "¿vector ®1/1 ®2/1 : [] 1", "[2.1; -15.3]"],
    ["vector[1:end] = @", `¿vector ®1/1 "∞" : [] 1`, "[2.1; -15.3; 11]"],
    ["matrix[1, 2] = @", "¿matrix ®1/1 ®2/1 [] 2", "7.5"],
    ["matrix[1:2, 2] = @", "¿matrix ®1/1 ®2/1 : ®2/1 [] 2", "[7.5; 33]"],
    ["matrix[1, 1:2] = @", "¿matrix ®1/1 ®1/1 ®2/1 : [] 2", "[2.1, 7.5]"],
    ["matrix[1,:] = @", '¿matrix ®1/1  ®1/1 "∞" : [] 2', "[2.1, 7.5]"],
    ["matrix[:, 1:2] = @", '¿matrix  ®1/1 "∞" : ®1/1 ®2/1 : [] 2', "(2.1, 7.5; -15.3, 33)"],
    ["matrix[:, 1:end] = @", `¿matrix  ®1/1 "∞" : ®1/1 "∞" : [] 2`, "(2.1, 7.5; -15.3, 33)"],
    ["2 vector = @", "®2/1 ¿vector ⌧", "[4.2; -30.6; 22]"],
    ["vector·vector = @", "¿vector ¿vector ·", "359.5"],
    ["vector∘vector = @", "¿vector ¿vector ∘", "[4.41; 234.09; 121]"],
    ["vector^T = @", "¿vector ¿T ^", "[2.1, -15.3, 11]"],
    ["matrix⁻¹ = @", "¿matrix ®-1/1 ^", "(0.179299103504482, -0.0407497962510187; 0.0831295843520782, 0.0114099429502852)"],
    ["|matrix| = @", "¿matrix |", "0.0054333061668025"],
    ["|vector| = @", "¿vector |", "18.9604852258585"],
    ["abs(vector) = @", "¿vector abs", "[2.1; 15.3; 11]"],
    ["[2; 3] ∘ matrix = @", "®2/1 ®3/1 matrix 2 1 ¿matrix ∘", "(4.2, 15; -45.9, 99)"],
    ["[2, 3] ∘ matrix = @", "®2/1 ®3/1 matrix 1 2 ¿matrix ∘", "(4.2, 22.5; -30.6, 99)"],
    ["[2; 3] matrix = @", "®2/1 ®3/1 matrix 2 1 ¿matrix ⌧", "Error. Mis-matched number of elements"],
    ["[2, 3] matrix = @", "®2/1 ®3/1 matrix 1 2 ¿matrix ⌧", "[-41.7, 114]"],
    ["[2; 3] [4, 5] = @", "®2/1 ®3/1 matrix 2 1 ®4/1 ®5/1 matrix 1 2 ⌧", "(8, 10; 12, 15)"],
    ["matrix ∘ [2; 3] = @", "¿matrix ®2/1 ®3/1 matrix 2 1 ∘", "(4.2, 15; -45.9, 99)"],
    ["matrix ∘ [2, 3] = @", "¿matrix ®2/1 ®3/1 matrix 1 2 ∘", "(4.2, 22.5; -30.6, 99)"],
    [`frameRow["#4"] =@`, `¿frameRow "#4" [] 1`, "0.22"],
    [`frameRow.area = @`, `¿frameRow "area" .`, "0.44"],
    [`barArea["#4"] = @`, `¿barArea "#4" [] 1`, "0.22"],
    [`barArea.area = @`, `¿barArea "area" .`, "0.44"],
    [`("area" ∈ rebar) = @`, '"area" ¿rebar ∈', "true"],
    [`("#3" ∈ rebar) = @`, '"#3" ¿rebar ∈', "true"],
    [`("bogus" ∈ rebar) = @`, '"bogus" ¿rebar ∈', "false"],
    [`unitLessBarArea["#4"] = @`, `¿unitLessBarArea "#4" [] 1`, "0.22"],
    [`unitLessBarArea.area = @`, `¿unitLessBarArea "area" .`, "0.44"],
    ["wideFlanges.W8X31 = @", `¿wideFlanges "W8X31" .`, "``	weight	area	d	bf	tw	tf	Ix	Sx	rx	Iy	Sy	ry\nunit	lbf/ft	in^2	in	in	in	in	in^4	in^3	in	in^4	in^3	in\nW8X31	31	9.13	8	8	0.285	0.435	110	27.5	3.47	37.1	9.27	2.02``"],
    ["wideFlanges[2] = @", `¿wideFlanges ®2/1 [] 1`, "[49; 31; 18]"],
    ["wideFlanges.W8X31.area = @", `¿wideFlanges "W8X31" . "area" .`, "9.13"],
    ["wideFlanges.W8X31.area = @", `¿wideFlanges "W8X31" . "area" .`, "9.13"],
    ["wideFlanges.area.W8X31 = @@ in²", `¿wideFlanges "area" . "W8X31" .`, "9.13 in²"],
    ['wideFlanges["area"].W8X31 = @@ in²', `¿wideFlanges "area" [] 1 "W8X31" .`, "9.13 in²"],
    ['wideFlanges.W8X31["area"] = @', `¿wideFlanges "W8X31" . "area" [] 1`, "9.13"],
    ['wideFlanges["area"]["W8X31"] = @@ in²', `¿wideFlanges "area" [] 1 "W8X31" [] 1`, "9.13 in²"],
    ['wideFlanges["W8X31"]["area"] = @@ in²', `¿wideFlanges "W8X31" [] 1 "area" [] 1`, "9.13 in²"],
    ['wideFlanges["W8X31", "area"] = @@ in²', `¿wideFlanges "W8X31" "area" [] 2`, "9.13 in²"],
    [`wideFlanges[["W10X49"; "W8X31"]]["area", "d"] = @`, `¿wideFlanges "W10X49" "W8X31" matrix 2 1 [] 1 "area" "d" [] 2`, "``area	d\nin^2	in\n14.4	10\n9.13	8``"],
    [`wideFlanges[2:3, 2] = @`, `¿wideFlanges ®2/1 ®3/1 : ®2/1 [] 2`, `[31; 18]`],
    [`wideFlanges[2, 2] = @`, `¿wideFlanges ®2/1 ®2/1 [] 2`, `31`],
    [`wideFlanges.W8X31.end = @`, `¿wideFlanges "W8X31" . "end" .`, "2.02"],
    ['"ab" & "cd" = @', `"ab" "cd" &`, 'abcd'],
    [`1.2 & 3.4 = @`, `®12/10 ®34/10 &`, "[1.2, 3.4]"],
    [`vector & 3.6 = @`, `¿vector ®36/10 &`, "[2.1; -15.3; 11; 3.6]"],
    [`1.2 & vector = @`, `®12/10 ¿vector &`, "[1.2; 2.1; -15.3; 11]"],
    [`vector & vector = @`, `¿vector ¿vector &`, "(2.1, 2.1; -15.3, -15.3; 11, 11)"],
    [`[vector, vector] = @`, `¿vector ¿vector matrix 1 2`, "(2.1, 2.1; -15.3, -15.3; 11, 11)"],
    [`vcat(vector, vector) = @`, `¿vector ¿vector vcat 2`, "[2.1; -15.3; 11; 2.1; -15.3; 11]"],
    [`vector^T & vector^T = @`, `¿vector ¿T ^ ¿vector ¿T ^ &`, "[2.1, -15.3, 11, 2.1, -15.3, 11]"],
    [`vcat(vector^T, vector^T) = @`, `¿vector ¿T ^ ¿vector ¿T ^ vcat 2`, "(2.1, -15.3, 11; 2.1, -15.3, 11)"],
    [`matrix & vector[1:2] = @`, `¿matrix ¿vector ®1/1 ®2/1 : [] 1 &`, "(2.1, 7.5, 2.1; -15.3, 33, -15.3)"],
    [`vcat(matrix, vector[1:2]^T) = @`, `¿matrix ¿vector ®1/1 ®2/1 : [] 1 ¿T ^ vcat 2`, "(2.1, 7.5; -15.3, 33; 2.1, -15.3)"],
    [`vector[1:2] & matrix  = @`, `¿vector ®1/1 ®2/1 : [] 1 ¿matrix &`, "(2.1, 2.1, 7.5; -15.3, -15.3, 33)"],
    [`vcat(vector[1:2]^T, matrix)  = @`, `¿vector ®1/1 ®2/1 : [] 1 ¿T ^ ¿matrix vcat 2`, "(2.1, -15.3; 2.1, 7.5; -15.3, 33)"],
    [`matrix & matrix = @`, `¿matrix ¿matrix &`, "(2.1, 7.5, 2.1, 7.5; -15.3, 33, -15.3, 33)"],
    [`vcat(matrix, matrix) = @`, `¿matrix ¿matrix vcat 2`, "(2.1, 7.5; -15.3, 33; 2.1, 7.5; -15.3, 33)"],
    [`vcat(3, 4) = @`, "®3/1 ®4/1 vcat 2", "[3; 4]"],
    [`vcat(3, 4, 5) = @`, "®3/1 ®4/1 ®5/1 vcat 3", "[3; 4; 5]"],
    [`hcat(3, 4, 5) = @`, "®3/1 ®4/1 ®5/1 hcat 3", "[3, 4, 5]"],
    [`hcat(vector, vector, vector) = @`, `¿vector ¿vector ¿vector hcat 3`, "(2.1, 2.1, 2.1; -15.3, -15.3, -15.3; 11, 11, 11)"],
    [`hcat(vector, 2 vector, 3 vector, vector) = @`, `¿vector ®2/1 ¿vector ⌧ ®3/1 ¿vector ⌧ ¿vector hcat 4`, "(2.1, 4.2, 6.3, 2.1; -15.3, -30.6, -45.9, -15.3; 11, 22, 33, 11)"],
    [`vcat(vector^T, vector^T, vector^T) = @`, `¿vector ¿T ^ ¿vector ¿T ^ ¿vector ¿T ^ vcat 3`, "(2.1, -15.3, 11; 2.1, -15.3, 11; 2.1, -15.3, 11)"],
    [`hcat(vector) = @`, `¿vector hcat 1`, "[2.1; -15.3; 11]"],
    [`hcat("ab", "cd", "ef") = @`, `"ab" "cd" "ef" hcat 3`, "abcdef"],
    [`labeledMatrix((1.2, 3.3; 2.1, 3.2), ["DC", "LC"], ["A1-0", "A2-0"]) = @`, `®12/10 ®33/10 ®21/10 ®32/10 matrix 2 2 "DC" "LC" matrix 1 2 "A1-0" "A2-0" matrix 1 2 labeledMatrix 3`, `(: "", "DC", "LC"; "A1-0", 1.2, 3.3; "A2-0", 2.1, 3.2 :)`],
    [`labeledMatrix([1, 2, 3], ["a", "b", "c"]) = @`, `®1/1 ®2/1 ®3/1 matrix 1 3 "a" "b" "c" matrix 1 3 labeledMatrix 2`, `(: "", "a", "b", "c"; "", 1, 2, 3 :)`],
    [`labeledMatrix(loads.dead, "DC", loads.location) = @`, `¿loads "dead" . "DC" ¿loads "location" . labeledMatrix 3`, `(: "", "DC"; "A1-0", 1.2; "A2-0", 2.1 :)`],
    [`loadCaseBuilder(loads) = @`, `¿loads function loadCaseBuilder 1`, `(: "", "DC", "LC", "SC"; "A1-0", 1.68, 8.97, 10.29; "A2-0", 2.94, 9.29, 9.4 :)`],
    [`labeledMatrix((1, 2; 3, 4), ["a"]) = @`, `®1/1 ®2/1 ®3/1 ®4/1 matrix 2 2 "a" matrix 1 1 labeledMatrix 2`, `Error. The number of column names does not match the size of the matrix.`],
    [`labeledMatrix([1, 2], ["a", "b"], "r", "Location") = @`, `®1/1 ®2/1 matrix 1 2 "a" "b" matrix 1 2 "r" "Location" labeledMatrix 4`, `(: "Location", "a", "b"; "r", 1, 2 :)`],
    [`labeledMatrix([1, 2], ["a", "b"], "r", 5) = @`, `®1/1 ®2/1 matrix 1 2 "a" "b" matrix 1 2 "r" ®5/1 labeledMatrix 4`, `Error. The corner name of a labeledMatrix must be a string.`],
    [`labeledMatrix([1, 2], ["a", "b"], "r", "") = @`, `®1/1 ®2/1 matrix 1 2 "a" "b" matrix 1 2 "r" "" labeledMatrix 4`, `(: "", "a", "b"; "r", 1, 2 :)`],
    [`2 LC + 1 = @`, `®2/1 ¿LC ⌧ ®1/1 +`, `(: "Location", "DC", "LC"; "A1", 3, 5; "A2", 7, 9 :)`],
    [`LC .* LC = @`, `¿LC ¿LC .*`, `(: "Location", "DC", "LC"; "A1", 1, 4; "A2", 9, 16 :)`],
    [`LC^T = @`, `¿LC ¿T ^`, `(: "Location", "A1", "A2"; "DC", 1, 3; "LC", 2, 4 :)`],
    [`(: "Location", "DC", "LC"; "A1-0", 1.2, 3.3; "A2-0", 2.1, 3.2 :) = @`, `"Location" "DC" "LC" "A1-0" ®12/10 ®33/10 "A2-0" ®21/10 ®32/10 labeledMatrixLiteral 3 3 ok`, `(: "Location", "DC", "LC"; "A1-0", 1.2, 3.3; "A2-0", 2.1, 3.2 :)`],
    [`(: "", "DC", "LC"; "", 1.2, 3.3; "", 2.1, 3.2 :) = @`, `"" "DC" "LC" "" ®12/10 ®33/10 "" ®21/10 ®32/10 labeledMatrixLiteral 3 3 ok`, `(: "", "DC", "LC"; "", 1.2, 3.3; "", 2.1, 3.2 :)`],
    [`(: "", "DC", "LC"; "A1", 1, 2 :) = @`, `"" "DC" "LC" "A1" ®1/1 ®2/1 labeledMatrixLiteral 2 3 ok`, `(: "", "DC", "LC"; "A1", 1, 2 :)`],
    [`(: "", "temp"; "", 0; "", 100 :) = @`, `"" "temp" "" ®0/1 "" ®100/1 labeledMatrixLiteral 3 2 ok`, `(: "", "temp"; "", 0; "", 100 :)`],
    [`(: "", "a"; "r", 5 :) = @`, `"" "a" "r" ®5/1 labeledMatrixLiteral 2 2 ok`, `(: "", "a"; "r", 5 :)`],
    [`(: "", "a", "b"; "r", 2 * 3, 1/4 :) = @`, `"" "a" "b" "r" ®2/1 ®3/1 * ®1/1 ®4/1 / labeledMatrixLiteral 2 3 ok`, `(: "", "a", "b"; "r", 6, 0.25 :)`],
    [`(: "", "ok"; "r1", true; "r2", 3 > 4 :) = @`, `"" "ok" "r1" true "r2" ®3/1 ®4/1 > labeledMatrixLiteral 3 2 ok`, `(: "", "ok"; "r1", true; "r2", false :)`],
    [`(: "", "a", "b"; "r", 1:3, 2 :) = @`, `"" "a" "b" "r" ®1/1 ®3/1 : ®2/1 labeledMatrixLiteral 2 3 range`, `Error. A matrix element cannot be a range.`],
    [`(: "", "a", "b"; "r", 1, 2, 3 :) = @`, `"" "a" "b" "r" ®1/1 ®2/1 ®3/1 labeledMatrixLiteral 2 3 ragged`, `Error. Mis-matched number of elements`],
    [`(: "", "a", "b" :) = @`, `"" "a" "b" labeledMatrixLiteral 1 3 ok`, `Error. A labeled matrix literal needs a header row and at least one row and column of data.`],
    [`(: "", "a"; "r" :) = @`, `"" "a" "r" labeledMatrixLiteral 2 2 ragged`, `Error. Mis-matched number of elements`],
    [`(: "", "a", "b"; 5, 1, 2 :) = @`, `"" "a" "b" ®5/1 ®1/1 ®2/1 labeledMatrixLiteral 2 3 ok`, `Error. Each name in a labeled matrix must be a string.`],
    [`(: "M", "A", "B"; "a", 1, 2; "b", 3, 4 :) = @`, `"M" "A" "B" "a" ®1/1 ®2/1 "b" ®3/1 ®4/1 labeledMatrixLiteral 3 3 ok`, `(: "M", "A", "B"; "a", 1, 2; "b", 3, 4 :)`],
    [`(: "", "a", "b"; "r", 1, "x" :) = @`, `"" "a" "b" "r" ®1/1 "x" labeledMatrixLiteral 2 3 ok`, `Error. All the data elements of a labeled matrix must be of the same type, and none may be a vector or matrix.`],
    [`(: "", "DC"; "", 1; "", 2 :) 'kips' = @@ kips`, `"" "DC" "" ®1/1 "" ®2/1 labeledMatrixLiteral 3 2 ok applyUnit kips`, `(: "", "DC"; "", 1; "", 2 :) kips`],
    [`(: "", "a"; "r", 1 'kips' :) = @@ kips`, `"" "a" "r" ®1/1 applyUnit kips labeledMatrixLiteral 2 2 ok`, `Error. Matrix elements cannot contain a unit. Write the unit outside the matrix. kips`],
    [`2 (: "", "a"; "r", 3 :) = @`, `®2/1 "" "a" "r" ®3/1 labeledMatrixLiteral 2 2 ok ⌧`, `(: "", "a"; "r", 6 :)`],
    [`(1:3, 2; 4, 5) = @`, `®1/1 ®3/1 : ®2/1 ®4/1 ®5/1 rangeInMatrix`, `Error. A matrix element cannot be a range.`],
    [`[1, 2:3] = @`, `®1/1 ®2/1 ®3/1 : rangeInMatrix`, `Error. A matrix element cannot be a range.`],
    [`[1:3] = @`, `®1/1 ®3/1 : matrix 1 1`, `[1; 2; 3]`],
    [`max((1, 5; 2, 4)) = @`, `®1/1 ®5/1 ®2/1 ®4/1 matrix 2 2 max 1`, `5`],
    [`sum((1, 5; 2, 4)) = @`, `®1/1 ®5/1 ®2/1 ®4/1 matrix 2 2 sum 1`, `12`],
    [`(1, 5; 2, 4) < (2, 2; 2, 2) = @`, `®1/1 ®5/1 ®2/1 ®4/1 matrix 2 2 ®2/1 ®2/1 ®2/1 ®2/1 matrix 2 2 <`, `(true, false; false, false)`],
    [`LP + 1 = @`, `¿LP ®1/1 +`, `(: "", "DC", "LC", "SC"; "A1-0", 2.2, 4.3, 5.5; "A2-0", 3.1, 4.2, 4.3 :)`],
    [`1 - LP = @`, `®1/1 ¿LP -`, `(: "", "DC", "LC", "SC"; "A1-0", -0.2, -2.3, -3.5; "A2-0", -1.1, -2.2, -2.3 :)`],
    [`LP - LQ = @`, `¿LP ¿LQ -`, `(: "", "DC", "LC", "SC"; "A1-0", 0.2, 2.3, 3.5; "A2-0", 0.1, 1.2, 1.3 :)`],
    [`LP + LR = @`, `¿LP ¿LR +`, `Error. The labels of the two labeled matrices do not match.`],
    [`-LP = @`, `¿LP ~`, `(: "", "DC", "LC", "SC"; "A1-0", -1.2, -3.3, -4.5; "A2-0", -2.1, -3.2, -3.3 :)`],
    [`2 LP = @`, `®2/1 ¿LP ⌧`, `(: "", "DC", "LC", "SC"; "A1-0", 2.4, 6.6, 9; "A2-0", 4.2, 6.4, 6.6 :)`],
    [`LP / 2 = @`, `¿LP ®2/1 /`, `(: "", "DC", "LC", "SC"; "A1-0", 0.6, 1.65, 2.25; "A2-0", 1.05, 1.6, 1.65 :)`],
    [`LP .* LQ = @`, `¿LP ¿LQ .*`, `(: "", "DC", "LC", "SC"; "A1-0", 1.2, 3.3, 4.5; "A2-0", 4.2, 6.4, 6.6 :)`],
    [`LP ∘ LQ = @`, `¿LP ¿LQ ∘`, `(: "", "DC", "LC", "SC"; "A1-0", 1.2, 3.3, 4.5; "A2-0", 4.2, 6.4, 6.6 :)`],
    [`LP × LQ = @`, `¿LP ¿LQ ×`, `Error. Cross product can be performed only on three-vectors. Use .* or ∘ if you want element-wise multiplication.`],
    [`(: "", "x"; "a", 1; "b", 2; "c", 3 :) × (: "", "x"; "a", 4; "b", 5; "c", 6 :) = @`, `"" "x" "a" ®1/1 "b" ®2/1 "c" ®3/1 labeledMatrixLiteral 4 2 ok "" "x" "a" ®4/1 "b" ®5/1 "c" ®6/1 labeledMatrixLiteral 4 2 ok ×`, `[-3; 6; -3]`],
    [`(: "", "x"; "a", 1; "b", 2; "c", 3 :) × [4; 5; 6] = @`, `"" "x" "a" ®1/1 "b" ®2/1 "c" ®3/1 labeledMatrixLiteral 4 2 ok ®4/1 ®5/1 ®6/1 matrix 3 1 ×`, `[-3; 6; -3]`],
    [`2 × LN = @`, `®2/1 ¿LN ×`, `(: "", "a", "b"; "", 2, 4; "", 8, 10 :)`],
    [`[1; 2; 3] × [4; 5; 6] = @`, `®1/1 ®2/1 ®3/1 matrix 3 1 ®4/1 ®5/1 ®6/1 matrix 3 1 ×`, `[-3; 6; -3]`],
    [`LP LQ = @`, `¿LP ¿LQ ⌧`, `Error. Mis-matched number of elements`],
    [`LN LN = @`, `¿LN ¿LN ⌧`, `(9, 12; 24, 33)`],
    [`LN LV = @`, `¿LN ¿LV ⌧`, `[7.5; 21]`],
    [`LS (0.5; 1.25) 'in' = @@ kips`, `¿LS ®5/10 ®125/100 matrix 2 1 applyUnit in ⌧`, `[-25; 200] kips`],
    [`LP (1; 1; 1) = @`, `¿LP ®1/1 ®1/1 ®1/1 matrix 3 1 ⌧`, `[9; 8.6]`],
    [`(1, 1) LN = @`, `®1/1 ®1/1 matrix 1 2 ¿LN ⌧`, `[5, 7]`],
    [`(1, 2; 4, 5) (1, 2; 4, 5) = @`, `®1/1 ®2/1 ®4/1 ®5/1 matrix 2 2 ®1/1 ®2/1 ®4/1 ®5/1 matrix 2 2 ⌧`, `(9, 12; 24, 33)`],
    [`(1, 2) (1, 2, 3; 4, 5, 6) = @`, `®1/1 ®2/1 matrix 1 2 ®1/1 ®2/1 ®3/1 ®4/1 ®5/1 ®6/1 matrix 2 3 ⌧`, `[9, 12, 15]`],
    [`LP · LQ = @`, `¿LP ¿LQ ·`, `26.2`],
    [`(: "", "x"; "a", 1; "b", 2; "c", 3 :) · (: "", "x"; "a", 4; "b", 5; "c", 6 :) = @`, `"" "x" "a" ®1/1 "b" ®2/1 "c" ®3/1 labeledMatrixLiteral 4 2 ok "" "x" "a" ®4/1 "b" ®5/1 "c" ®6/1 labeledMatrixLiteral 4 2 ok ·`, `32`],
    [`LV · LV = @`, `¿LV ¿LV ·`, `11.25`],
    [`LP / LQ = @`, `¿LP ¿LQ /`, `(: "", "DC", "LC", "SC"; "A1-0", 1.2, 3.3, 4.5; "A2-0", 1.05, 1.6, 1.65 :)`],
    [`LN^(-1) = @`, `¿LN ®-1/1 ^`, `(-1.66666666666667, 0.666666666666667; 1.33333333333333, -0.333333333333333)`],
    [`LN .^ (-1) = @`, `¿LN ®-1/1 .^`, `(: "", "a", "b"; "", 1, 0.5; "", 0.25, 0.2 :)`],
    [`LN^(-1) (1; 2) = @`, `¿LN ®-1/1 ^ ®1/1 ®2/1 matrix 2 1 ⌧`, `[-0.333333333333333; 0.666666666666667]`],
    [`LN * (1; 1) = @`, `¿LN ®1/1 ®1/1 matrix 2 1 *`, `[3; 9]`],
    [`LN * LN = @`, `¿LN ¿LN *`, `(9, 12; 24, 33)`],
    [`LC * LN = @`, `¿LC ¿LN *`, `(9, 12; 19, 26)`],
    [`2 * LN = @`, `®2/1 ¿LN *`, `(: "", "a", "b"; "", 2, 4; "", 8, 10 :)`],
    [`(1, 2; 3, 4) .* (1, 2; 3, 4) = @`, `®1/1 ®2/1 ®3/1 ®4/1 matrix 2 2 ®1/1 ®2/1 ®3/1 ®4/1 matrix 2 2 .*`, `(1, 4; 9, 16)`],
    [`(1, 2; 4, 5) .^ (-1) = @`, `®1/1 ®2/1 ®4/1 ®5/1 matrix 2 2 ®-1/1 .^`, `(1, 0.5; 0.25, 0.2)`],
    [`LP^2 = @`, `¿LP ®2/1 ^`, `(: "", "DC", "LC", "SC"; "A1-0", 1.44, 10.89, 20.25; "A2-0", 4.41, 10.24, 10.89 :)`],
    [`2^LN = @`, `®2/1 ¿LN ^`, `(: "", "a", "b"; "", 2, 4; "", 16, 32 :)`],
    [`LP + LM = @`, `¿LP ¿LM +`, `(: "", "DC", "LC", "SC"; "A1-0", 11.2, 23.3, 34.5; "A2-0", 42.1, 53.2, 63.3 :)`],
    [`LP .* LM = @`, `¿LP ¿LM .*`, `(: "", "DC", "LC", "SC"; "A1-0", 12, 66, 135; "A2-0", 84, 160, 198 :)`],
    [`LP + [1, 2, 3] = @`, `¿LP ®1/1 ®2/1 ®3/1 matrix 1 3 +`, `Error. A labeled matrix can combine only with a scalar, a matrix of the same size, or a labeled matrix with the same labels.`],
    [`LP^T = @`, `¿LP ¿T ^`, `(: "", "A1-0", "A2-0"; "DC", 1.2, 2.1; "LC", 3.3, 3.2; "SC", 4.5, 3.3 :)`],
    [`transpose(LP) = @`, `¿LP transpose`, `(: "", "A1-0", "A2-0"; "DC", 1.2, 2.1; "LC", 3.3, 3.2; "SC", 4.5, 3.3 :)`],
    [`LN^T = @`, `¿LN ¿T ^`, `Error. A labeled matrix without row names cannot be transposed.`],
    [`sqrt(LN) = @`, `¿LN sqrt`, `(: "", "a", "b"; "", 1, 1.4142135623731; "", 2, 2.23606797749979 :)`],
    [`abs(-LN) = @`, `¿LN ~ abs`, `(: "", "a", "b"; "", 1, 2; "", 4, 5 :)`],
    [`round(LP) = @`, `¿LP round`, `(: "", "DC", "LC", "SC"; "A1-0", 1, 3, 5; "A2-0", 2, 3, 3 :)`],
    [`max(LP) = @`, `¿LP max 1`, `4.5`],
    [`min(LP) = @`, `¿LP min 1`, `1.2`],
    [`sum(LP) = @`, `¿LP sum 1`, `17.6`],
    [`LP ≤ 4 = @`, `¿LP ®4/1 ≤`, `(: "", "DC", "LC", "SC"; "A1-0", true, true, false; "A2-0", true, true, true :)`],
    [`LP > LQ = @`, `¿LP ¿LQ >`, `(: "", "DC", "LC", "SC"; "A1-0", true, true, true; "A2-0", true, true, true :)`],
    [`(LP < 4) and (LP > 2) = @`, `¿LP ®4/1 < ¿LP ®2/1 > and`, `(: "", "DC", "LC", "SC"; "A1-0", false, true, false; "A2-0", true, true, true :)`],
    [`|LP| = @`, `¿LP |`, `Error. | is not available for a labeled matrix.`],
    [`LP & 1 = @`, `¿LP ®1/1 &`, `Error. & is not available for a labeled matrix.`],
    [`hcat(LP, LP) = @`, `¿LP ¿LP hcat 2`, `Error. hcat is not available for a labeled matrix.`],
    [`LP[1, 2] = @`, `¿LP ®1/1 ®2/1 [] 2`, `3.3`],
    [`LV + 1 = @`, `¿LV ®1/1 +`, `(: "", "axial"; "A1-0", 2.5; "A2-0", 4 :)`],
    [`LV .* [2; 3] = @`, `¿LV ®2/1 ®3/1 matrix 2 1 .*`, `(: "", "axial"; "A1-0", 3; "A2-0", 9 :)`],
    [`LK + LK = @@ kips`, `¿LK ¿LK +`, `(: "", "DC", "LC"; "A1", 2.4, 6.6; "A2", 4.2, 6.4 :) kips`],
    [`LK + LK = @@ kN`, `¿LK ¿LK +`, `(: "", "DC", "LC"; "A1", 10.6757318766252, 29.3582626607193; "A2", 18.6825307840941, 28.4686183376672 :) kN`],
    [`LK * 2 'ft' = @@ kip·ft`, `¿LK ®2/1 applyUnit ft *`, `(: "", "DC", "LC"; "A1", 2.4, 6.6; "A2", 4.2, 6.4 :) kip·ft`],
    [`LK + 1 = @@ kips`, `¿LK ®1/1 +`, `Error. Adding incompatible units. kips`],
    [`LK ≤ 3 'kips' = @@`, `¿LK ®3/1 applyUnit kips ≤`, `(: "", "DC", "LC"; "A1", true, false; "A2", true, false :)`],
    [`@test LP ≤ 5`, `¿LP ®5/1 ≤`, `LP ≤ 5, ok ✓`],
    [`@test LP ≤ 3.25`, `¿LP ®325/100 ≤`, `LP ≤ 3.25, (: "", "DC", "LC", "SC"; "A1-0", "ok", "ng", "ng"; "A2-0", "ok", "ok", "ng" :)`],
    [`@test LN < 3`, `¿LN ®3/1 <`, `LN < 3, (: "", "a", "b"; "", "ok", "ok"; "", "ng", "ng" :)`],
    [`@@test LK ≤ 3 'kips'`, `¿LK ®3/1 applyUnit kips ≤`, `LK ≤ 3 'kips', (: "", "DC", "LC"; "A1", "ok", "ng"; "A2", "ok", "ng" :)`],
    [`@@test LK ≤ 20 'kN'`, `¿LK ®20/1 applyUnit kN ≤`, `LK ≤ 20 'kN', ok ✓`],
    [`LP.DC = @`, `¿LP "DC" .`, `[1.2; 2.1]`],
    [`LP["DC"] = @`, `¿LP "DC" [] 1`, `[1.2; 2.1]`],
    [`LP["A1-0"] = @`, `¿LP "A1-0" [] 1`, `[1.2, 3.3, 4.5]`],
    [`LP["A1-0", "DC"] = @`, `¿LP "A1-0" "DC" [] 2`, `1.2`],
    [`LP["A1-0", 2] = @`, `¿LP "A1-0" ®2/1 [] 2`, `3.3`],
    [`LP[1, "SC"] = @`, `¿LP ®1/1 "SC" [] 2`, `4.5`],
    [`LP[2, 1] = @`, `¿LP ®2/1 ®1/1 [] 2`, `2.1`],
    [`LP[2] = @`, `¿LP ®2/1 [] 1`, `[2.1, 3.2, 3.3]`],
    [`LP[:, 2] = @`, `¿LP  ®1/1 "∞" : ®2/1 [] 2`, `[3.3; 3.2]`],
    [`LP[1:2, 2] = @`, `¿LP ®1/1 ®2/1 : ®2/1 [] 2`, `[3.3; 3.2]`],
    [`LP.DC[2] = @`, `¿LP "DC" . ®2/1 [] 1`, `2.1`],
    [`LC.A2.DC = @`, `¿LC "A2" . "DC" .`, `3`],
    [`LC.DC.A2 = @`, `¿LC "DC" . "A2" .`, `3`],
    [`LC.A2["LC"] = @`, `¿LC "A2" . "LC" [] 1`, `4`],
    [`LC.LC["A2"] = @`, `¿LC "LC" . "A2" [] 1`, `4`],
    [`LP["A1-0"].SC = @`, `¿LP "A1-0" [] 1 "SC" .`, `4.5`],
    [`LP.SC["A2-0"] = @`, `¿LP "SC" . "A2-0" [] 1`, `3.3`],
    [`LP["A1-0"]["SC"] = @`, `¿LP "A1-0" [] 1 "SC" [] 1`, `4.5`],
    [`LP["SC"]["A1-0"] = @`, `¿LP "SC" [] 1 "A1-0" [] 1`, `4.5`],
    [`LC.A2.DC + 1 = @`, `¿LC "A2" . "DC" . ®1/1 +`, `4`],
    [`LX.X.c = @`, `¿LX "X" . "c" .`, `2`],
    [`LX.r.X = @`, `¿LX "r" . "X" .`, `3`],
    [`LX.X.X = @`, `¿LX "X" . "X" .`, `1`],
    [`LC.A1.XY = @`, `¿LC "A1" . "XY" .`, `Error. No row or column named “XY” in this labeled matrix.`],
    [`LC.XY.DC = @`, `¿LC "XY" . "DC" .`, `Error. No row or column named “XY” in this labeled matrix.`],
    [`LK.A2.LC = @@ kN`, `¿LK "A2" . "LC" .`, `14.2343091688336 kN`],
    [`LC.Location = @`, `¿LC "Location" .`, `[A1; A2]`],
    [`LX["X"] = @`, `¿LX "X" [] 1`, `[1; 3]`],
    [`LX["c"] = @`, `¿LX "c" [] 1`, `[2; 4]`],
    [`LP["XY"] = @`, `¿LP "XY" [] 1`, `Error. No row or column named “XY” in this labeled matrix.`],
    [`LP["A1-0", "XY"] = @`, `¿LP "A1-0" "XY" [] 2`, `Error. No row or column named “XY” in this labeled matrix.`],
    [`LN[2, "b"] = @`, `¿LN ®2/1 "b" [] 2`, `5`],
    [`LV.axial = @`, `¿LV "axial" .`, `[1.5; 3]`],
    [`LV["A1-0"] = @`, `¿LV "A1-0" [] 1`, `1.5`],
    [`LW.y = @`, `¿LW "y" .`, `2`],
    [`LW["r"] = @`, `¿LW "r" [] 1`, `[1, 2, 3]`],
    [`LK.LC = @@ kN`, `¿LK "LC" .`, `[14.6791313303597; 14.2343091688336] kN`],
    [`LK["A1", "DC"] = @@ kN`, `¿LK "A1" "DC" [] 2`, `5.3378659383126 kN`],
    [`LP[1:2:3, 2] = @`, `¿LP ®1/1 ®2/1 : ®3/1 : ®2/1 [] 2`, `Error. A range used as an index cannot have a step. Write it as start:end.`],
    [`MS[1:2, 1:2:3] = @`, `¿MS ®1/1 ®2/1 : ®1/1 ®2/1 : ®3/1 : [] 2`, `Error. A range used as an index cannot have a step. Write it as start:end.`],
    [`MS[1:2:3, 2] = @`, `¿MS ®1/1 ®2/1 : ®3/1 : ®2/1 [] 2`, `Error. A range used as an index cannot have a step. Write it as start:end.`],
    [`VS[1:2:5] = @`, `¿VS ®1/1 ®2/1 : ®5/1 : [] 1`, `Error. A range used as an index cannot have a step. Write it as start:end.`],
    [`MS[1:2, 1:3] = @`, `¿MS ®1/1 ®2/1 : ®1/1 ®3/1 : [] 2`, `(1, 2, 3; 5, 6, 7)`],
    [`MS[:, 2] = @`, `¿MS  ®1/1 "∞" : ®2/1 [] 2`, `[2; 6; 10]`],
    [`VS[2:4] = @`, `¿VS ®2/1 ®4/1 : [] 1`, `[2; 3; 4]`],
    [`max(LK) = @@ kips`, `¿LK max 1`, `3.3 kips`],
    [`rebar & radius = @`, `¿rebar ¿radius &`, "``	diameter	area	radius\nunit	in	in²	in\n#3	0.375	0.11	0.375\n#4	0.5	0.2	0.25\n#5	0.625	0.31	0.3125\n#6	0.75	0.44	0.375``"],
    ["2 frameRow = @", `®2/1 ¿frameRow ⌧`, "``#4	#5	area\n0.44	0.62	0.88``"],
    // Maps and data frames can only be multiplied by a unit-less number.
    ["frameRow + [1; 2; 3] = @", "¿frameRow ®1/1 ®2/1 ®3/1 matrix 3 1 +", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["frameRow * 2 = @", "¿frameRow ®2/1 *", "``#4\t#5\tarea\n0.44\t0.62\t0.88``"],
    ["frameRow / 2 = @", "¿frameRow ®2/1 /", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["-frameRow = @", "¿frameRow ~", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["abs(frameRow) = @", "¿frameRow abs", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["round(frameRow, 1) = @", "¿frameRow ®1/1 roundn", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["frameRow ≤ 1 = @", "¿frameRow ®1/1 ≤", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["sum(frameRow) = @", "¿frameRow sum 1", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["frameRow^2 = @", "¿frameRow ®2/1 ^", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["frameRow * [1; 2; 3] = @", "¿frameRow ®1/1 ®2/1 ®3/1 matrix 3 1 *", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["2 'kips' frameRow = @@", "®2/1 applyUnit kips ¿frameRow ⌧", "Error. A map can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["2 barArea = @@ in2", "®2/1 ¿barArea ⌧", "``#4\t#5\tarea\n0.44\t0.62\t0.88`` in2"],
    ["barArea * 2 = @@ in2", "¿barArea ®2/1 *", "``#4\t#5\tarea\n0.44\t0.62\t0.88`` in2"],
    ["barArea & extraArea = @@ in2", "¿barArea ¿extraArea &", "``#4\t#5\tarea\textraArea\n0.22\t0.31\t0.44\t0.6`` in2"],
    ["extraArea & barArea = @@ in2", "¿extraArea ¿barArea &", "``extraArea\t#4\t#5\tarea\n0.6\t0.22\t0.31\t0.44`` in2"],
    ["hcat(barArea, extraArea) = @@ in2", "¿barArea ¿extraArea hcat 2", "``#4\t#5\tarea\textraArea\n0.22\t0.31\t0.44\t0.6`` in2"],
    ["barArea & L = @@ in2", "¿barArea ¿L &", "Error. Appending incompatible units. in2"],
    ["frameRow & 5 = @", "¿frameRow ®5/1 &", "Error. Can not append a value without a variable name"],
    ["vcat(barArea, extraArea) = @", "¿barArea ¿extraArea vcat 2", "Error. Unmatched dimensions."],
    ["lmap & loadVec = @@ kips", "¿lmap ¿loadVec &", "``\tA\tB\tloadVec\na\t1\t2\t5\nb\t3\t4\t6`` kips"],
    ["loadVec & lmap = @@ kips", "¿loadVec ¿lmap &", "``\tloadVec\tA\tB\na\t5\t1\t2\nb\t6\t3\t4`` kips"],
    ["lmap & extraArea = @", "¿lmap ¿extraArea &", "Error. Mis-matched number of elements"],
    ["2 lmap = @@ kN", "®2/1 ¿lmap ⌧", "``\tA\tB\na\t8.896443230521\t17.792886461042\nb\t26.689329691563\t35.585772922084`` kN"],
    ["2 wf = @", "®2/1 ¿wf ⌧", "``\tA\tw\n\tin²\tlbf/ft\nW8X31\t18.3\t62\nW8X18\t10.5\t36``"],
    ["wf * 2 = @", "¿wf ®2/1 *", "``\tA\tw\n\tin²\tlbf/ft\nW8X31\t18.3\t62\nW8X18\t10.5\t36``"],
    ["1.5 wf = @", "®15/10 ¿wf ⌧", "``\tA\tw\n\tin²\tlbf/ft\nW8X31\t13.7\t47\nW8X18\t7.89\t27``"],
    ["wf / 2 = @", "¿wf ®2/1 /", "Error. A data frame can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["-wf = @", "¿wf ~", "Error. A data frame can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["wf + 1 = @", "¿wf ®1/1 +", "Error. A data frame can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["2 'kips' wf = @@", "®2/1 applyUnit kips ¿wf ⌧", "Error. A data frame can only be multiplied by a unit-less number. For other math, use a labeled matrix."],
    ["length(frameRow) = @", "¿frameRow length", "3"],
    ["length(lmap) = @", "¿lmap length", "4"],
    ["length(barArea) = @", "¿barArea length", "3"],
    // A unit on a non-numeric result is an error, not a crash.
    ["[true, false] = @@ kips", "true false matrix 1 2", "Error. Only a numeric result can have a unit. kips"],
    ["\"abc\" = @@ kips", "\"abc\"", "Error. Only a numeric result can have a unit. kips"],
    ["2 > 1 = @@ kips", "®2/1 ®1/1 >", "Error. Only a numeric result can have a unit. kips"],
    [`100 '°C' = @@ °F`, `®100/1 applyUnit °C`, `212 °F`],
    [`(0, 100; 20, 37) '°C' = @@ °F`, `®0/1 ®100/1 ®20/1 ®37/1 matrix 2 2 applyUnit °C`, `(32, 212; 68, 98.6) °F`],
    [`[32; 212] '°F' = @@ °C`, `®32/1 ®212/1 matrix 2 1 applyUnit °F`, `[0; 100] °C`],
    [`labeledMatrix([32; 212] '°F', "temp") = @@ °C`, `®32/1 ®212/1 matrix 2 1 applyUnit °F "temp" labeledMatrix 2`, `(: "", "temp"; "", 0; "", 100 :) °C`],
    [`[273.15; 373.15] 'K' = @@ °C`, `®27315/100 ®37315/100 matrix 2 1 applyUnit K`, `[0; 100] °C`],
    [`labeledMatrix((273.15, 373.15) 'K', ["a", "b"]) = @@ °C`, `®27315/100 ®37315/100 matrix 1 2 applyUnit K "a" "b" matrix 1 2 labeledMatrix 2`, `(: "", "a", "b"; "", 0, 100 :) °C`],
    [`(2)(4) + 1 = @`, `®2/1 ®4/1 ⌧ ®1/1 +`, "9"],
    [`(2) (4) + 1 = @`, `®2/1 ®4/1 ⌧ ®1/1 +`, "9"],
    ["{ 5 if n == 10; 0 otherwise } = @", `¿n ®10/1 == true cases 2 ®5/1 ®0/1`, "5"],
    ["√4 = @", `®4/1 √`, "2"],
    ["[1:3...] = @", `®1/1 ®3/1 : matrix 1 1`, "[1; 2; 3]"],
    ["num³ √9 = @", `¿num ®3/1 ^ ®9/1 √ ⌧`, "222.264"],
    [`abs(0.5) num = @`, `®5/10 abs ¿num ⌧`, "2.1"],
    [`num (1/4) = @`, `¿num ®1/1 ®4/1 / ⌧`, "1.05"],
    [`num² (1/4) = @`, `¿num ®2/1 ^ ®1/1 ®4/1 / ⌧`, "4.41"],
    [`num.name = @`, `¿num "name" .`, "Error. Cannot call a property from variable \"num\" because it has no properties."],
    [`real(z1) = @`, `¿z1 real`, "2.34"],
    [`imag(z1) = @`, `¿z1 imag`, "-5.67"],
    [`|z1| = @`, `¿z1 |`, "6.13388131609995"],
    [`angle(z1) = @`, `¿z1 angle`, "-1.17939119866969"],
    [`angle(z1) = @@°`, `¿z1 angle`, "-67.5741380786482°"],
    [`conj(z1) = @`, `¿z1 conj`, `2.34 + j 5.67`],
    [`z1 + z2 = @`, `¿z1 ¿z2 +`, `-7.86 + j 3.93`],
    [`z1 - z2 = @`, `¿z1 ¿z2 -`, `12.54 - j 15.27`],
    [`z1 * z2 = @`, `¿z1 ¿z2 *`, `30.564 + j 80.298`],
    [`z1 / z2 = @`, `¿z1 ¿z2 /`, `-0.399082568807339 + j 0.180275229357798`],
    [`exp(z1) = @`, `¿z1 exp`, "8.48997358364912 + j 5.9741460578346"],
    [`z1^z2 = @`, `¿z1 ¿z2 ^`, `-0.000298758431332015 - j 0.000701551058304068`],
    [`e^z1 = @`, `®27182818284590452353602874713527/10000000000000000000000000000000 ¿z1 ^`, `8.48997358364912 + j 5.9741460578346`],
    [`z1^2 = @`, `¿z1 ®2/1 ^`, `-26.6733 - j 26.5356`],
    [`log(z1) = @`, `¿z1 log`, "1.8138277169721 - j 1.17939119866969"],
    [`sin(z1) = @`, `¿z1 sin`, `104.191039452235 + j 100.867493660997`],
    [`cos(z1) = @`, `¿z1 cos`, `-100.869891869637 + j 104.188562282423`],
    [`tan(z1) = @`, `¿z1 tan`, `-0.0000237630984835444 - j 1.00000076964914`],
    [`sec(z1) = @`, `¿z1 sec`, `-0.00479647799229388 - j 0.00495428454193483`],
    [`csc(z1) = @`, `¿z1 csc`, `0.0049543947050827 - j 0.00479635656901285`],
    [`cot(z1) = @`, `¿z1 cot`, `-0.0000237630618916713 + j 0.999999229786767`],
    [`acos(z1) = @`, `¿z1 acos`, `1.18401194128206 + j 2.51168447526487`],
    [`asin(z1) = @`, `¿z1 asin`, `0.386784385512841 - j 2.51168447526487`],
    [`atan(z1) = @`, `¿z1 atan`, `1.507249055069 - j 0.151248494468883`],
    [`asec(z1) = @`, `¿z1 asec`, `1.50926098758867 - j 0.150417594430335`],
    [`acsc(z1) = @`, `¿z1 acsc`, `0.0615353392062235 + j 0.150417594430335`],
    [`acot(z1) = @`, `¿z1 acot`, `0.0635472717258978 + j 0.151248494468883`],
    [`sinh(z1) = @`, `¿z1 sinh`, `4.20559750043281 + j 3.0147901210343`],
    [`cosh(z1) = @`, `¿z1 cosh`, `4.2843760832163 + j 2.9593559368003`],
    [`tanh(z1) = @`, `¿z1 tanh`, `0.993602208058447 + j 0.017357843091781`],
    [`acosh(z1) = @`, `¿z1 acosh`, `2.51168447526487 - j 1.18401194128206`],
    [`asinh(z1) = @`, `¿z1 asinh`, `2.5022646683643 - j 1.17463800510206`],
    [`atanh(z1) = @`, `¿z1 atanh`, `0.0608824294425492 - j 1.42066283698233`],
    [`asech(z1) = @`, `¿z1 asech`, `0.150417594430335 + j 1.50926098758867`],
    [`acsch(z1) = @`, `¿z1 acsch`, `0.0628676963183102 + j 0.150975247719299`],
    [`acoth(z1) = @`, `¿z1 acoth`, `0.0608824294425491 + j 0.150133489812563`],
    [`2 (4∠30°) = @@`, `®2/1 ®4/1 ®30/1 applyUnit ° ∠ ⌧`, "6.92820323027551 + j 4"],
    [`⎿33.2⏌ = @`, `®332/10 ⎿⏌`, `33`],
    [`testFor(1, 3) = @`, `®1/1 ®3/1 function testFor 2`, `6`],
    [`reverse("abc") = @`, `"abc" function reverse 1`, "cba"],
    [`sumVec(vector) = @`, `¿vector function sumVec 1`, `-2.2`],
    [`testWhile(3) = @`, `®3/1 function testWhile 1`, `6`],
    [`testBreak() = @`, `function testBreak 0`, `6`],
    [`testThrow() = @`, `function testThrow 0`, `Error.`],
    [`2 'ft' + 3 'inch' = @@ inch`, `®2/1 applyUnit ft ®3/1 applyUnit inch +`, '27 inch'],
    [`1micron = @@ m`, "®1/1 applyUnit micron", "0.000001 m"],
    [`2ft + 3inch = @@ inch`, `®2/1 applyUnit ft ®3/1 applyUnit inch +`, '27 inch'],
    [`2 'ft' + 3 'inch' = @@ V`, `®2/1 applyUnit ft ®3/1 applyUnit inch +`, 'Error. Calculated units are not compatible with the desired result unit: V'],
    [`[1; 2] < [2; 4] = @`, `®1/1 ®2/1 matrix 2 1 ®2/1 ®4/1 matrix 2 1 <`, `[true; true]`],
    [`[3; 2] < [2; 4] = @`, `®3/1 ®2/1 matrix 2 1 ®2/1 ®4/1 matrix 2 1 <`, `[false; true]`],
    [`{"Good" if [1; 2] < [2; 4]; "Bad" otherwise} = @`, `®1/1 ®2/1 matrix 2 1 ®2/1 ®4/1 matrix 2 1 < true cases 2 "Good" "Bad"`, "Good"],
    [`{"Good" if [3; 2] < [2; 4]; "Bad" otherwise} = @`, `®3/1 ®2/1 matrix 2 1 ®2/1 ®4/1 matrix 2 1 < true cases 2 "Good" "Bad"`, "Bad"],
    [`accumulate([2; 3; 0; 4]) = @`, `®2/1 ®3/1 ®0/1 ®4/1 matrix 4 1 accumulate 1`, `[2; 5; 5; 9]`],
    [`cos⁻¹ 0.5 = @`, "®5/10 acos", "1.0471975511966"],
    [`cos^(-1) 0.5 = @`, "®5/10 acos", "1.0471975511966"],
    [`gamma(5) = @`, "®5/1 gamma", "24"],
    [`Γ(5) = @`, "®5/1 Γ", "24"],
    [`factorial(4) = @`, "®4/1 factorial", "24"],
    [`lgamma(5) = @`, "®5/1 lgamma", "3.17805383034795"],
    [`lfact(4) = @`, "®4/1 lfact", "3.17805383034795"],
    [`isnan("five") = @`, `⁅isnan "five" isnan`, "true"],
    [`isnan(5) = @`, `⁅isnan ®5/1 isnan`, "false"],
    [`divByZero = 1/0 = @`, `¿divByZero ®1/1 ®0/1 / =`, "Error. Divide by zero."],
    [`isnan(divByZero) = @`, `⁅isnan ¿divByZero isnan`, "true"],
    [`isnan(divByZero + 1) = @`, `⁅isnan ¿divByZero ®1/1 + isnan`, "true"],
    [`isnan(noSuchVariable) = @`, `⁅isnan ¿noSuchVariable isnan`, "true"],
    [`isnan(num + 1) = @`, `⁅isnan ¿num ®1/1 + isnan`, "false"],
    [`Char(87) = @`, "®87/1 Char", "W"],
    [`!true = @`, "true ¬", "false"],
    [`true && false = @`, "true false &&", "false"],
    [`true == false = @`, "true false ==", "false"],
    [`true = false = @`, "true false =", 'Error. Use "==" instead of "=" to check for equality.'],
    ["true or false = @", "true false or", "true"],
    ["true || false = @", "true false ||", "true"],
    ["ceil(4.5) = @", "®45/10 ceil", "5"],
    ["floor(-4.5) = @", "®-45/10 floor", "-5"],
    [`matrix2table(matrix, ["D", "L"], ["A", "B"]) = @`, `¿matrix "D" "L" matrix 1 2 "A" "B" matrix 1 2 matrix2table 3`, "``\tD\tL\nA\t2.1\t7.5\nB\t-15.3\t33``"],
    [`@test 2 < 3`, "®2/1 ®3/1 <", "2 < 3, ok ✓"],
    [`@test 2 > 3`, "®2/1 ®3/1 >", "2 !> 3, n.g."],
    [`sum(matrix, 2) = @`, "¿matrix ®2/1 sum 2", "[9.6; 17.7]"],
    [`ones(2, 3) = @`, "®2/1 ®3/1 ones", "(1, 1, 1; 1, 1, 1)"],
    [`findfirst([false; false; true; false]) = @`, "false false true false matrix 4 1 findfirst 1", "3"],
    [`findfirst(4, [1; 3; 4; 6; 3]) = @`, "®4/1 ®1/1 ®3/1 ®4/1 ®6/1 ®3/1 matrix 5 1 findfirst 2", "3"],
    [`findmax([1; 4; 6; 3]) = @`, "®1/1 ®4/1 ®6/1 ®3/1 matrix 4 1 findmax", "``6\t3``"],
    [`5!! = @`, "®5/1 !!", "15"],
    [`30!! = @`, "®30/1 !!", "42,849,873,690,624,000"],
    [`newton(x → cos x, y → -sin y, 1.5) = @`, `"x" "¿x§cos" → "y" "¿y§sin§~" → ®15/10 function newton 3`, "1.5707963267949"],
    [`4 ∑_(n=1)³ 2 n + 3 = @`, `®4/1 "n" ®1/1 ®3/1 "®2/1§¿n§⌧" ∑ ⌧ ®3/1 +`, "51"],
    [`∑_(n=0)⁴ 2 n = @`, `"n" ®0/1 ®4/1 "®2/1§¿n§⌧" ∑`, "20"],
    [`1 'in⁻¹' × 2 'in⁻²' = @@ in⁻³`, `®1/1 applyUnit in⁻¹ ®2/1 applyUnit in⁻² ×`, "2 in⁻³"],
    [`'2025-01-20' + 12weeks = @@`, "⌾1737331200 ®12/1 applyUnit weeks +", "2025-04-14"],
    [`'2025-04-18' - '2000-1-1' = @@ days`, "⌾1744934400 ⌾946684800 -", "9,239 days"],
    [`savedate() = @@`, "savedate", "Error. The current document has not been saved."],
    [`aDate + 12weeks = @@`, "¿aDate ®12/1 applyUnit weeks +", "2025-04-14"],
    [`‖vector‖ = @`, "¿vector ‖", "18.9604852258585"],
    [`‖matrix‖ = @`, "¿matrix ‖", "37.1987903029117"],
    [`hypot(3, 4) = @`, `®3/1 ®4/1 hypot 2`, "5"],
    [`hypot(3, 4, 5) = @`, `®3/1 ®4/1 ®5/1 hypot 3`, "7.07106781186548"],
    [`5 mod 3 = @`, `®5/1 ®3/1 modulo`, "2"],
    [`5 2/3 + 1 1/3 = @`, `®17/3 ®4/3 +`, "7"],
    [`1USD = @@ USD`, `®1/1 applyUnit USD`, "1 USD"],
    [`2CAD = C$@@`, `®2/1 applyUnit CAD`, "C$2"],
    [`2 ph = @@ psi`, `®2/1 ¿ph ⌧`, "70 psi"],
    [`2/5  =  @%`, `®2/1 ®5/1 /`, "40%"],
    ["2 p = @%", `®2/1 ¿p ⌧`, "30%"],
    ["2 p = @@%", `®2/1 ¿p ⌧`, "30%"],
    [`0.2 × 2 = %%`, `®2/10 ®2/1 ×`, "0.2 × 2 = 0.4"],
    [`0.2 × 2 = %\\%`, `®2/10 ®2/1 ×`, "0.2 × 2 = 40%"],
    [`b2 or false = @`, "¿b2 false or", "false"],
    [`3′ = @@ inch`, `®3/1 applyUnit ′`, "36 inch"],
    [`3″ = @@ inch`, `®3/1 applyUnit ″`, "3 inch"],
    [`2 L_(1,2) = @@ m`, `®2/1 ¿L_(1,2) ⌧`, "7.3152 m"],
    ["(cvP, cvQ) = @", "¿cvP ¿cvQ matrix 1 2", "(1, 3; 2, 4)"],
    ["(cvA, cvB) = @@ m", "¿cvA ¿cvB matrix 1 2", "(1, 3; 2, 4) m"],
    ["[cvA, cvB] = @@ cm", "¿cvA ¿cvB matrix 1 2", "(100, 300; 200, 400) cm"],
    ["2 (cvA, cvB) = @@ m", "®2/1 ¿cvA ¿cvB matrix 1 2 ⌧", "(2, 6; 4, 8) m"],
    ["(cvA, cvF) = @@ m", "¿cvA ¿cvF matrix 1 2", "Error. Appending incompatible units. m"],
    ["(cvA, cvP) = @@ m", "¿cvA ¿cvP matrix 1 2", "Error. Appending incompatible units. m"],
    ["(cvA, cvB) = @@", "¿cvA ¿cvB matrix 1 2", "Error. No units specified for the result."],
    ["cvP & (cvP, cvQ) = @", "¿cvP ¿cvP ¿cvQ matrix 1 2 &", "(1, 1, 3; 2, 2, 4)"],
    ["2 (cvP, cvQ) = @", "®2/1 ¿cvP ¿cvQ matrix 1 2 ⌧", "(2, 6; 4, 8)"],
    ["(cvP, cvT) = @", "¿cvP ¿cvT matrix 1 2", "Error. Mis-matched number of elements"],
    ["(cvT, cvP) = @", "¿cvT ¿cvP matrix 1 2", "Error. Mis-matched number of elements"],
    ["(cvP, 3) = @", "¿cvP ®3/1 matrix 1 2", "Error. Unmatched dimensions."],
    ["(cvA, cvB, cvA) = @@ m", "¿cvA ¿cvB ¿cvA matrix 1 3", "(1, 3, 1; 2, 4, 2) m"],
    ["(cvS, cvU) = @@", "¿cvS ¿cvU matrix 1 2", "(x, z; y, w)"],
    ["cvS & cvU = @@", "¿cvS ¿cvU &", "(x, z; y, w)"],
    ["ones(2, 1) = @", "®2/1 ®1/1 ones", "[1; 1]"],
    ["zeros(3, 1) = @", "®3/1 ®1/1 zeros", "[0; 0; 0]"],
    ["ones(1, 3) = @", "®1/1 ®3/1 ones", "[1, 1, 1]"],
    ["zeros(1, 2) = @", "®1/1 ®2/1 zeros", "[0, 0]"],
    ["ones(2, 3) = @@", "®2/1 ®3/1 ones", "(1, 1, 1; 1, 1, 1)"],
    ["ones(2 'm', 1) = @@", "®2/1 applyUnit m ®1/1 ones", "Error. Incorrect unit for input to function ones."],
    ["(ones(2, 1), cvP) = @@", "®2/1 ®1/1 ones ¿cvP matrix 1 2", "(1, 1; 1, 2)"],
    ["mod(5, 3) = @@", "®5/1 ®3/1 mod", "2"],
    ["rem(-5, 3) = @@", "®-5/1 ®3/1 rem", "-2"],
    ["mod(5 'm', 3) = @@", "®5/1 applyUnit m ®3/1 mod", "Error. Incorrect unit for input to function mod."],
    ["rem(5, 3 'm') = @@", "®5/1 ®3/1 applyUnit m rem", "Error. Incorrect unit for input to function rem."],
    ["mod(5.5, 3) = @", "®55/10 ®3/1 mod", "2.5"],
    ["mod(-5.5, 3) = @", "®-55/10 ®3/1 mod", "2.5"],
    ["rem(-5.5, 3) = @", "®-55/10 ®3/1 rem", "-2.5"],
    ["rem(0.5, 3) = @", "®5/10 ®3/1 rem", "0.5"],
    ["rem(5, -3) = @", "®5/1 ®-3/1 rem", "2"],
    ["7 modulo 1.5 = @", "®7/1 ®15/10 modulo", "1"],
    ["6 modulo 4 = @", "®6/1 ®4/1 modulo", "2"],
    ["mod(5, 0) = @", "®5/1 ®0/1 mod", "Error. Divide by zero."],
    ["rem(5, 0) = @@", "®5/1 ®0/1 rem", "Error. Divide by zero."],
    ["5 modulo 0 = @", "®5/1 ®0/1 modulo", "Error. Divide by zero."],
    ["mod(5, [2; 0]) = @", "®5/1 ®2/1 ®0/1 matrix 2 1 mod", "Error. Divide by zero."],
    ["5 modulo (1, 2; 0, 4) = @", "®5/1 ®1/1 ®2/1 ®0/1 ®4/1 matrix 2 2 modulo", "Error. Divide by zero."],
    ["mod(0, 5) = @", "®0/1 ®5/1 mod", "0"],
    ["zeros(1, 2) & 0 = @", "®1/1 ®2/1 zeros ®0/1 &", "[0, 0, 0]"],
    ["cvA & cvF = @@ m", "¿cvA ¿cvF &", "Error. Appending incompatible units. m"]
  ];

  const testRegEx = /^(@{1,2})test /
  console.log("Now testing calculations…")
  console.log("")
  for (let i = 0; i < calcTests.length; i++) {
    numTests += 1
    const inputStr = calcTests[i][0];
    const expectedRPN = calcTests[i][1];
    const expectedOutput = calcTests[i][2];
    const pos = inputStr.lastIndexOf("=")
    let str = pos > -1 ? inputStr.slice(0, pos).trim() : inputStr
    str = str.replace(testRegEx, "")
    const [_, rpn] = hurmet.parse(str, { decimalFormat:"1,000,000.", dateFormat: "yyy-mm-dd" }, true)
    const output = hurmet.calculate(inputStr, vars, true)
    if (output !== expectedOutput || rpn !== expectedRPN) {
      numErrors += 1
      console.log("input:   " + inputStr)
      console.log("expected RPN: " + expectedRPN)
      console.log("actual RPN:   " + rpn)
      console.log("expected result: " + expectedOutput)
      console.log("actual result:   " + output)
      console.log("")
    }
  }

// Modules: macros, and strings with escaped quotation marks.
const testModules = () => {
  console.log("\nNow testing modules…")
  console.log("")
  const formats = { decimalFormat: "1,000,000.", dateFormat: "yyyy-mm-dd" }
  const check = (label, actual, expected) => {
    numTests += 1
    if (actual !== expected) {
      numErrors += 1
      console.log("module test: " + label)
      console.log("expected: " + expected)
      console.log("actual:   " + actual)
      console.log("")
    }
  }
  const mod = hurmet.scanModule([
    `s = "x""#y" # a comment`,
    "ab = '''¢` A_b = (π d_b^2) / 4 = ?? in² `, bolt area'''",
    "multi = '''",
    "## Heading # not a comment",
    "Load ¢` P = 5 'kips'`, end of line",
    "L = 12 'ft''''",
    "after = 3"
  ].join("\n"), formats)
  const val = name => (mod.value && mod.value[name] ? mod.value[name].value : undefined)
  check("escaped quote", val("s"), 'x"#y')
  check("one-line macro", val("ab"), "¢` A_b = (π d_b^2) / 4 = ?? in² `, bolt area")
  check("multi-line macro", val("multi"),
    "## Heading # not a comment\nLoad ¢` P = 5 'kips'`, end of line\nL = 12 'ft'")
  check("statement after macro", mod.value && mod.value.after ? "found" : "missing", "found")
  const old = hurmet.scanModule(`ab = """old macro"""`, formats)
  check("old macro delimiters", old.value,
    `Error in macro ab. Macro delimiters are now ''' instead of """.`)
}
testModules()

// group…end blocks in a draw() function exist only for Sketch. Hurmet ignores them,
// so a drawing with groups must yield the same SVG and statements as one without.
const testDrawGroups = () => {
  console.log("\nNow testing draw groups…")
  console.log("")
  const check = (label, actual, expected) => {
    numTests += 1
    if (actual !== expected) {
      numErrors += 1
      console.log("draw group test: " + label)
      console.log("expected: " + expected)
      console.log("actual:   " + actual)
      console.log("")
    }
  }
  const json = x => JSON.stringify(x, (k, v) => typeof v === "bigint" ? String(v) : v)
  const drawing = (g, n) => `draw()
title "groups"
frame 200, 100
view 0, 10
${g ? "group" : ""}
line [0, 0; 1, 1]
n = ${n}
if n > 1
   ${g ? "group  # nested group in a branch" : ""}
   rect [0, 0; 2, 1]
   ${g ? "end" : ""}
else
   ${g ? "group" : ""}
   circle [1, 1], 1
   ${g ? "group" : ""}
   line [1, 1; 2, 2]
   ${g ? "end" : ""}
   ${g ? "end" : ""}
end
${g ? "end" : ""}
for i in 1:3
   ${g ? "group" : ""}
   dot [i, i]
   if i == 2
      break
   end
   ${g ? "end" : ""}
end
group = 5
text [group, 1], "label"
end`
  const statements = r => json(r.value.statements.map(s => [s.name, s.rpn, s.stype, s.endOfBlock]))
  for (const n of [2, 0]) {
    const plain = hurmet.calculate(drawing(false, n), {})
    const grouped = hurmet.calculate(drawing(true, n), {})
    check(`n = ${n}, no error`, grouped.error, false)
    check(`n = ${n}, same SVG`, json(grouped.resultdisplay), json(plain.resultdisplay))
    check(`n = ${n}, same statements`, statements(grouped), statements(plain))
  }

  // Outside of draw(), "group" is not a keyword.
  const vars = {}
  hurmet.calculate(`function groupFunc(x)
   group = 2 x
   return group
end`, vars)
  check("group as a variable name", hurmet.calculate(`groupFunc(3) = @`, vars, true), "6")
  const formats = { decimalFormat: "1,000,000.", dateFormat: "yyyy-mm-dd" }
  const bad = hurmet.scanModule(`function g()
   group
   return 1
end`, formats)
  check("bare group outside draw()", typeof bad.value === "string" &&
    bad.value.includes("group") ? "error" : json(bad.value), "error")
}
testDrawGroups()

// Drawing statements shared with Sketch
const testDrawStatements = () => {
  console.log("\nNow testing draw statements…")
  console.log("")
  const check = (label, actual, expected) => {
    numTests += 1
    if (actual !== expected) {
      numErrors += 1
      console.log("draw statement test: " + label)
      console.log("expected: " + expected)
      console.log("actual:   " + actual)
      console.log("")
    }
  }
  const json = x => JSON.stringify(x, (k, v) => typeof v === "bigint" ? String(v) : v)
  const svgOf = body => hurmet.calculate(`draw()\n${body}\nend`, {}).resultdisplay
  // These errors are intentional, so mute the console output that Hurmet writes for them.
  const isError = body => {
    const log = console.log
    console.log = () => {}
    try {
      return typeof hurmet.calculate(`draw()\n${body}\nend`, {}) === "string"
    } finally {
      console.log = log
    }
  }
  const lastChild = svg => svg.children[svg.children.length - 1]

  // scene scale, "unit", dx, dy maps (x, y) to (S·(x + dx), height − S·(y + dy)).
  // Here S = 1/2 × 96 = 48 px per inch.
  let svg = svgOf(`frame 200, 300\nscene 0 1/2, "inch", 1, 2\nline [0, 0; 1, 1]`)
  check("scene", lastChild(svg).attrs.d, "M48,204 96,156")
  svg = svgOf(`scene 0 1/2, "in", 1, 2\nframe 200, 300\nline [0, 0; 1, 1]`)
  check("scene before frame", lastChild(svg).attrs.d, "M48,204 96,156")
  svg = svgOf(`frame 200, 100\nscene 1, "ft-in", 0, 0\nline [0, 0; 1, 0]`)
  check("ft-in scene", lastChild(svg).attrs.d, "M0,100 96,100")
  svg = svgOf(`frame 200, 100\nscene 1, "mm", 0, 0\nview 0, 10\nline [0, 0; 1, 1]`)
  check("view after scene", lastChild(svg).attrs.d, "M0,50 20,30")

  // Style statements
  svg = svgOf(`frame 100, 100
fill "#f00"
pattern "sand"
rect [0, 0; 1, 1]
circle [1, 1], 1
fill "blue"
circle [1, 1], 1
pattern "solid"
circle [1, 1], 1`)
  check("pattern fill", svg.children.map(el => el.attrs.fill).join(" "),
    "url(#hp-sand-_f00) url(#hp-sand-_f00) url(#hp-sand-blue) blue")
  check("patterns list", json(svg.patterns),
    json([{ name: "sand", color: "#f00" }, { name: "sand", color: "blue" }]))
  svg = svgOf(`frame 100, 100\nlinetype "dotted"\nfill "red"\nline [0, 0; 1, 1]`)
  check("linetype", json(lastChild(svg).attrs),
    json({ d: "M0,100 20,80", "stroke-width": 1, stroke: "black", fill: "none",
      "stroke-dasharray": "0 8", "stroke-linecap": "round" }))
  check("caption default", svgOf(`frame 100, 100`).caption, false)
  check("caption", svgOf(`caption true\nframe 100, 100`).caption, true)

  // axes labels no longer throw when the step is large
  svg = svgOf(`frame 300, 100\nview 0, 3000, 0, 1000\naxes 500, 500, "labels"`)
  check("axes with a large step", lastChild(svg).tag, "path")

  // Text, positioned as in Sketch. A string may span lines. "" is a literal quote, and
  // a # inside a string doesn't start a comment.
  svg = svgOf(`frame 200, 100
scene 1, "px", 0, 0
fontcolor "red"
text [10, 50], "Say ""hi"" # not a comment
  indented

H~2~O", "aboveright"  # a comment`)
  const textEl = lastChild(svg)
  check("multi-line text attrs", json(textEl.attrs), json({ x: 10 + 0.3 * 13.33,
    y: 50 - 13.33 * (1.2 * 3 + 0.7), "font-family": "sans-serif", "font-size": 13.33,
    fill: "red", "text-anchor": "start", "dominant-baseline": "middle" }))
  check("multi-line text lines", json(textEl.children.map(t => [t.text, t.attrs.dy])),
    json([['Say "hi" # not a comment', 0], ["  indented", 13.33 * 1.2],
      ["H", 2 * 13.33 * 1.2], ["2", undefined], ["O", undefined]]))
  check("subscript", textEl.children[3].attrs["baseline-shift"], "sub")
  check("line start x", textEl.children.filter(t => t.attrs.x === textEl.attrs.x).length, 3)
  svg = svgOf(`frame 200, 100\nscene 1, "px", 0, 0\ntext [10, 50], "a", "belowleft"`)
  check("text belowleft", json([lastChild(svg).attrs.x, lastChild(svg).attrs.y,
    lastChild(svg).attrs["text-anchor"]]), json([10 - 0.3 * 13.33, 50 + 0.8 * 13.33, "end"]))
  svg = svgOf(`frame 200, 100\nscene 1, "px", 0, 0\ntext [10, 50], "a\nb", "leaderleft"`)
  check("leader text", lastChild(svg).attrs.y, 50)
  // Vertical text is middle text turned 90° CCW about its point.
  svg = svgOf(`frame 200, 100\nscene 1, "px", 0, 0\ntext [10, 50], "a", "vertical"`)
  check("vertical text", json([lastChild(svg).attrs.x, lastChild(svg).attrs.y,
    lastChild(svg).attrs["text-anchor"], lastChild(svg).attrs.transform]),
  json([10, 50, "middle", "rotate(-90, 10, 50)"]))
  svg = svgOf(`frame 200, 100\nscene 1, "px", 0, 0\ntext [10, 50], "a", "middle"`)
  check("middle text has no transform", lastChild(svg).attrs.transform, undefined)
  check("invalid text position", isError(`frame 100, 100\ntext [1, 1], "a", "upward"`), true)

  // Markers are drawn inline with Sketch's geometry, sized by stroke width, in the
  // stroke color, at the end point only.
  const px = `frame 100, 100\nscene 1, "px", 0, 0\nstroke "red"\n`
  svg = svgOf(px + `marker "arrow"\nline [0, 50; 50, 50]`)
  check("arrow", json(svg.children.slice(1)), json([{ tag: "path", attrs: {
    d: "M38,53.9 L50,50 L38,46.1 Z", fill: "red", stroke: "none" } }]))
  svg = svgOf(px + `strokewidth 2\nmarker "dot"\nline [0, 50; 50, 50]`)
  check("dot marker", json(svg.children.slice(1)), json([{ tag: "circle", attrs: {
    cx: 50, cy: 50, r: 6, fill: "red", stroke: "none" } }]))
  svg = svgOf(px + `strokewidth 0.5\nmarker "arrowdot"\nline [50, 0; 50, 50]`)
  check("arrowdot", json(svg.children.slice(1).map(el => el.attrs.d || el.attrs.r)),
    json([1.5, "M53,61.5 L50,51.5 L47,61.5 Z"]))
  svg = svgOf(px + `marker "arrow"\narc (0, 50; 50, 50), 25`)
  check("arc end tangent", lastChild(svg).attrs.d, "M53.9,62 L50,50 L46.1,62 Z")
  svg = svgOf(px + `marker "arrow"\narc (0, 50; 50, 50), -25`)
  check("CW arc", json([svg.children[0].attrs.d, lastChild(svg).attrs.d]),
    json(["M0.0000,50.0000 A25,25 0 0 1 50.0000,50.0000", "M46.1,38 L50,50 L53.9,38 Z"]))
  svg = svgOf(px + `marker "arrow"\ndimension [0, 50; 50, 50; 25, 80], ["x"]\nline [0, 0; 9, 0]`)
  check("dimension keeps the marker", lastChild(svg).tag, "path")
  check("dimension keeps the marker", lastChild(svg).attrs.stroke, "none")
  check("bad marker", isError(`frame 100, 100\nmarker "yellowdot"`), true)

  // dot [x, y], "label", position
  svg = svgOf(px + `fill "none"\ndot [10, 20], "A"`)
  check("dot", json(svg.children[0].attrs), json({ cx: 10, cy: 80, r: 4,
    "stroke-width": 1, stroke: "red", fill: "none" }))
  check("dot label below", lastChild(svg).attrs.y, 80 + 0.8 * 13.33)
  check("dot with no label", svgOf(px + `dot [10, 20]`).children.length, 1)
  check("dot label position", isError(px + `dot [10, 20], "A", "leader"`), true)

  // Shapes
  svg = svgOf(px + `ellipse [50, 50], 20, 10, 30`)
  check("rotated ellipse", json(svg.children[0].attrs), json({ cx: 50, cy: 50, rx: 20,
    ry: 10, transform: "rotate(-30, 50, 50)", "stroke-width": 1, stroke: "red",
    fill: "none" }))
  svg = svgOf(px + `polygon 4, [50, 50], 10`)
  check("polygon", svg.children[0].attrs.points,
    "40.0000,60.0000 60.0000,60.0000 60.0000,40.0000 40.0000,40.0000")
  svg = svgOf(px + `path (0, 0; 10, 0; 10, 10)`)
  check("straight path", svg.children[0].attrs.d,
    "M0.0000,100.0000 L10.0000,100.0000 L10.0000,90.0000")
  svg = svgOf(px + `path (0, 0, 0; 10, 0, 5; 10, 10, -5)`)
  check("circular path", svg.children[0].attrs.d,
    "M0.0000,100.0000 A5,5 0 0 0 10.0000,100.0000 A5,5 0 0 1 10.0000,90.0000")
  svg = svgOf(px + `path (0, 0, 0, 0, 0; 10, 0, 0, 3, 0; 10, 20, 10, 5, 30; 20, 20, -5, 5, 0)`)
  check("elliptical path", svg.children[0].attrs.d, "M0.0000,100.0000 L10.0000,100.0000 " +
    "A10,5 -30 0 0 10.0000,80.0000 A5,5 0 0 1 20.0000,80.0000")
  svg = svgOf(px + `freehand (10, 10; 20, 30; 40, 20)`)
  check("freehand", json(svg.children[0].attrs), json({ d: "M10.0000,90.0000 " +
    "C11.6667,86.6667 15.0000,71.6667 20.0000,70.0000 " +
    "C25.0000,68.3333 36.6667,78.3333 40.0000,80.0000", "stroke-width": 1, stroke: "red",
    fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" }))
  svg = svgOf(px + `freehand (10, 10)`)
  check("one-point freehand", svg.children[0].attrs.d, "M10.0000,90.0000 L10.0000,90.0000")
  svg = svgOf(px + `marker "arrow"\nfreehand (0, 50; 40, 50; 50, 50)`)
  check("freehand marker", lastChild(svg).attrs.d, "M38,53.9 L50,50 L38,46.1 Z")
  svg = svgOf(px + `image (10, 10; 50, 30), "a.png", 30`)
  check("image", json(svg.children[0].attrs), json({ x: 10, y: 70, width: 40, height: 20,
    href: "a.png", transform: "rotate(30, 30, 80)" }))
  svg = svgOf(px + `image (10, 10; 50, 30), "a.png"`)
  check("image with no rotation", json(svg.children[0].attrs), json({ x: 10, y: 70,
    width: 40, height: 20, href: "a.png" }))
  svg = svgOf(px + `image (10, 10; 50, 30), "a.png", 30, true`)
  check("mirrored image", svg.children[0].attrs.transform,
    "translate(30, 80) scale(1, -1) rotate(30) translate(-30, -80)")
  // dimension (points; labelPoint), [labels], dimAngle, extAngle
  const labelsOf = svg => svg.children.filter(el => el.tag === "text")
    .map(el => el.children.map(t => t.text).join(""))
  svg = svgOf(px + `dimension (0, 50; 50, 50; 25, 80), ["x"]`)
  check("dimension", json(svg.children.map(el => el.attrs.d)), json([
    "M0.0000,44.0000 0.0000,14.0000", "M50.0000,44.0000 50.0000,14.0000",
    "M0.0000,20.0000 50.0000,20.0000", "M9,17 L0,20 L9,23 Z", "M41,23 L50,20 L41,17 Z",
    undefined]))
  check("dimension style", json(svg.children[0].attrs), json({
    d: "M0.0000,44.0000 0.0000,14.0000", "stroke-width": 0.5, stroke: "black", fill: "none" }))
  check("dimension label", json([lastChild(svg).attrs.y, labelsOf(svg)]),
    json([20 - 0.7 * 13.33, ["x"]]))
  svg = svgOf(px + `dimension (0, 0; 0, 40.5; 0, 90; 30, 20), ["", ""]\n` +
    `dimension (0, 0; 0, 40.5; 0, 90; 30, 20)`)
  check("dimension blank and measured labels", json(labelsOf(svg)), json(["40.5", "49.5"]))
  check("vertical dimension", lastChild(svg).attrs["text-anchor"], "start")
  svg = svgOf(px + `dimension (0, 0; 60, 40; 50, 100), 30, 120`)
  check("oblique dimension", json(labelsOf(svg)), json(["72"]))
  svg = svgOf(`frame 100, 100\nscene 1/2, "ft-in", 0, 0\nfraction 8\n` +
    `dimension (0, 0; 3.3, 0; 51.4, 0; 140, 0; 50, 40)`)
  check("ft-in dimension", json(labelsOf(svg)), json(["3¹⁄₄″", "4′-0¹⁄₈″", "7′-4⁵⁄₈″"]))
  const docFormats = { decimalFormat: "1.000.000,", dateFormat: "yyyy-mm-dd", format: "f2" }
  svg = hurmet.calculate(`draw()\n${px}dimension (0, 0; 1234.5, 0; 50, 40)\nend`, {},
    false, docFormats).resultdisplay
  check("document format in a dimension", json(labelsOf(svg)), json(["1.234,50"]))
  svg = hurmet.calculate(`draw()\n${px}format "r2"\ndimension (0, 0; 1234.5, 0; 50, 40)\nend`,
    {}, false, docFormats).resultdisplay
  check("format statement in a dimension", json(labelsOf(svg)), json(["1.200"]))
  for (const bad of [`dimension (0, 0; 50, 0; 25, 0; 80, 10)`, `dimension (0, 0; 1, 1)`,
    `dimension (0, 0; 50, 0; 25, 30), 30`, `dimension (0, 0; 50, 0; 25, 30), 30, 30`]) {
    check(bad, isError(px + bad), true)
  }

  // arrow (points), "label"
  svg = svgOf(px + `marker "dot"\narrow (0, 50, 9; 50, 50, 9)`)
  check("arrow", json(svg.children.map(el => el.attrs.d)),
    json(["M0.0000,50.0000 L50.0000,50.0000", "M38,53.9 L50,50 L38,46.1 Z"]))
  check("arrow keeps the marker", lastChild(svgOf(px +
    `marker "dot"\narrow (0, 50; 50, 50)\nline [0, 0; 9, 0]`)).tag, "circle")
  svg = svgOf(px + `fontsize 20\narrow (40, 50; 50, 50), "A"`)
  check("arrow label", json([lastChild(svg).attrs.x, lastChild(svg).attrs.y,
    lastChild(svg).attrs["text-anchor"], lastChild(svg).attrs["font-size"]]),
    json([40 - 0.3 * 13.33, 50, "end", 13.33]))
  svg = svgOf(px + `arrow (50, 40; 51, 50), "A"`)
  check("arrow label below", lastChild(svg).attrs.y, 60 + 0.8 * 13.33)
  for (const bad of [`arrow (0, 0)`, `arrow (0, 0; 1, 1), 5`]) {
    check(bad, isError(px + bad), true)
  }

  for (const bad of [`rect [10, 10]`, `circle [50, 50], -1`, `ellipse [5, 5], 0, 1`,
    `polygon 2, [5, 5], 1`, `polygon 4.5, [5, 5], 1`, `path (0, 0)`,
    `path (0, 0, 1, 1; 1, 1, 1, 1)`, `freehand (0, 0, 1; 1, 1, 1)`,
    `image (0, 0; 1, 1), "a.png", "30"`]) {
    check(bad, isError(px + bad), true)
  }

  // A drawing with a scene, and no grid or axes, is sized to its elements, plus 4 px.
  const big = `frame 720, 500, "right"\nscene 1, "px", 0, 0\n`
  const sizeOf = svg => json([svg.attrs.width, svg.attrs.height, svg.attrs.viewBox,
    svg.attrs.float])
  check("fit rect", sizeOf(svgOf(big + `rect (10, 10; 110, 60)`)),
    json([108, 58, "6 436 108 58", "right"]))
  check("fit arc", sizeOf(svgOf(big + `arc (0, 100; 100, 100), 50`)),
    json([108, 58, "-4 396 108 58", "right"]))
  check("fit text", sizeOf(svgOf(big + `text [0, 0], "abc", "right"`)),
    json([32, 24, "-0.001 488.002 32 24", "right"]))
  check("fit vertical text", sizeOf(svgOf(big + `text [0, 0], "abc", "vertical"`)),
    json([24, 32, "-11.998 484.003 24 32", "right"]))
  check("fit rotated ellipse", sizeOf(svgOf(big + `ellipse [100, 100], 40, 10, 90`)),
    json([28, 88, "86 356 28 88", "right"]))
  check("grid keeps the frame", sizeOf(svgOf(big + `grid 10, 10\nrect (10, 10; 110, 60)`)),
    json([720, 500, undefined, "right"]))
  check("axes keep the frame", sizeOf(svgOf(big + `axes 10, 10\nrect (10, 10; 110, 60)`)),
    json([720, 500, undefined, "right"]))
  check("view keeps the frame", sizeOf(svgOf(big + `view 0, 10\nrect (1, 1; 2, 2)`)),
    json([720, 500, undefined, "right"]))
  check("empty drawing keeps the frame", sizeOf(svgOf(big)),
    json([720, 500, undefined, "right"]))

  // Invalid arguments
  for (const bad of [`scene 1, "furlong", 0, 0`, `scene 0, "mm", 0, 0`,
    `linetype "5 3"`, `pattern "plaid"`, `format "x9"`, `fraction 10`, `caption "yes"`]) {
    check(bad, isError(`frame 100, 100\n${bad}`), true)
  }
  for (const good of [`format "r2"`, `format "h3", "1,000,000."`, `fraction 32`,
    `fontcolor "blue"`, `linetype "solid"`]) {
    check(good, isError(`frame 100, 100\n${good}`), false)
  }
}
testDrawStatements()

// import() works via fetch(), so this test is asynchronous.
// updateAndSave() runs a whole Hurmet Markdown document, including the fetch,
// and returns the document with results written inline.
const importTests = [
  // variable name, expected result
  ["E", "E = 〔29000〕 ksi"],
  ["β_1", "β_1 = 〔0.825〕"]
];

const testImport = async() => {
  console.log("\nNow testing import…")
  console.log("")
  const md = `---------------
decimalFormat: 1,000,000.
dateFormat: yyyy-mm-dd
---------------

¢\`importedParameters = import("https://hurmet.org/parent.txt") = !\`

¢\`E = @@ ksi\`

¢\`β_1 = @\`
`
  let output
  try {
    output = await hurmet.updateAndSave(md)
  } catch (err) {
    output = err.message
  }
  for (const [name, expectedOutput] of importTests) {
    numTests += 1
    if (!output.includes(expectedOutput)) {
      numErrors += 1
      console.log("import: " + name)
      console.log("expected: " + expectedOutput)
      console.log("actual output:\n" + output)
      console.log("")
    }
  }
}

// Results saved in a Markdown file, between 〔…〕 delimiters, are valid Hurmet literals:
// strings in quotation marks, ISO dates, dot decimals, and no thousands separators.
const savedResultTests = [
  // a fragment expected in the saved document
  `s = "a ""string""" & " works" = 〔"a ""string"" works"〕`,
  `d2 = d = 〔'2025-01-09'〕`,
  `n = 12345.678 = 〔12345.678〕`,
  `ne = 12348 = 〔1.23e4〕`,
  `nm = 5.875 = 〔5 7/8〕`,
  `v = [1.5; 12345.6] = 〔[1.5; 12345.6]〕`,
  `vs = ["a""b", "c"] = 〔["a""b", "c"]〕`,
  `b = 3 > 2 = 〔true〕`,
  `e = 1/0 = 〔Error. Divide by zero.〕`,
  `ie = isnan(e) = 〔true〕`,
  `nn = isnan(n) = 〔false〕`,
  `lm = labeledMatrix((1.5, 2; 3, 12345.6), ["DC", "LC"], ["A1-0", "A2-0"]) = 〔(: "", "DC", "LC"; "A1-0", 1.5, 2; "A2-0", 3, 12345.6 :)〕 kips`,
  `lm2 = lm = 〔(: "", "DC", "LC"; "A1-0", 1.5, 2; "A2-0", 3, 12345.6 :)〕 kips`,
  `lmq = labeledMatrix([1, 2], ["a""b", "c"]) = 〔(: "", "a""b", "c"; "", 1, 2 :)〕`,
  `lmc = labeledMatrix([1, 2], ["a", "b"], "r", "Loc ""1""") = 〔(: "Loc ""1""", "a", "b"; "r", 1, 2 :)〕`,
  `lml = (: "Loc", "DC", "LC"; "A1-0", 1.5, 2; "A2-0", 3, 12345.6 :) 'kips' = 〔(: "Loc", "DC", "LC"; "A1-0", 1.5, 2; "A2-0", 3, 12345.6 :)〕 kips`,
  `lmA2 = 2 lmA = 〔(: "M", "A", "B"; "a", 2, 4; "b", 6, 8 :)〕`,
  `lmK2 = 2 lmK = 〔(: "", "A", "B"; "a", 8.896443230521, 17.792886461042; "b", 26.689329691563, 35.585772922084 :)〕 kN`,
  `@test lmA ≤ 2 〔lmA ≤ 2, (: "M", "A", "B"; "a", "ok", "ok"; "b", "ng", "ng" :)〕`,
  `@test lmA ≤ 4 〔lmA ≤ 4, ok ✓〕`
]

const testSavedResults = async() => {
  console.log("\nNow testing saved results…")
  console.log("")
  const md = `---------------
decimalFormat: 1.000.000,
dateFormat: d mmm yyyy
---------------

¢\`s = "a ""string""" & " works" = @\`

¢\`d = '2025-01-09'\`

¢\`d2 = d = @\`

¢\`n = 12345.678 = @\`

¢\`format = "e3"\`

¢\`ne = 12348 = @\`

¢\`format = "m"\`

¢\`nm = 5.875 = @\`

¢\`format = "h15"\`

¢\`v = [1.5; 12345.6] = @\`

¢\`vs = ["a""b", "c"] = @\`

¢\`b = 3 > 2 = @\`

¢\`e = 1/0 = @\`

¢\`ie = isnan(e) = @\`

¢\`nn = isnan(n) = @\`

¢\`lm = labeledMatrix((1.5, 2; 3, 12345.6), ["DC", "LC"], ["A1-0", "A2-0"]) = ? kips\`

¢?\`lm2 = lm = 〔(: "x" :)〕 kips\`

¢\`lmq = labeledMatrix([1, 2], ["a""b", "c"]) = @\`

¢\`lmc = labeledMatrix([1, 2], ["a", "b"], "r", "Loc ""1""") = @\`

¢\`lml = (: "Loc", "DC", "LC"; "A1-0", 1.5, 2; "A2-0", 3, 12345.6 :) 'kips' = ?? kips\`

¢\`lmA = (: "M",  "A", "B"; "a", 1, 2; "b", 3, 4:)\`

¢\`lmA2 = 2 lmA = ?\`

¢\`lmK = (: "", "A", "B"; "a", 1, 2; "b", 3, 4 :) kips\`

¢\`lmK2 = 2 lmK = ?? kN\`

¢\`@test lmA ≤ 2\`

¢\`@test lmA ≤ 4\`
`
  let output
  try {
    output = await hurmet.updateAndSave(md)
  } catch (err) {
    output = err.message
  }
  // The saved file wraps long lines. Compare without the line breaks.
  const unwrapped = output.replace(/ *\n */g, " ")
  for (const expectedOutput of savedResultTests) {
    numTests += 1
    if (!unwrapped.includes(expectedOutput)) {
      numErrors += 1
      console.log("expected: " + expectedOutput)
      console.log("actual output:\n" + output)
      console.log("")
    }
  }
}

// A percent sign that the author wrote after a display selector is saved after the
// brackets, as any other unit would be. So it survives when the file is re-opened.
// A percent sign from a format statement is written inside the brackets.
const savedPercentTests = [
  // format, entry, expected prefix, expected saved calculation
  ["h3", "y = 1/3 = ?? %", "??", "y = 1/3 = 〔33.3〕 %"],
  ["h3", "y = 1/3 = ??%", "??", "y = 1/3 = 〔33.3〕%"],
  ["h3", "y = 1/3 = ? %", "?", "y = 1/3 = 〔33.3〕 %"],
  ["h3", "y = 1/3 = %% %", "%%", "y = 1/3 = 〔33.3〕 %"],
  ["h3", "y = 1/3 = %%%", "%%", "y = 1/3 = 〔33.3〕%"],
  ["h3", "y = 1/3 = %\\%", "%", "y = 1/3 = 〔33.3〕%"],
  ["h3", "y = 1/3 = @%", "@", "y = 1/3 = 〔33.3〕%"],
  ["h3", "y = 1/3 = @@ %", "@@", "y = 1/3 = 〔33.3〕 %"],
  ["h3", "y = [1/3, 2/3] = ? %", "?", "y = [1/3, 2/3] = 〔[33.3, 66.7]〕 %"],
  ["h3", "y = (1/3, 1; 2/3, 2) = ? %", "?", "y = (1/3, 1; 2/3, 2) = 〔(33.3, 100; 66.7, 200)〕 %"],
  ["h3", 'y = labeledMatrix([0.5, 1], ["a", "b"]) = ? %', "?",
    'y = labeledMatrix([0.5, 1], ["a", "b"]) = 〔(: "", "a", "b"; "", 50, 100 :)〕 %'],
  ["h3", "y = 1/0 = ?? %", "??", "y = 1/0 = 〔Error. Divide by zero.〕 %"],
  ["h3", "y = 1/3 = %%", "%%", "y = 1/3 = 〔0.333〕"],
  ["%1", "y = 1/3 = ??", "??", "y = 1/3 = 〔33.3%〕"]
]

const testSavedPercents = async() => {
  console.log("\nNow testing saved percentages…")
  console.log("")
  const head = "---------------\ndecimalFormat: 1,000,000.\ndateFormat: yyyy-mm-dd\n" +
    "---------------\n\n"
  for (const [format, entry, prefix, saved] of savedPercentTests) {
    for (const isDisplay of [false, true]) {
      const calc = (selector, str) => isDisplay
        ? "¢¢" + selector + " " + str + " ¢¢"
        : "¢" + selector + "` " + str + " `"
      const expected = calc(prefix, saved)
      let md = head + "¢` format = \"" + format + "\" `\n\n" + calc("", entry) + "\n"
      for (const pass of ["saved", "re-opened"]) {
        numTests += 1
        md = await hurmet.updateAndSave(md)
        // The saved file wraps long lines. Compare without the line breaks.
        if (!md.replace(/ *\n */g, " ").includes(expected)) {
          numErrors += 1
          console.log("percent, " + pass + ": " + entry)
          console.log("expected: " + expected)
          console.log("actual output:\n" + md)
          console.log("")
        }
      }
    }
  }
}

// A local rounding spec, as in ??f2 or ?r3, is written directly after a display selector.
// It rounds one result and is saved in the prefix, as in ¢??f2`…`.
const localRoundingTests = [
  // entry, expected prefix, expected saved calculation. The document format is h3.
  ["y = L/3 = ??f2 ft", "??f2", "y = L/3 = 〔3.33〕 ft"],
  ["y = L/3 = ??f4 ft", "??f4", "y = L/3 = 〔3.3333〕 ft"],
  ["y = 1/3 = ?r5", "?r5", "y = 1/3 = 〔0.33333〕"],
  ["y = 1/3 = %f1", "%f1", "y = 1/3 = 〔0.3〕"],
  ["y = L/3 = %%f1 ft", "%%f1", "y = L/3 = 〔3.3〕 ft"],
  ["y = 1/3 = @f2", "@f2", "y = 1/3 = 〔0.33〕"],
  ["y = L/3 = @@r2 ft", "@@r2", "y = L/3 = 〔3.3〕 ft"],
  ["1/3 = ?f2", "?f2", "1/3 = 〔0.33〕"],
  ["y = 1/3 = ?f10", "?f10", "y = 1/3 = 〔0.3333333333〕"],
  ["y = 65809 = ?r3", "?r3", "y = 65809 = 〔65800〕"],
  ["y = 65809 = ?f0", "?f0", "y = 65809 = 〔65809〕"],
  ["y = 1/3 = $?f2", "?f2", "y = 1/3 = $〔0.33〕"],
  ["y = [1/3, 2/3] = ?f1", "?f1", "y = [1/3, 2/3] = 〔[0.3, 0.7]〕"],
  ["y = 1/0 = ?f2", "?f2", "y = 1/0 = 〔Error. Divide by zero.〕"],
  // With a percent unit
  ["y = 1/3 = ??f0 %", "??f0", "y = 1/3 = 〔33〕 %"],
  ["y = 1/3 = ?f2%", "?f2", "y = 1/3 = 〔33.33〕%"],
  ["y = 1/3 = %f2%", "%f2", "y = 1/3 = 〔33.33〕%"],
  ["y = 1/3 = %f2\\%", "%f2", "y = 1/3 = 〔33.33〕%"],
  ["y = 1/3 = %%f2 %", "%%f2", "y = 1/3 = 〔33.33〕 %"],
  ["y = 1/3 = @f2 %", "@f2", "y = 1/3 = 〔33.33〕 %"],
  // Not local rounding specs
  ["y = L/3 = ??ft", "??", "y = L/3 = 〔3.33〕ft"],
  ["y = 7200 'sec2' = ??h2", "??", "y = 7200 'sec2' = 〔0.000556〕h2"],
  ["y = 7200 'rad/s' = ??rad/s", "??", "y = 7200 'rad/s' = 〔7200〕rad/s"],
  ["y = f2%", "", "y = f2%"],
  ["y = f2!", "", "y = f2!"],
  // Too many significant digits. The entry is saved as is.
  ["y = 1/3 = ?r20", "", "y = 1/3 = ?r20"]
]

const testLocalRounding = async() => {
  console.log("\nNow testing local rounding specs…")
  console.log("")
  const check = (label, output, expected) => {
    numTests += 1
    // The saved file wraps long lines. Compare without the line breaks.
    if (!output.replace(/ *\n */g, " ").includes(expected)) {
      numErrors += 1
      console.log("local rounding test: " + label)
      console.log("expected: " + expected)
      console.log("actual output:\n" + output)
      console.log("")
    }
  }
  const head = "---------------\ndecimalFormat: 1,000,000.\ndateFormat: yyyy-mm-dd\n" +
    "---------------\n\n"
  const calc = (selector, str) => "¢" + selector + "` " + str + " `"
  const display = (selector, str) => "¢¢" + selector + " " + str + " ¢¢"
  const preamble = head + calc("", 'format = "h3"') + "\n\n" + calc("", "L = 10 'ft'") + "\n\n"

  for (const [entry, prefix, saved] of localRoundingTests) {
    for (const write of [calc, display]) {
      let md = preamble + write("", entry) + "\n"
      for (const pass of ["saved", "re-opened"]) {
        md = await hurmet.updateAndSave(md)
        check(pass + ": " + entry, md, write(prefix, saved))
      }
    }
  }

  // The next statement resumes the document's rounding, and its value is not rounded.
  const next = await hurmet.updateAndSave(preamble + calc("", "y = 1000/7 = ?f1") + "\n\n" +
    calc("", "z = 7 y = ?") + "\n\n" + calc("", "w = 1000/7 = ?") + "\n")
  check("local", next, "y = 1000/7 = 〔142.9〕")
  check("value is not rounded", next, "z = 7 y = 〔1000〕")
  check("next statement", next, "w = 1000/7 = 〔143〕")

  // If a selector is also at the end, use that one and disregard the prefix.
  const both = await hurmet.updateAndSave(preamble +
    calc("?r5", "y = L/3 = ??f1 ft 〔9〕") + "\n")
  check("both", both, calc("??f1", "y = L/3 = 〔3.3〕 ft"))

  // The TeX and the plain text omit the spec.
  const vars = { format: { value: "h3" } }
  check("TeX", hurmet.calculate("1000/7 = ?f1", vars), "= 142.9")
  check("plain text", hurmet.calculate("1000/7 = ?f1", vars, true) + "|", "= 142.9|")
  check("bad precision", hurmet.calculate("1000/7 = ?r20", vars), "between 1 and 15")
}

// Hurmet never writes a saved result 〔…〕 in a calculation without a display selector
// prefix. If it finds one, the document was edited after Hurmet saved it. So stop.
const testInvalidResults = async() => {
  console.log("\nNow testing invalid saved results…")
  console.log("")
  const check = (label, actual, expected) => {
    numTests += 1
    if (actual !== expected) {
      numErrors += 1
      console.log("invalid result test: " + label)
      console.log("expected: " + expected)
      console.log("actual:   " + actual)
      console.log("")
    }
  }
  const run = async md => {
    try {
      return await hurmet.updateAndSave(md)
    } catch (err) {
      return err.message
    }
  }
  const tick = "`"
  const head = "---------------\ndecimalFormat: 1,000,000.\ndateFormat: yyyy-mm-dd\n---------------\n\n"
  const calc = (prefix, entry) => "¢" + prefix + tick + " " + entry + " " + tick

  // Three invalid calculations, plus a display-mode one, all reported with line numbers.
  const md = head + [
    calc("", "x = 2 〔2〕"),
    calc("", "y = 2 x = 〔4〕"),
    calc("?", "z = 3 x = 〔6〕"),
    calc("", "@test x < 3 〔x < 3, ok ✓〕"),
    "¢¢ w = 4 x\n= 〔8〕 ¢¢"
  ].join("\n\n") + "\n"
  const output = await run(md)
  check("stops", output.startsWith("Error. Hurmet stopped."), true)
  check("line 6", output.includes("line 6: " + calc("", "x = 2 〔2〕")), true)
  check("line 8", output.includes("line 8: " + calc("", "y = 2 x = 〔4〕")), true)
  check("a prefix is fine", output.includes("z = 3 x"), false)
  check("@test", output.includes("line 12: " + calc("", "@test x < 3 〔x < 3, ok ✓〕")), true)
  check("display mode", output.includes("line 14: ¢¢ w = 4 x …"), true)

  // A 〔…〕 inside a string is not a saved result.
  const strOutput = await run(head + calc("", 's = "〔x〕"') + "\n\n" + calc("", "s = @") + "\n")
  check("string", strOutput.startsWith("Error."), false)

  // A display selector at both the beginning and the end. Use the ending one.
  const both = await run(head + [
    calc("", "L = 3 'ft'"),
    calc("?", "y = 2 L = ?? m 〔6〕"),
    calc("??", "z = 2 L = 〔1.8288 m〕 ?"),
    calc("?", "u = 2 L = @@ m"),
    "¢¢? w = 2 L = ?? m 〔6〕 ¢¢",
    calc("??", "g = 3 'ft' = 〔0.9144〕 m"),
    calc("?", "cost = 4 = $〔4〕")
  ].join("\n\n") + "\n")
  check("both, result left in", both.includes(calc("??", "y = 2 L = 〔1.8288〕 m")), true)
  check("both, result first", both.includes(calc("?", "z = 2 L = 〔6〕")), true)
  check("both, no result", both.includes(calc("@@", "u = 2 L = 〔1.8288〕 m")), true)
  check("both, display mode", both.includes("¢¢?? w = 2 L = 〔1.8288〕 m ¢¢"), true)
  check("prefix only", both.includes(calc("??", "g = 3 'ft' = 〔0.9144〕 m")), true)
  check("prefix only, currency", both.includes(calc("?", "cost = 4 = $〔4〕")), true)
}

// Temml renders the corner name of a labeled matrix in the top left cell.
const testLabeledMatrixRender = async() => {
  console.log("\nNow testing the rendering of a labeled matrix…")
  console.log("")
  const temml = require('../utils/temml.cjs')
  const tex = hurmet.calculate(`lmr = labeledMatrix((1, 2; 3, 4), ["DC", "LC"], ["A1", "A2"], "Location") = @`, vars)
  const mathML = temml.renderToString(tex)
  numTests += 1
  if (!/<mtext>Location<\/mtext>/.test(mathML) || /temml-error/.test(mathML)) {
    numErrors += 1
    console.log("labeled matrix corner")
    console.log("TeX:    " + tex)
    console.log("MathML: " + mathML)
    console.log("")
  }
}

// In HTML output, frame's position floats the drawing's span. The <svg> gets no float.
const testDrawingHtml = async() => {
  console.log("\nNow testing drawings in HTML…")
  console.log("")
  const head = "---------------\ndecimalFormat: 1,000,000.\ndateFormat: yyyy-mm-dd\n" +
    "---------------\n\n"
  for (const [position, expectedStyle] of [["right", " style='float: right;'"],
    ["left", " style='float: left;'"], ["inline", ""]]) {
    const md = head + "¢`draw()\nframe 720, 500, \"" + position + "\"\n" +
      "scene 1, \"px\", 0, 0\nrect (10, 10; 110, 60)\nend`\n"
    const html = await hurmet.hurmet2html(md)
    const match = /end'([^>]*)><svg([^>]*)>/.exec(html)
    const actual = match ? [match[1], match[2]] : html
    const expected = [expectedStyle, ` xmlns="http://www.w3.org/2000/svg" width='108' ` +
      `height='58' style='display: inline;' viewBox='6 436 108 58'`]
    numTests += 1
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      numErrors += 1
      console.log("drawing HTML: " + position)
      console.log("expected: " + JSON.stringify(expected))
      console.log("actual:   " + JSON.stringify(actual))
      console.log("")
    }
  }
}

// A sketch is saved as `![title][n]` in the body and `[n]: sketch: source` at the end,
// with the source's line breaks written as ␤.
const testSketches = async() => {
  console.log("\nNow testing sketches…")
  console.log("")
  const check = (label, actual, expected) => {
    numTests += 1
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      numErrors += 1
      console.log("sketch test: " + label)
      console.log("expected: " + JSON.stringify(expected))
      console.log("actual:   " + JSON.stringify(actual))
      console.log("")
    }
  }
  const findSketches = (ast, found = []) => {
    if (Array.isArray(ast)) {
      ast.forEach(node => findSketches(node, found))
    } else if (ast && ast.type === "sketch") {
      found.push(ast)
    } else if (ast && Array.isArray(ast.content)) {
      findSketches(ast.content, found)
    }
    return found
  }
  const head = "---------------\ndecimalFormat: 1,000,000.\ndateFormat: yyyy-mm-dd\n" +
    "---------------\n\n"
  // The literal \n inside the text string must survive. The ">" must not end the def.
  const source = 'title "A ""big"" [sketch]"\nframe 720, 500\nscene 1, "px", 0, 0\n' +
    'rect (10, 10; 110, 60)\ntext [20, 20], "x > y\\nz"'
  const def = "[1]: sketch: " + source.replace(/\n/g, "␤")
  const md = head + "See ![A \"big\" sketch][1] here.\n\n" + def + "\n"

  // md2ast
  const ast = hurmet.md2ast(md)
  const sketches = findSketches(ast)
  check("md2ast source", sketches.map(s => s.attrs.source), [source])
  check("md2ast paragraph", ast.content.map(n => n.type), ["paragraph"])
  const figAst = hurmet.md2ast(head + "!![A caption][1]\n\n" + def + "\n")
  check("md2ast figure", figAst.content.map(n => [n.type, n.content[0].type]),
    [["paragraph", "sketch"]])

  // Round trip through the serializer
  const saved = await hurmet.updateAndSave(md)
  check("save body", saved.includes('See ![A "big" sketch][1] here.'), true)
  check("save def", saved.includes("\n" + def + "\n"), true)
  check("reopen", findSketches(hurmet.md2ast(saved)).map(s => s.attrs.source), [source])

  // A snapshot that holds the same sketch shares its definition.
  const withSnapshot = md + "\n<!--SNAPSHOT-->\ndate: 2026-11-14\nmessage: first\n\n" +
    "![A \"big\" sketch][1]\n\n" + def + "\n"
  const savedSnap = await hurmet.updateAndSave(withSnapshot)
  check("snapshot defs", savedSnap.split("[1]: sketch: ").length - 1, 1)
  check("snapshot body", /message: first\n+!\[A "big" sketch\]\[1\]/.test(savedSnap), true)

  // HTML. data-source is single-quoted and may contain ">".
  const sketchHtmlRegEx = /<span class='hurmet-sketch' data-source='[^']*'><svg [\s\S]*x &gt; y/
  check("md2html", sketchHtmlRegEx.test(hurmet.md2html(md)), true)
  check("hurmet2html", sketchHtmlRegEx.test(await hurmet.hurmet2html(md)), true)

  // Fill patterns. Each pattern + color gets one <pattern> def, written in the SVG.
  const patternSource = 'frame 100, 100␤scene 1, "px", 0, 0␤fill "red"␤pattern "sand"' +
    '␤rect (0, 0; 50, 50)␤rect (50, 0; 100, 50)␤fill "blue"␤pattern "gravel"' +
    '␤rect (0, 50; 50, 100)'
  const patternHtml = hurmet.md2html(head + "![p][1]\n\n[1]: sketch: " + patternSource + "\n")
  check("pattern defs", (patternHtml.match(/<pattern id="[^"]*"/g) || []),
    ['<pattern id="hp-sand-red"', '<pattern id="hp-gravel-blue"'])
  check("pattern color", /<pattern id="hp-sand-red"[^]*?stroke="red"/.test(patternHtml), true)
  check("pattern fills", (patternHtml.match(/fill='url\(#[^)]*\)'/g) || []),
    ["fill='url(#hp-sand-red)'", "fill='url(#hp-sand-red)'", "fill='url(#hp-gravel-blue)'"])

  // A captioned sketch is a figure. Its source, not the body, gives its caption
  // (the title) and its position (the figure's class).
  const capSource = 'title "Beam [B1] ""A"""\ncaption true\nframe 100, 50, "center"\n' +
    'scene 1, "px", 0, 0\nrect (10, 10; 90, 40)'
  const capDef = "[1]: sketch: " + capSource.replace(/\n/g, "␤")
  const capMd = head + "!![Ignored][1]\n\n" + capDef + "\n"
  const capAst = hurmet.md2ast(capMd)
  const fig = capAst.content[0]
  check("caption figure", [fig.type, fig.attrs.class, fig.content.map(n => n.type)],
    ["figure", "center", ["figsketch", "figcaption"]])
  check("caption text", fig.content[1].content, [{ type: "text", text: 'Beam [B1] "A"' }])
  check("caption source", fig.content[0].attrs.source, capSource)
  // An inline reference can't hold a figure. The sketch stays inline.
  const inlineCap = hurmet.md2ast(head + "See ![x][1] here.\n\n" + capDef + "\n")
  check("caption inline", inlineCap.content[0].content.map(n => n.type),
    ["text", "sketch", "text"])
  // Default position
  const leftDef = capDef.replace(', "center"', "")
  check("caption inline class", hurmet.md2ast(head + "!![c][1]\n\n" + leftDef + "\n")
    .content[0].attrs.class, "inline")

  // Round trip. The body label is the title, without brackets.
  const capSaved = await hurmet.updateAndSave(capMd)
  check("caption save body", capSaved.includes('!![Beam B1 "A"][1]\n'), true)
  check("caption save def", capSaved.includes("\n" + capDef + "\n"), true)
  const reopened = hurmet.md2ast(capSaved).content[0]
  check("caption reopen", [reopened.type, reopened.content[0].attrs.source],
    ["figure", capSource])

  // HTML
  const capHtmlRegEx = /<figure class="center"><div class='hurmet-sketch figsketch' data-source='[^']*'><svg [\s\S]*<\/div>\n<figcaption>Beam \[B1\] &quot;A&quot;<\/figcaption><\/figure>/
  check("caption md2html", capHtmlRegEx.test(hurmet.md2html(capMd)), true)
  check("caption hurmet2html", capHtmlRegEx.test(await hurmet.hurmet2html(capMd)), true)
}

testSavedResults().then(testSavedPercents).then(testLocalRounding).then(testInvalidResults).then(testImport).then(testDrawingHtml).then(testLabeledMatrixRender).then(testSketches).then(() => {
  console.log("Done.")
  console.log("Number of tests =  " + numTests)
  console.log("Number of errors = " + numErrors)
})
