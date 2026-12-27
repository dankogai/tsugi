// Builds editors/vscode/syntaxes/tsugi.tmLanguage.json from named fragments.
const r = String.raw;
const out = Deno.args[0];

// Names: Swift's letters, approximated by Unicode categories. `EMOJI` is
// what is past the basic plane, where emoji are.
const EMOJI = r`\x{10000}-\x{EFFFD}`;
const HEAD = r`\p{L}_${EMOJI}`;
// With the joiner that makes one emoji of several.
const REST = r`\p{L}\p{M}\p{N}_\x{200D}${EMOJI}`;
const IC = `[${REST}]`;
const NB = `(?<!${IC})`;
const NA = `(?!${IC})`;
const UP = r`[\p{Lu}\p{Lt}]`;
const LOWER = `(?!${UP})[${HEAD}]${IC}*`;
const UPPER = `${UP}${IC}*`;

// Operator signs: ASCII, then Swift's past ASCII (lexer.tsugi's
// operatorHeads and operatorMarks, without the marks past the basic plane).
const heads = [
  0xa1,
  0xa7,
  0xa9,
  0xa9,
  0xab,
  0xab,
  0xac,
  0xac,
  0xae,
  0xae,
  0xb0,
  0xb1,
  0xb6,
  0xb6,
  0xbb,
  0xbb,
  0xbf,
  0xbf,
  0xd7,
  0xd7,
  0xf7,
  0xf7,
  0x2016,
  0x2017,
  0x2020,
  0x2027,
  0x2030,
  0x203e,
  0x2041,
  0x2053,
  0x2055,
  0x205e,
  0x2190,
  0x23ff,
  0x2500,
  0x2775,
  0x2794,
  0x2bff,
  0x2e00,
  0x2e7f,
  0x3001,
  0x3003,
  0x3008,
  0x3020,
  0x3030,
  0x3030,
];
const marks = [
  0x300,
  0x36f,
  0x1dc0,
  0x1dff,
  0x20d0,
  0x20ff,
  0xfe00,
  0xfe0f,
  0xfe20,
  0xfe2f,
];
const ranges = (xs: number[]) => {
  let s = "";
  for (let k = 0; k < xs.length; k += 2) {
    s += String.fromCharCode(xs[k]);
    if (xs[k + 1] !== xs[k]) s += "-" + String.fromCharCode(xs[k + 1]);
  }
  return s;
};
const ASCII_OP = r`/=\-+!*%<>&|~`;
const OP1 = `[${ASCII_OP}${ranges(heads)}]`;
const OPM = `[${ASCII_OP}${ranges(heads)}${ranges(marks)}]`;
const OPDOT = `[.${ASCII_OP}${ranges(heads)}${ranges(marks)}]`;
// A run stops before `//`, which begins a comment.
const RUN = `(?!//)${OP1}(?:(?!//)${OPM})*`;
const DOTRUN = `\\.\\.(?:(?!//)${OPDOT})*`;

const AFTER = r`[${REST})\]`;
const SPREAD =
  `(?:^\\s*(?!.*=>)|(?<=,|,\\s|${AFTER}>]\\()|(?<=\\[)(?<!${AFTER}?!]\\[))` +
  r`\.\.\.(?=[${HEAD}\p{N}$\[({'"\-]|\.[${HEAD}])`;

const GENIN = r`(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*`;
const GEN = `(<)(${GENIN})(>)`;
const PREFIX = `(?:${LOWER}\\.)?${UPPER}(?:<${GENIN}>)?`;

const D = r`[0-9]+(?:_+[0-9]+)*`;
const H = r`[0-9a-fA-F]+(?:_+[0-9a-fA-F]+)*`;
const O = r`[0-7]+(?:_+[0-7]+)*`;
const B = r`[01]+(?:_+[01]+)*`;
const NUM_NB = NB;
const NUM_NA = r`(?![${HEAD}\p{N}])`;

// Every keyword after which a `/` begins a regular expression: all but
// `self`, `true`, `false` and `nil`.
const KW_OPENS =
  "fn|let|var|typealias|type|struct|union|enum|trait|extend|for|in|use|import|export|match|if|else|while|return|break|continue|try|async|await";
const KW_ALL = KW_OPENS + "|self|true|false|nil";
// The rest of a regular expression, up to its closing `/` on the line.
const RX_REST = r`(?=(?:[^/\\\[\n]|\\.|\[\^?\]?(?:[^\]\\\n]|\\.)*\])+/)`;

