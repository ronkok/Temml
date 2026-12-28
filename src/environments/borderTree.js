
const ordGroup = (body) => {
  return {
    "type": "ordgroup",
    "mode": "math",
    "body": body,
    "semisimple": true
  }
}

const phantom = (body, type) => {
  return {
    "type": type,
    "mode": "math",
    "body": ordGroup(body)
  }
}

const arrayNode = (body, numCols, arraycolsep) => {
  return {
    type: "array",
    mode: "math",
    body,
    cols: new Array(numCols).fill({ type: "align", align: "c" }),
    rowGaps: new Array(body.length - 1).fill(null),
    hLinesBeforeRow: new Array(body.length + 1).fill().map(() => []),
    envClasses: [],
    scriptLevel: "text",
    arraystretch: 1,
    labels: new Array(body.length).fill(""),
    arraycolsep
  }
}

// The MathML equivalent of TeX \overset.
// It keeps the base aligned with the math centerline.
const overset = (baseBody, sup) => {
  return {
    type: "supsub",
    mode: "math",
    stack: true,
    base: {
      type: "op",   // The base of a TeX \overset
      mode: "math",
      limits: true,
      alwaysHandleSupSub: true,
      parentIsSupSub: true,
      symbol: false,
      suppressBaseShift: true,
      body: baseBody
    },
    sup: {
      type: "styling",
      mode: "math",
      scriptLevel: "text", // Must set this explicitly.
      body: [sup]          // Default level is "script".
    },
    sub: null
  }
}

/*
 * A helper for \bordermatrix.
 * parseArray() has parsed the tokens as if the environment
 * was \begin{matrix}. That parse tree is this function’s input.
 * Here, we rearrange the parse tree to get one that will
 * result in TeX \bordermatrix.
 * The final result includes a {pmatrix}, which is the bottom
 * half of a <mover> element. The top of the <mover> contains
 * the \bordermatrix headings. The top section also contains the
 * contents of the bottom {pmatrix}. Those elements are hidden via
 * \hphantom, but they ensure that column widths are the same top and
 * bottom.
 *
 * We also create a left {matrix} with a single column that contains
 * elements shifted out of the matrix. The left {matrix} also
 * contains \vphantom copies of the other {pmatrix} elements.
 * As before, this ensures consistent row heights of left and main.
 *
 * If the top left cell has content, the left {matrix} becomes the base
 * of a second <mover>, whose top section holds the top left cell.
 */

export const bordermatrixParseTree = (matrix, delimiters) => {
  const body = matrix.body

  // As in TeX, a row may have fewer cells than the others, or be missing.
  // Fill it out, because the code below needs a rectangle with at least
  // one heading and one row under it.
  while (body.length < 2) {
    body.push([])
    matrix.hLinesBeforeRow.push([])
  }
  const numCols = Math.max(2, ...body.map(row => row.length))
  for (const row of body) {
    while (row.length < numCols) { row.push(ordGroup([])) }
  }
  matrix.cols = new Array(numCols).fill({ type: "align", align: "c" })

  const topLeft = body[0].shift() // TeX places this cell left of the headings.
  const hasTopLeft = Boolean(topLeft && topLeft.body && topLeft.body.length > 0)

  // Create an array for the left column
  const leftColumnBody = new Array(body.length - 1).fill().map(() => [])
  for (let i = 1; i < body.length; i++) {
    // The visible part of the cell
    leftColumnBody[i - 1].push(body[i].shift())
    // A vphantom with contents from the pmatrix, to set minimum cell height
    const phantomBody = [];
    for (let j = 0; j < body[i].length; j++) {
      phantomBody.push(body[i][j])
    }
    leftColumnBody[i - 1].push(phantom(phantomBody, "vphantom"))
  }

  // Create an array for the top row
  const topRowBody = new Array(body.length).fill().map(() => [])
  for (let j = 0; j < body[0].length; j++) {
    topRowBody[0].push(body[0][j])
  }

  // Create a top section for the left column. It holds the top left cell
  // plus a \vphantom of the headings, to match the heading row height.
  // Its \hphantom rows match the row count of the right top section and
  // make it at least as wide as the left column.
  const leftTopBody = new Array(body.length).fill().map(() => [])
  if (hasTopLeft) {
    leftTopBody[0].push(topLeft)
    leftTopBody[0].push(phantom(topRowBody[0].slice(), "vphantom"))
    for (let i = 1; i < body.length; i++) {
      const label = leftColumnBody[i - 1][0]
      leftTopBody[i].push(phantom(label ? label.body : [], "hphantom"))
      leftTopBody[i].push(phantom([], "hphantom"))
    }
    if (topRowBody[0].length > 0) {
      // Make the heading row at least as tall as the top left cell.
      topRowBody[0][0] = ordGroup([topRowBody[0][0], phantom([topLeft], "vphantom")])
    }
  }

  // Copy the rest of the pmatrix, but squashed via \hphantom
  for (let i = 1; i < body.length; i++) {
    for (let j = 0; j < body[0].length; j++) {
      topRowBody[i].push(phantom(body[i][j].body, "hphantom"))
    }
  }

  // Squash the top row of the main {pmatrix}
  for (let j = 0; j < body[0].length; j++) {
    body[0][j] = phantom(body[0][j].body, "hphantom")
  }

  // Now wrap the arrays in the proper parse nodes.

  const leftColumn = arrayNode(leftColumnBody, 1, { "number": 0.04, unit: "em" })
  const topRow = arrayNode(topRowBody, topRowBody.length, null)

  const container = {
    type: "leftright",
    mode: "math",
    body: [matrix],
    left: delimiters ? delimiters[0] : "(",
    right: delimiters ? delimiters[1] : ")",
    rightColor: undefined
  }

  const mover = overset([container], topRow)

  if (!hasTopLeft) {
    return ordGroup([leftColumn, mover])
  }

  // Stack the top left cell over the left column, the same way the headings
  // are stacked over the {pmatrix}. The base includes a \vphantom of the
  // delimited {pmatrix}, so both stacks have the same base height and thus
  // the same gap between base and top section.
  // Keep the base body to a single node. Otherwise supsub.js builds the
  // base as an <mo>, and an HTML parser turns the <mo>'s children into HTML.
  const leftTop = arrayNode(leftTopBody, 1, { "number": 0.04, unit: "em" })
  const leftBase = ordGroup([leftColumn, phantom([container], "vphantom")])
  const leftMover = overset([leftBase], leftTop)

  return ordGroup([leftMover, mover])
}
