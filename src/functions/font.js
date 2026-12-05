import defineFunction, { normalizeArgument } from "../defineFunction"
import * as mml from "../buildMathML"
import * as mathMLTree from "../mathMLTree"
import { variantChar } from "../replace"
import { exitDelimiterPair } from "./delimiter"

const varNameFonts = ["mathrm", "mathit"];

const isLongVariableName = (group, font) => {
  if (!varNameFonts.includes(font) || !group.body || group.body.type !== "ordgroup" ||
      group.body.body.length === 1) {
    return false
  }
  if (group.body.body[0].type !== "mathord") { return false }
  for (let i = 1; i < group.body.body.length; i++) {
    const parseNodeType = group.body.body[i].type
    if (!(parseNodeType ===  "mathord" ||
    (parseNodeType ===  "textord" && !isNaN(group.body.body[i].text)))) {
      return false
    }
  }
  return true
}

// Is node an <mi> or <mn> whose text is a Unicode Mathematical Alphanumeric
// character, e.g., 𝒙 or 𝟑? Those are already bold and need no font-weight.
const isUnicodeBold = node => {
  if (!(node.type === "mi" || node.type === "mn")) { return false }
  // An <mn> may hold several text nodes, e.g., 𝟏𝟐, so check the combined text.
  const text = node.toText()
  if (!text) { return false }
  const codePoint = text.codePointAt(0)
  return 0x1D400 <= codePoint && codePoint <= 0x1D7FF
}

const applyBoldsymbol = mathGroup => {
  // Unicode supplies bold letters and digits, but not bold radicals, accents, etc.
  // So apply font-weight to the outer element, then reset any direct child that
  // is already a Unicode bold character, to avoid double-bolding it.
  // A Unicode bold character deeper in the tree will be double-bolded. We accept that edge case.
  if (isUnicodeBold(mathGroup)) { return }
  // A row of nothing but Unicode bold characters needs no styling, e.g., \boldsymbol{ab1}.
  if (mathGroup.type === "mrow" && mathGroup.children.every(isUnicodeBold)) { return }
  mathGroup.style.fontWeight = "bold"
  for (const child of mathGroup.children) {
    if (isUnicodeBold(child)) { child.style.fontWeight = "normal" }
  }
}

const mathmlBuilder = (group, style) => {
  const font = group.font
  const newStyle = style.withFont(font)
  const mathGroup = mml.buildGroup(group.body, newStyle)

  if (mathGroup.children.length === 0) { return mathGroup } // empty group, e.g., \mathrm{}
  if (font === "boldsymbol") {
    if (mathGroup.type) {
      applyBoldsymbol(mathGroup)
    } else {
      // A DocumentFragment has no markup of its own, so style each of its children.
      mathGroup.children.forEach(applyBoldsymbol)
    }
    return mathGroup
  }
  // Check if it is possible to consolidate elements into a single <mi> element.
  if (isLongVariableName(group, font)) {
    // This is a \mathrm{…} or \mathit{…} group. It gets special treatment.
    const mi = mathGroup.children[0].children[0].children
      ? mathGroup.children[0].children[0]
      : mathGroup.children[0];
    delete mi.attributes.mathvariant
    for (let i = 1; i < mathGroup.children.length; i++) {
      mi.children[0].text += mathGroup.children[i].children[0].children
        ? mathGroup.children[i].children[0].children[0].text
        : mathGroup.children[i].children[0].text
    }
    if (font === "mathit") {
      // Long <mi> elements are normally rendered in upright font.
      // To get italic, we need to convert each character to the corresponding italic character.
      mi.children[0].text = mi.children[0].text.split("")
        .map(c => variantChar(c, "italic")).join("")
      return mi
    }
    // Otherwise, font is "mathrm". Wrap in a <mpadded> to prevent a Firefox spacing bug.
    const mpadded = new mathMLTree.MathNode("mpadded", [mi])
    mpadded.setAttribute("lspace", "0")
    return mpadded
  }
  return mathGroup
};

const fontAliases = {
  "\\Bbb": "\\mathbb",
  "\\bold": "\\mathbf",
  "\\frak": "\\mathfrak",
  "\\bm": "\\boldsymbol"
};

defineFunction({
  type: "font",
  names: [
    // styles
    "\\mathrm",
    "\\mathit",
    "\\mathbf",
    "\\mathnormal",
    "\\up@greek",
    "\\boldsymbol",

    // families
    "\\mathbb",
    "\\mathcal",
    "\\mathfrak",
    "\\mathscr",
    "\\mathsf",
    "\\mathsfit",
    "\\mathtt",

    // aliases
    "\\Bbb",
    "\\bm",
    "\\bold",
    "\\frak"
  ],
  props: {
    numArgs: 1,
    allowedInArgument: true
  },
  handler: ({ parser, funcName }, args) => {
    const body = normalizeArgument(args[0]);
    let func = funcName;
    if (func in fontAliases) {
      func = fontAliases[func];
    }
    return {
      type: "font",
      mode: parser.mode,
      font: func.slice(1),
      body
    };
  },
  mathmlBuilder
});

// Old font changing functions
defineFunction({
  type: "font",
  names: ["\\rm", "\\sf", "\\tt", "\\bf", "\\it", "\\cal"],
  props: {
    numArgs: 0,
    allowedInText: true
  },
  handler: ({ parser, funcName, breakOnTokenText }, args) => {
    const { mode } = parser;
    exitDelimiterPair(parser, breakOnTokenText);
    const body = parser.parseExpression(true, breakOnTokenText, true);
    const fontStyle = `math${funcName.slice(1)}`;

    return {
      type: "font",
      mode: mode,
      font: fontStyle,
      body: {
        type: "ordgroup",
        mode: parser.mode,
        body
      }
    };
  },
  mathmlBuilder
});