const BUILTIN_TYPES =
  "Int8|Int16|Int32|Int64|UInt8|UInt16|UInt32|UInt64|I8|I16|I32|I64|U8|U16|U32|U64|Float32|Float64|F32|F64|VI8x16|VI16x8|VI32x4|VI64x2|VF32x4|VF64x2|BigInt|Byte|Bytes|Bool|Nil|Unit|Text|String|Grapheme|Array|Dict|Dictionary|Map|Hash|Option|Link|Result|Set|Range|Stride|Iterator|Lazy|Any|Complex|GaussianInt|Date|Duration|JSON|SION|RegExp|Match|Random|Response|Promise|ArithmeticError|JSONError|SIONError|FileError|FetchError|FloatingPointClassification|NormalForm";
// The traits of core, and `Printable`, another name of `Textable`.
const CORE_TRAITS =
  "Equatable|Comparable|Hashable|Textable|Printable|Sequence|Joinable|Matchable|Strideable|Elapsing|Numeric|Arithmetic|Integer|BinaryInteger|SignedInteger|UnsignedInteger|FixedWidthInteger|FloatingPoint|ElementaryFunctions";
const CORE_FUNCS =
  "say|print|warn|eprint|input|readLine|args|readFile|writeFile|makeDirectory|exit|die|array|bytes|sequence|eval|typenameOf";
const MATH_FUNCS =
  "sin|cos|tan|asin|acos|atan2|atan|sinh|cosh|tanh|asinh|acosh|atanh|expm1|exp|log1p|log2|log10|log|pow|sqrt|cbrt|hypot|abs|sign|ceil|floor|trunc|round|min|max|random|conj|proj";

const inc = (name: string) => ({ include: name });
const typeParams = { patterns: [inc("#type-inner")] };
const accessor = { name: "punctuation.accessor.tsugi" };
const staticAccessor = { name: "punctuation.accessor.double-colon.tsugi" };

const bytesEscapes = (many: boolean) => [
  ...(many
    ? [{ name: "constant.character.escape.newline.tsugi", match: r`\\$` }]
    : []),
  {
    name: "constant.character.escape.tsugi",
    match: r`\\(?:[ntr0\\"']|x[0-9a-fA-F]{2})`,
  },
  { name: "invalid.illegal.unknown-escape.tsugi", match: r`\\.` },
  {
    name: "invalid.illegal.not-printable-ascii.tsugi",
    match: r`[^\x20-\x7E\r\n]`,
  },
];
const stringEscapes = (many: boolean) => [
  ...(many
    ? [{ name: "constant.character.escape.newline.tsugi", match: r`\\$` }]
    : []),
  {
    name: "constant.character.escape.tsugi",
    match: r`\\(?:[ntr0\\"'` + "`" + r`$]|u\{[0-9a-fA-F]{1,6}\})`,
  },
  { name: "invalid.illegal.unknown-escape.tsugi", match: r`\\.` },
];
const strBegin = { 0: { name: "punctuation.definition.string.begin.tsugi" } };
const strEnd = { 0: { name: "punctuation.definition.string.end.tsugi" } };

const letFunction = (kw: string) => ({
  name: "meta.definition.function.tsugi",
  match:
    `${NB}(${kw})\\s+(?:(${PREFIX})(?:(\\.)|(::))|(\\.)|(::))?(${LOWER})(?:${GEN})?(?=\\()`,
  captures: {
    1: { name: "storage.type.tsugi" },
    2: { patterns: [inc("#type-inner")] },
    3: accessor,
    4: staticAccessor,
    5: accessor,
    6: staticAccessor,
    7: { name: "entity.name.function.tsugi" },
    8: { name: "punctuation.definition.typeparameters.begin.tsugi" },
    9: typeParams,
    10: { name: "punctuation.definition.typeparameters.end.tsugi" },
  },
});

