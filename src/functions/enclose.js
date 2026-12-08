import defineFunction from "../defineFunction";
import * as mathMLTree from "../mathMLTree";
import { assertNodeType } from "../parseNode";
import { colorFromSpec, validateColor } from "./color"
import * as mml from "../buildMathML";

const boxTags = ["\\boxed", "\\fcolorbox", "\\colorbox"];

const buildLine = (group, style) => {
  const body = mml.buildGroup(group.body, style)
  if (body.type === "mrow" && body.children.length === 0) {
    return body
  }
  const isOver = group.label === "\\overline"
  // U+203E's Unicode name, "overline", reads well in a screen reader.
  const rule = new mathMLTree.MathNode("mo", [new mathMLTree.TextNode(isOver ? "\u203e" : "_")])
  rule.setAttribute("stretchy", "true")
  // line is rendered by Gecko or non-browser user agents.
  const line = new mathMLTree.MathNode(isOver ? "mover" : "munder", [body, rule])
  line.setAttribute(isOver ? "accent" : "accentunder", "true")
  // Firefox stretches the <mo> to the base width, so it renders the <mo>.
  // Chromium and WebKit do not stretch it reliably. For them, the Temml CSS
  // hides the <mo> and draws a border instead.
  line.classes.push(isOver ? "tml-overline" : "tml-underline")
  // Keep the enclosing row so decorated operator names retain their usual spacing.
  return new mathMLTree.MathNode("mrow", [line])
}

const mathmlBuilder = (group, style) => {
  if (group.label === "\\overline" || group.label === "\\underline") {
    return buildLine(group, style)
  }
  const tag = boxTags.includes(group.label) ? "mrow" : "menclose"
  const node = new mathMLTree.MathNode(tag, [mml.buildGroup(group.body, style)])
  switch (group.label) {
    case "\\cancel":
      node.setAttribute("notation", "updiagonalstrike")
      node.children.push(new mathMLTree.MathNode("mrow", [], ["tml-cancel", "upstrike"]))
      break
    case "\\bcancel":
      node.setAttribute("notation", "downdiagonalstrike")
      node.children.push(new mathMLTree.MathNode("mrow", [], ["tml-cancel", "downstrike"]))
      break
    case "\\sout":
      node.setAttribute("notation", "horizontalstrike")
      node.children.push(new mathMLTree.MathNode("mrow", [], ["tml-cancel", "sout"]))
      break
    case "\\xcancel":
      node.setAttribute("notation", "updiagonalstrike downdiagonalstrike")
      node.children.push(new mathMLTree.MathNode("mrow", [], ["tml-cancel", "tml-xcancel"]))
      break
    // cancelto is handled in cancelto.js
    case "\\longdiv":
      node.setAttribute("notation", "longdiv")
      node.classes.push("longdiv-top")
      node.children.push(new mathMLTree.MathNode("mrow", [], ["longdiv-arc"]))
      break
    case "\\phase":
      node.setAttribute("notation", "phasorangle")
      node.classes.push("phasor-bottom")
      node.children.push(new mathMLTree.MathNode("mrow", [], ["phasor-angle"]))
      break
    case "\\textcircled":
      node.setAttribute("notation", "circle")
      node.classes.push("circle-pad")
      node.children.push(new mathMLTree.MathNode("mrow", [], ["textcircle"]))
      break
    case "\\angl":
      node.setAttribute("notation", "actuarial")
      node.classes.push("actuarial")
      break
    case "\\boxed":
      // \newcommand{\boxed}[1]{\fbox{\m@th$\displaystyle#1$}} from amsmath.sty
      node.style.padding = "3pt"
      node.style.border = "1px solid"
      node.setAttribute("scriptlevel", "0")
      node.setAttribute("displaystyle", "true")
      break
    case "\\fbox":
      node.setAttribute("notation", "box")
      node.classes.push("tml-fbox")
      break
    case "\\fcolorbox":
    case "\\colorbox": {
      // Don't use <menclose>. WebKit would show a radical.
      node.style.padding = "0.3em"  // 3 pt from LaTeX source2e for a 10pt font
      if (group.label === "\\fcolorbox") {
        node.style.border = "0.0667em solid " + String(group.borderColor)
      }
      break
    }
  }
  if (group.backgroundColor) {
    node.setAttribute("mathbackground", group.backgroundColor);
  }
  return node;
};