const grammar = {
  $schema:
    "https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json",
  name: "tsugi",
  scopeName: "source.tsugi",
  patterns: [
    inc("#comment"),
    inc("#strings"),
    inc("#regexp"),
    inc("#operator-declarations"),
    inc("#accessors"),
    inc("#labels"),
    inc("#declarations"),
    inc("#operator-function"),
    inc("#closure-parameters"),
    inc("#argument-label"),
    inc("#numbers"),
    inc("#members"),
    inc("#keywords"),
    inc("#dollar"),
    inc("#types"),
    inc("#calls"),
    inc("#names"),
    inc("#operators"),
    inc("#punctuation"),
  ],
  repository: {
    comment: {
      name: "comment.line.double-slash.tsugi",
      begin: "//",
      beginCaptures: { 0: { name: "punctuation.definition.comment.tsugi" } },
      end: "$",
    },
    strings: {
      patterns: [
        {
          name: "string.quoted.triple.single.tsugi",
          begin: "'''",
          beginCaptures: strBegin,
          end: "'''",
          endCaptures: strEnd,
          patterns: bytesEscapes(true),
        },
        {
          name: "string.quoted.single.tsugi",
          begin: "'",
          beginCaptures: strBegin,
          end: "'|$",
          endCaptures: strEnd,
          patterns: bytesEscapes(false),
        },
        {
          name: "string.quoted.triple.double.tsugi",
          begin: '"""',
          beginCaptures: strBegin,
          end: '"""',
          endCaptures: strEnd,
          patterns: stringEscapes(true),
        },
        {
          name: "string.quoted.double.tsugi",
          begin: '"',
          beginCaptures: strBegin,
          end: '"|$',
          endCaptures: strEnd,
          patterns: stringEscapes(false),
        },
        {
          name: "string.template.tsugi",
          begin: "`",
          beginCaptures: strBegin,
          end: "`",
          endCaptures: strEnd,
          patterns: [
            {
              name: "meta.template.expression.tsugi",
              contentName: "meta.embedded.line.tsugi",
              begin: r`\$\{`,
              beginCaptures: {
                0: {
                  name:
                    "punctuation.definition.template-expression.begin.tsugi",
                },
              },
              end: r`\}`,
              endCaptures: {
                0: {
                  name: "punctuation.definition.template-expression.end.tsugi",
                },
              },
              patterns: [inc("#braces"), inc("$self")],
            },
            ...stringEscapes(true),
          ],
        },
      ],
    },
    braces: {
      begin: r`\{`,
      beginCaptures: { 0: { name: "punctuation.section.braces.begin.tsugi" } },
      end: r`\}`,
      endCaptures: { 0: { name: "punctuation.section.braces.end.tsugi" } },
      patterns: [inc("#braces"), inc("$self")],
    },
    regexp: {
      patterns: [
        {
          // After a keyword that is not a value.
          contentName: "string.regexp.tsugi",
          begin: `${NB}(${KW_OPENS})(?!${IC})\\s*(/)(?!/)${RX_REST}`,
          beginCaptures: {
            1: { patterns: [inc("#keywords")] },
            2: {
              name:
                "string.regexp.tsugi punctuation.definition.string.begin.tsugi",
            },
          },
          end: r`(/)([a-z_]*)|$`,
          endCaptures: {
            0: { name: "string.regexp.tsugi" },
            1: { name: "punctuation.definition.string.end.tsugi" },
            2: { name: "keyword.other.flag.regexp.tsugi" },
          },
          patterns: [inc("#regexp-inner")],
        },
        {
          // After an operator or an opening mark, or first on a line. Not
          // after the `^` of a reference, which a value ends with.
          contentName: "string.regexp.tsugi",
          begin:
            `(?:(?<=[=\\-+!*%<>&|~(\\[{,:;?.])\\s*|^\\s*(?=/\\S))(/)(?!/)${RX_REST}`,
          beginCaptures: {
            1: {
              name:
                "string.regexp.tsugi punctuation.definition.string.begin.tsugi",
            },
          },
          end: r`(/)([a-z_]*)|$`,
          endCaptures: {
            0: { name: "string.regexp.tsugi" },
            1: { name: "punctuation.definition.string.end.tsugi" },
            2: { name: "keyword.other.flag.regexp.tsugi" },
          },
          patterns: [inc("#regexp-inner")],
        },
      ],
    },
    "regexp-inner": {
      patterns: [
        {
          name: "constant.other.character-class.set.regexp.tsugi",
          begin: r`(\[)(\^)?\]?`,
          beginCaptures: {
            1: {
              name: "punctuation.definition.character-class.begin.regexp.tsugi",
            },
            2: { name: "keyword.operator.negation.regexp.tsugi" },
          },
          end: r`(\])|$`,
          endCaptures: {
            1: {
              name: "punctuation.definition.character-class.end.regexp.tsugi",
            },
          },
          patterns: [inc("#regexp-escape")],
        },
        inc("#regexp-escape"),
        {
          name: "punctuation.definition.group.regexp.tsugi",
          match: r`\((?:\?(?:[:=!>|]|<[=!]|<[A-Za-z_][A-Za-z0-9_]*>))?|\)`,
        },
        {
          name: "keyword.operator.quantifier.regexp.tsugi",
          match: r`[?*+]|\{[0-9]+(?:,[0-9]*)?\}|\{,[0-9]+\}`,
        },
        { name: "keyword.operator.or.regexp.tsugi", match: r`\|` },
        { name: "keyword.control.anchor.regexp.tsugi", match: r`[\^$]` },
      ],
    },
    "regexp-escape": {
      patterns: [
        {
          name: "constant.other.character-class.regexp.tsugi",
          match: r`\\[pP]\{[^}/]*\}|\\[dDwWsShHvVRXN]`,
        },
        { name: "constant.character.escape.regexp.tsugi", match: r`\\.` },
      ],
    },
    "operator-declarations": {
      patterns: [
        {
          name: "meta.definition.precedencegroup.tsugi",
          begin: `^\\s*(precedencegroup)\\s+(${UPPER})\\s*(\\{)`,
          beginCaptures: {
            1: { name: "storage.type.precedencegroup.tsugi" },
            2: { name: "entity.name.type.precedencegroup.tsugi" },
            3: { name: "punctuation.section.braces.begin.tsugi" },
          },
          end: r`\}`,
          endCaptures: { 0: { name: "punctuation.section.braces.end.tsugi" } },
          patterns: [
            inc("#comment"),
            {
              match:
                `${NB}(higherThan|lowerThan|associativity|assignment)\\s*(:)`,
              captures: {
                1: { name: "keyword.other.precedencegroup.tsugi" },
                2: { name: "punctuation.separator.colon.tsugi" },
              },
            },
            {
              name: "constant.language.tsugi",
              match: `${NB}(?:left|right|none|true|false)${NA}`,
            },
            { name: "entity.name.type.precedencegroup.tsugi", match: UPPER },
            { name: "punctuation.separator.comma.tsugi", match: "," },
          ],
        },
        {
          name: "meta.definition.operator.tsugi",
          match:
            `^\\s*(infix|prefix|postfix)\\s+(operator)\\s+(${OPM}+)(?:\\s*(:)\\s*(${UPPER}))?`,
          captures: {
            1: { name: "storage.modifier.fixity.tsugi" },
            2: { name: "storage.type.operator.tsugi" },
            3: { name: "entity.name.function.operator.tsugi" },
            4: { name: "punctuation.separator.colon.tsugi" },
            5: { name: "entity.name.type.precedencegroup.tsugi" },
          },
        },
      ],
    },
    accessors: {
      // `get .name:T { }`, `set ::name=v:T { }`, `get ([i:I64]):T { }` and
      // `get Type.name:T { }`: not reserved words.
      patterns: [
        {
          name: "meta.definition.property.tsugi",
          match:
            `(?:^|(?<=[{};]))\\s*(?:(export)\\s+)?(get|set)[ \\t]+(?:(${PREFIX})(?:(\\.)|(::))|(\\.)|(::))(${LOWER})(?:\\s*(=)\\s*(${LOWER})(?=\\s*:))?`,
          captures: {
            1: { name: "keyword.control.export.tsugi" },
            2: { name: "storage.type.accessor.tsugi" },
            3: { patterns: [inc("#type-inner")] },
            4: accessor,
            5: staticAccessor,
            6: accessor,
            7: staticAccessor,
            8: { name: "variable.other.property.tsugi" },
            9: { name: "keyword.operator.assignment.tsugi" },
            10: { name: "variable.parameter.tsugi" },
          },
        },
        {
          match:
            `(?:^|(?<=[{};]))\\s*(?:(export)\\s+)?(get|set)(?=[ \\t]+(?:\\[|[^(){};=]*\\(\\[))`,
          captures: {
            1: { name: "keyword.control.export.tsugi" },
            2: { name: "storage.type.accessor.tsugi" },
          },
        },
      ],
    },
    labels: {
      patterns: [
        {
          match: `^\\s*(${LOWER})\\s*(:)(?=\\s*(?:for|while)${NA})`,
          captures: {
            1: { name: "entity.name.label.tsugi" },
            2: { name: "punctuation.separator.colon.tsugi" },
          },
        },
        {
          match: `${NB}(break|continue)[ \\t]+(?!(?:${KW_ALL})${NA})(${LOWER})`,
          captures: {
            1: { name: "keyword.control.flow.tsugi" },
            2: { name: "entity.name.label.tsugi" },
          },
        },
      ],
    },
    declarations: {
      patterns: [
        {
          name: "meta.import.tsugi",
          match:
            `${NB}(use|import)\\s+(?!(?:${KW_ALL})${NA})(${LOWER})(?:\\s+(from)${NA})?`,
          captures: {
            1: { name: "keyword.control.import.tsugi" },
            2: { name: "entity.name.namespace.tsugi" },
            3: { name: "keyword.control.import.tsugi" },
          },
        },
        {
          // `use { area, Point as P } from './geometry.tsugi'`.
          name: "meta.import.tsugi",
          begin: `${NB}(use|import)\\s*(\\{)`,
          beginCaptures: {
            1: { name: "keyword.control.import.tsugi" },
            2: { name: "punctuation.section.braces.begin.tsugi" },
          },
          end: `(\\})(?:\\s*(from)${NA})?`,
          endCaptures: {
            1: { name: "punctuation.section.braces.end.tsugi" },
            2: { name: "keyword.control.import.tsugi" },
          },
          patterns: [
            inc("#comment"),
            { name: "keyword.control.import.tsugi", match: `${NB}as${NA}` },
            inc("#types"),
            inc("#names"),
            { name: "punctuation.separator.comma.tsugi", match: "," },
          ],
        },
        {
          // `union` and `enum`: the choices in the braces are declared there.
          name: "meta.definition.type.tsugi",
          begin:
            `${NB}(?:(recursive)\\s+)?(union|enum)\\s+(${UPPER})(?:${GEN})?`,
          beginCaptures: {
            1: { name: "storage.modifier.recursive.tsugi" },
            2: { name: "storage.type.$2.tsugi" },
            3: { name: "entity.name.type.$2.tsugi" },
            4: { name: "punctuation.definition.typeparameters.begin.tsugi" },
            5: typeParams,
            6: { name: "punctuation.definition.typeparameters.end.tsugi" },
          },
          end: r`(?<=\})|$`,
          patterns: [
            inc("#comment"),
            {
              begin: r`\{`,
              beginCaptures: {
                0: { name: "punctuation.section.braces.begin.tsugi" },
              },
              end: r`\}`,
              endCaptures: {
                0: { name: "punctuation.section.braces.end.tsugi" },
              },
              patterns: [
                {
                  match: `(\\.)(${LOWER})`,
                  captures: {
                    1: { name: "punctuation.accessor.tsugi" },
                    2: { name: "variable.other.enummember.tsugi" },
                  },
                },
                inc("#braces"),
                inc("$self"),
              ],
            },
          ],
        },
        {
          name: "meta.definition.type.tsugi",
          match: `${NB}(struct|trait|typealias)\\s+(${UPPER})(?:${GEN})?`,
          captures: {
            1: { name: "storage.type.$1.tsugi" },
            2: { name: "entity.name.type.$1.tsugi" },
            3: { name: "punctuation.definition.typeparameters.begin.tsugi" },
            4: typeParams,
            5: { name: "punctuation.definition.typeparameters.end.tsugi" },
          },
        },
        {
          // `if let name = e`, `if var p = e`: a pattern follows, not a function.
          match:
            `${NB}(if)\\s+(?:(let)\\s+(${LOWER})(?=\\s*=(?!=))|(var)\\s+(${LOWER})(?=\\s*=(?!=))|(let|var)${NA})`,
          captures: {
            1: { name: "keyword.control.conditional.tsugi" },
            2: { name: "storage.type.tsugi" },
            3: { name: "variable.other.constant.tsugi" },
            4: { name: "storage.type.tsugi" },
            5: { name: "variable.other.readwrite.tsugi" },
            6: { name: "storage.type.tsugi" },
          },
        },
        {
          match:
            `${NB}(for)\\s+(?:(var)\\s+(${LOWER})|(${LOWER}))(?=\\s+in${NA})`,
          captures: {
            1: { name: "keyword.control.loop.tsugi" },
            2: { name: "storage.type.tsugi" },
            3: { name: "variable.other.readwrite.tsugi" },
            4: { name: "variable.other.constant.tsugi" },
          },
        },
        {
          // `let ::(infix +)(...)`, `let I64::(infix %%)(...)`.
          name: "meta.definition.function.operator.tsugi",
          match:
            `${NB}(let|var)\\s+(${PREFIX})?(::)(\\()(infix|prefix|postfix)\\s+(${OPM}+)(\\))`,
          captures: {
            1: { name: "storage.type.tsugi" },
            2: { patterns: [inc("#type-inner")] },
            3: staticAccessor,
            4: { name: "punctuation.section.parens.begin.tsugi" },
            5: { name: "storage.modifier.fixity.tsugi" },
            6: { name: "entity.name.function.operator.tsugi" },
            7: { name: "punctuation.section.parens.end.tsugi" },
          },
        },
        letFunction("let|var"),
        {
          // A property or a variable of a type.
          name: "meta.definition.property.tsugi",
          match:
            `${NB}(let|var)\\s+(?:(${PREFIX})(?:(\\.)|(::))|(\\.)|(::))(${LOWER})`,
          captures: {
            1: { name: "storage.type.tsugi" },
            2: { patterns: [inc("#type-inner")] },
            3: accessor,
            4: staticAccessor,
            5: accessor,
            6: staticAccessor,
            7: { name: "variable.other.property.tsugi" },
          },
        },
        {
          name: "meta.definition.variable.tsugi",
          match: `${NB}(let)\\s+(?!_${NA})(?!(?:${KW_ALL})${NA})(${LOWER})`,
          captures: {
            1: { name: "storage.type.tsugi" },
            2: { name: "variable.other.constant.tsugi" },
          },
        },
        {
          name: "meta.definition.variable.tsugi",
          match: `${NB}(var)\\s+(?!_${NA})(?!(?:${KW_ALL})${NA})(${LOWER})`,
          captures: {
            1: { name: "storage.type.tsugi" },
            2: { name: "variable.other.readwrite.tsugi" },
          },
        },
      ],
    },
    "operator-function": {
      // `T::(infix +)(a, b)`: an operator's function by its name.
      match: `(::)(\\()(infix|prefix|postfix)\\s+(${OPM}+)(\\))`,
      captures: {
        1: staticAccessor,
        2: { name: "punctuation.section.parens.begin.tsugi" },
        3: { name: "storage.modifier.fixity.tsugi" },
        4: { name: "entity.name.function.operator.tsugi" },
        5: { name: "punctuation.section.parens.end.tsugi" },
      },
    },
    "closure-parameters": {
      patterns: [
        {
          // `{ x, y in body }`, `{ var total, x in body }`
          match:
            `(?<=\\{)\\s*((?:(?:let|var)\\s+)?${LOWER}(?:\\s*,\\s*(?:(?:let|var)\\s+)?${LOWER})*)(?=\\s+in${NA})`,
          captures: { 1: { patterns: [inc("#closure-parameter-names")] } },
        },
        {
          // `{ (x, y) in body }`
          match:
            `(?<=\\{)\\s*(\\()\\s*(${LOWER}(?:\\s*,\\s*${LOWER})*\\s*,?)\\s*(\\))(?=\\s*in${NA})`,
          captures: {
            1: { name: "punctuation.section.parens.begin.tsugi" },
            2: { patterns: [inc("#closure-parameter-names")] },
            3: { name: "punctuation.section.parens.end.tsugi" },
          },
        },
      ],
    },
    "closure-parameter-names": {
      patterns: [
        { name: "storage.type.tsugi", match: `${NB}(?:let|var)${NA}` },
        { name: "variable.parameter.tsugi", match: LOWER },
        { name: "punctuation.separator.comma.tsugi", match: "," },
      ],
    },
    "argument-label": {
      // `name:` first in parentheses or braces, after a comma, or first on
      // a line: a parameter where it is declared, a label in a call, a
      // field in a struct literal. The name may be a keyword.
      match: `(?:^|(?<=[(,{]))\\s*(?:(let|var)\\s+)?(${LOWER})\\s*(:)(?!:)`,
      captures: {
        1: { name: "storage.type.tsugi" },
        2: { name: "variable.parameter.tsugi" },
        3: { name: "punctuation.separator.colon.tsugi" },
      },
    },
    numbers: {
      patterns: [
        {
          name: "constant.numeric.float.hexadecimal.tsugi",
          match:
            `${NUM_NB}0[xX](?:${H}(?:\\.(?:${H})?)?|\\.${H})[pP][+-]?${D}${NUM_NA}`,
        },
        {
          match: `${NUM_NB}(0[xX]${H})(n)${NUM_NA}`,
          captures: {
            0: { name: "constant.numeric.bigint.hexadecimal.tsugi" },
            2: { name: "storage.type.numeric.bigint.tsugi" },
          },
        },
        {
          name: "constant.numeric.integer.hexadecimal.tsugi",
          match: `${NUM_NB}0[xX]${H}${NUM_NA}`,
        },
        {
          match: `${NUM_NB}(0[oO]${O})(n)${NUM_NA}`,
          captures: {
            0: { name: "constant.numeric.bigint.octal.tsugi" },
            2: { name: "storage.type.numeric.bigint.tsugi" },
          },
        },
        {
          name: "constant.numeric.integer.octal.tsugi",
          match: `${NUM_NB}0[oO]${O}${NUM_NA}`,
        },
        {
          match: `${NUM_NB}(0[bB]${B})(n)${NUM_NA}`,
          captures: {
            0: { name: "constant.numeric.bigint.binary.tsugi" },
            2: { name: "storage.type.numeric.bigint.tsugi" },
          },
        },
        {
          name: "constant.numeric.integer.binary.tsugi",
          match: `${NUM_NB}0[bB]${B}${NUM_NA}`,
        },
        {
          name: "constant.numeric.float.decimal.tsugi",
          match:
            `${NUM_NB}(?:${D}\\.${D}(?:[eE][+-]?${D})?|${D}[eE][+-]?${D})${NUM_NA}`,
        },
        {
          match: `${NUM_NB}(${D})(n)${NUM_NA}`,
          captures: {
            0: { name: "constant.numeric.bigint.decimal.tsugi" },
            2: { name: "storage.type.numeric.bigint.tsugi" },
          },
        },
        {
          name: "constant.numeric.integer.decimal.tsugi",
          match: `${NUM_NB}${D}${NUM_NA}`,
        },
      ],
    },
    members: {
      patterns: [
        {
          match: `(\\.)(nil)${NA}`,
          captures: { 1: accessor, 2: { name: "constant.language.nil.tsugi" } },
        },
        {
          name: "meta.function-call.tsugi",
          match: `(\\.)(${LOWER})(?=\\()`,
          captures: { 1: accessor, 2: { name: "entity.name.function.tsugi" } },
        },
        {
          match: `(\\.)(${LOWER})`,
          captures: {
            1: accessor,
            2: { name: "variable.other.property.tsugi" },
          },
        },
        {
          // `t.0.1`: members of a tuple, not a float.
          match: r`(\.)([0-9]+)`,
          captures: {
            1: accessor,
            2: { name: "constant.numeric.integer.decimal.tuple-index.tsugi" },
          },
        },
        {
          name: "meta.function-call.tsugi",
          match: `(::)(${LOWER})(?=\\()`,
          captures: {
            1: staticAccessor,
            2: { name: "entity.name.function.tsugi" },
          },
        },
        {
          match: `(::)(${LOWER})`,
          captures: {
            1: staticAccessor,
            2: { name: "variable.other.property.tsugi" },
          },
        },
        {
          // `module.Type`
          match: `${NB}(${LOWER})(\\.)(?=${UP})`,
          captures: { 1: { name: "entity.name.namespace.tsugi" }, 2: accessor },
        },
      ],
    },
    keywords: {
      patterns: [
        {
          name: "keyword.control.conditional.tsugi",
          match: `${NB}(?:if|else|match)${NA}`,
        },
        {
          name: "keyword.control.loop.tsugi",
          match: `${NB}(?:for|while|in)${NA}`,
        },
        {
          name: "keyword.control.flow.tsugi",
          match: `${NB}(?:return|break|continue)${NA}`,
        },
        { name: "keyword.control.try.tsugi", match: `${NB}try${NA}` },
        {
          name: "keyword.control.async.tsugi",
          match: `${NB}(?:async|await)${NA}`,
        },
        {
          name: "keyword.control.import.tsugi",
          match: `${NB}(?:use|import)${NA}`,
        },
        { name: "keyword.control.export.tsugi", match: `${NB}export${NA}` },
        { name: "storage.type.tsugi", match: `${NB}(?:let|var)${NA}` },
        {
          name: "storage.type.$1.tsugi",
          match: `${NB}(struct|union|enum|trait|typealias|extend)${NA}`,
        },
        {
          name: "storage.modifier.recursive.tsugi",
          match: `${NB}recursive(?=\\s+(?:struct|union|typealias)${NA})`,
        },
        {
          // `a as T`, which an `Any` is asked: `as` before a type.
          name: "keyword.operator.cast.tsugi",
          match: `${NB}as(?=[ \\t]+(?:${UP}|\\[|\\())`,
        },
        {
          name: "keyword.other.reserved.tsugi",
          match: `${NB}(?:fn|type)${NA}`,
        },
        {
          name: "constant.language.boolean.$1.tsugi",
          match: `${NB}(true|false)${NA}`,
        },
        { name: "constant.language.nil.tsugi", match: `${NB}nil${NA}` },
        { name: "variable.language.self.tsugi", match: `${NB}self${NA}` },
      ],
    },
    dollar: {
      patterns: [
        { name: "variable.parameter.anonymous.tsugi", match: r`\$[0-9]+` },
        { name: "variable.language.function.tsugi", match: r`\$` },
      ],
    },
    types: {
      patterns: [
        { name: "entity.name.namespace.tsugi", match: `${NB}STD(?=::)` },
        {
          // `Name<A, B>`: `<` right after the name of a type opens its arguments.
          name: "meta.type.generic.tsugi",
          begin: `(${UPPER})(<)(?![=<])`,
          beginCaptures: {
            1: { patterns: [inc("#type-name")] },
            2: { name: "punctuation.definition.typeparameters.begin.tsugi" },
          },
          end: r`(>)|(?=[;{}=])|$`,
          endCaptures: {
            1: { name: "punctuation.definition.typeparameters.end.tsugi" },
          },
          patterns: [inc("#type-inner")],
        },
        inc("#type-name"),
      ],
    },
    "type-name": {
      patterns: [
        { name: "support.type.self.tsugi", match: `${NB}Self${NA}` },
        {
          name: "support.type.tsugi",
          match: `${NB}(?:${BUILTIN_TYPES}|${CORE_TRAITS})${NA}`,
        },
        { name: "entity.name.type.tsugi", match: UPPER },
      ],
    },
    "type-inner": {
      // What stands between `<` and `>`: types, bounds, and their marks.
      patterns: [
        inc("#types"),
        {
          match: `${NB}(${LOWER})(\\.)(?=${UP})`,
          captures: { 1: { name: "entity.name.namespace.tsugi" }, 2: accessor },
        },
        { name: "variable.parameter.tsugi", match: `${LOWER}(?=\\s*:(?!:))` },
        { name: "variable.other.readwrite.tsugi", match: LOWER },
        { name: "punctuation.accessor.double-colon.tsugi", match: "::" },
        { name: "punctuation.accessor.tsugi", match: r`\.` },
        { name: "punctuation.separator.colon.tsugi", match: ":" },
        { name: "punctuation.separator.comma.tsugi", match: "," },
        { name: "keyword.operator.optional.tsugi", match: r`\?` },
        { name: "keyword.operator.reference.tsugi", match: r`\^` },
        { name: "keyword.operator.bound.tsugi", match: r`\+` },
        { name: "punctuation.section.brackets.tsugi", match: r`[\[\]]` },
        { name: "punctuation.section.parens.tsugi", match: r`[()]` },
      ],
    },
    calls: {
      patterns: [
        {
          name: "support.function.tsugi",
          match: `${NB}(?<!\\.)(?:${CORE_FUNCS})(?=\\()`,
        },
        {
          name: "support.function.math.tsugi",
          match: `${NB}(?<!\\.)(?:${MATH_FUNCS})(?=\\()`,
        },
        {
          name: "meta.function-call.tsugi",
          match: `${NB}(${LOWER})(?=\\()`,
          captures: { 1: { name: "entity.name.function.tsugi" } },
        },
      ],
    },
    names: {
      patterns: [
        { name: "variable.language.wildcard.tsugi", match: `${NB}_${NA}` },
        { name: "variable.other.readwrite.tsugi", match: LOWER },
      ],
    },
    operators: {
      patterns: [
        { name: "keyword.operator.assignment.tsugi", match: r`\?\?=(?!=)` },
        { name: "keyword.operator.nil-coalescing.tsugi", match: r`\?\?` },
        { name: "keyword.operator.optional.tsugi", match: r`\?` },
        { name: "keyword.operator.reference.tsugi", match: r`\^` },
        {
          // `...xs` is a spread in a call, after a comma, after a `[` that is no
          // index, and first on a line that is no arm of a `match`. Any other
          // is a range.
          name: "keyword.operator.spread.tsugi",
          match: SPREAD,
        },
        {
          // A run that begins with `..` may hold dots: `...`, `..<`.
          match: DOTRUN,
          captures: {
            0: {
              patterns: [
                { name: "keyword.operator.range.tsugi", match: r`\.\.[.<]$` },
                { name: "keyword.operator.custom.tsugi", match: ".+" },
              ],
            },
          },
        },
        {
          // The longest run is one operator. `$` is the end of the run.
          match: RUN,
          captures: {
            0: {
              patterns: [
                { name: "keyword.operator.arrow.tsugi", match: r`=>$` },
                {
                  name: "keyword.operator.comparison.tsugi",
                  match: r`(?:===|!==|==|!=|<=|>=|<|>)$`,
                },
                {
                  name: "keyword.operator.logical.tsugi",
                  match: r`(?:&&|\|\||!)$`,
                },
                {
                  name: "keyword.operator.assignment.compound.tsugi",
                  match: r`(?:\+\+|&?\*\*|&?<<|&?>>|&?[-+*/]|<\||\|>|[%&|~])=$`,
                },
                { name: "keyword.operator.assignment.tsugi", match: r`=$` },
                {
                  name: "keyword.operator.arithmetic.wrapping.tsugi",
                  match: r`&(?:\*\*|[-+*/])$`,
                },
                {
                  name: "keyword.operator.arithmetic.tsugi",
                  match: r`(?:\*\*|[-+*/%])$`,
                },
                {
                  name: "keyword.operator.concatenation.tsugi",
                  match: r`\+\+$`,
                },
                {
                  name: "keyword.operator.merge.tsugi",
                  match: r`(?:<\||\|>)$`,
                },
                {
                  name: "keyword.operator.bitwise.shift.tsugi",
                  match: r`&?(?:<<|>>)$`,
                },
                { name: "keyword.operator.bitwise.tsugi", match: r`[&|~]$` },
                { name: "keyword.operator.custom.tsugi", match: ".+" },
              ],
            },
          },
        },
      ],
    },
    punctuation: {
      patterns: [
        { name: "punctuation.accessor.double-colon.tsugi", match: "::" },
        { name: "punctuation.accessor.tsugi", match: r`\.` },
        { name: "punctuation.separator.comma.tsugi", match: "," },
        { name: "punctuation.terminator.statement.tsugi", match: ";" },
        { name: "punctuation.separator.colon.tsugi", match: ":" },
        { name: "punctuation.section.braces.begin.tsugi", match: r`\{` },
        { name: "punctuation.section.braces.end.tsugi", match: r`\}` },
        { name: "punctuation.section.brackets.begin.tsugi", match: r`\[` },
        { name: "punctuation.section.brackets.end.tsugi", match: r`\]` },
        { name: "punctuation.section.parens.begin.tsugi", match: r`\(` },
        { name: "punctuation.section.parens.end.tsugi", match: r`\)` },
      ],
    },
  },
};

// ASCII only on disk: code points past it as \uXXXX.
const json = JSON.stringify(grammar, null, 2).replace(
  /[\u0080-￿]/g,
  (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
);
await Deno.writeTextFile(out, json + "\n");
console.log("wrote", out, json.length);