defineFunction({
  type: "enclose",
  names: ["\\colorbox"],
  props: {
    numArgs: 2,
    numOptionalArgs: 1,
    allowedInText: true,
    argTypes: ["raw", "raw", "text"]
  },
  handler({ parser, funcName }, args, optArgs) {
    const model = optArgs[0] && assertNodeType(optArgs[0], "raw").string
    let color = ""
    if (model) {
      const spec = assertNodeType(args[0], "raw").string
      color = colorFromSpec(model, spec)
    } else {
      color = validateColor(assertNodeType(args[0], "raw").string, parser.gullet.macros)
    }
    const body = args[1];
    return {
      type: "enclose",
      mode: parser.mode,
      label: funcName,
      backgroundColor: color,
      body
    };
  },
  mathmlBuilder
});

defineFunction({
  type: "enclose",
  names: ["\\fcolorbox"],
  props: {
    numArgs: 3,
    numOptionalArgs: 1,
    allowedInText: true,
    argTypes: ["raw", "raw", "raw", "text"]
  },
  handler({ parser, funcName }, args, optArgs) {
    const model = optArgs[0] && assertNodeType(optArgs[0], "raw").string
    let borderColor = ""
    let backgroundColor
    if (model) {
      const borderSpec = assertNodeType(args[0], "raw").string
      const backgroundSpec = assertNodeType(args[0], "raw").string
      borderColor = colorFromSpec(model, borderSpec)
      backgroundColor = colorFromSpec(model, backgroundSpec)
    } else {
      borderColor = validateColor(assertNodeType(args[0], "raw").string, parser.gullet.macros)
      backgroundColor = validateColor(assertNodeType(args[1], "raw").string, parser.gullet.macros)
    }
    const body = args[2];
    return {
      type: "enclose",
      mode: parser.mode,
      label: funcName,
      backgroundColor,
      borderColor,
      body
    };
  },
  mathmlBuilder
});

defineFunction({
  type: "enclose",
  names: ["\\fbox"],
  props: {
    numArgs: 1,
    argTypes: ["hbox"],
    allowedInText: true
  },
  handler({ parser }, args) {
    return {
      type: "enclose",
      mode: parser.mode,
      label: "\\fbox",
      body: args[0]
    };
  }
});

defineFunction({
  type: "enclose",
  names: ["\\angl", "\\cancel", "\\bcancel", "\\xcancel", "\\overline",
    "\\boxed", "\\longdiv", "\\phase"],
  props: {
    numArgs: 1
  },
  handler({ parser, funcName }, args) {
    const body = args[0];
    return {
      type: "enclose",
      mode: parser.mode,
      label: funcName,
      body
    };
  },
  mathmlBuilder
});

defineFunction({
  type: "enclose",
  names: ["\\sout"],
  props: {
    numArgs: 1,
    allowedInText: true
  },
  handler({ parser, funcName }, args) {
    const body = args[0];
    return {
      type: "enclose",
      mode: parser.mode,
      label: funcName,
      body
    };
  },
  mathmlBuilder
});

defineFunction({
  type: "enclose",
  names: ["\\underline"],
  props: {
    numArgs: 1,
    allowedInText: true
  },
  handler({ parser, funcName }, args) {
    const body = args[0];
    return {
      type: "enclose",
      mode: parser.mode,
      label: funcName,
      body
    };
  },
  mathmlBuilder
});


defineFunction({
  type: "enclose",
  names: ["\\textcircled"],
  props: {
    numArgs: 1,
    argTypes: ["text"],
    allowedInArgument: true,
    allowedInText: true
  },
  handler({ parser, funcName }, args) {
    const body = args[0];
    return {
      type: "enclose",
      mode: parser.mode,
      label: funcName,
      body
    };
  },
  mathmlBuilder
});
