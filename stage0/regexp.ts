// Checks a RegExp literal, `/source/switches`, as the RegExp of
// core.tsugi reads one: `rxParse` there and `checkRegExp` here go through a
// pattern in the same order and find the same first mistake, worded the
// same. Nothing here matches anything; core.tsugi compiles the pattern
// when the program runs.

// ---- Unicode names ----
const CATEGORIES =
  "Cc=Control=cntrl Cf=Format Co=Private_Use Cs=Surrogate Ll=Lowercase_Letter Lm=Modifier_Letter Lo=Other_Letter Lt=Titlecase_Letter Lu=Uppercase_Letter Mc=Spacing_Mark Me=Enclosing_Mark Mn=Nonspacing_Mark Nd=Decimal_Number=digit Nl=Letter_Number No=Other_Number Pc=Connector_Punctuation Pd=Dash_Punctuation Pe=Close_Punctuation Pf=Final_Punctuation Pi=Initial_Punctuation Po=Other_Punctuation Ps=Open_Punctuation Sc=Currency_Symbol Sk=Modifier_Symbol Sm=Math_Symbol So=Other_Symbol Zl=Line_Separator Zp=Paragraph_Separator Zs=Space_Separator C=Other Cn=Unassigned L=Letter LC=Cased_Letter M=Mark=Combining_Mark N=Number P=Punctuation=punct S=Symbol Z=Separator";
const SCRIPTS =
  "Adlm=Adlam Aghb=Caucasian_Albanian Ahom=Ahom Arab=Arabic Armi=Imperial_Aramaic Armn=Armenian Avst=Avestan Bali=Balinese Bamu=Bamum Bass=Bassa_Vah Batk=Batak Beng=Bengali Berf=Beria_Erfe Bhks=Bhaiksuki Bopo=Bopomofo Brah=Brahmi Brai=Braille Bugi=Buginese Buhd=Buhid Cakm=Chakma Cans=Canadian_Aboriginal Cari=Carian Cham=Cham Cher=Cherokee Chrs=Chorasmian Copt=Coptic=Qaac Cpmn=Cypro_Minoan Cprt=Cypriot Cyrl=Cyrillic Deva=Devanagari Diak=Dives_Akuru Dogr=Dogra Dsrt=Deseret Dupl=Duployan Egyp=Egyptian_Hieroglyphs Elba=Elbasan Elym=Elymaic Ethi=Ethiopic Gara=Garay Geor=Georgian Glag=Glagolitic Gong=Gunjala_Gondi Gonm=Masaram_Gondi Goth=Gothic Gran=Grantha Grek=Greek Gujr=Gujarati Gukh=Gurung_Khema Guru=Gurmukhi Hang=Hangul Hani=Han Hano=Hanunoo Hatr=Hatran Hebr=Hebrew Hira=Hiragana Hluw=Anatolian_Hieroglyphs Hmng=Pahawh_Hmong Hmnp=Nyiakeng_Puachue_Hmong Hrkt=Katakana_Or_Hiragana Hung=Old_Hungarian Ital=Old_Italic Java=Javanese Jurc=Jurchen Kali=Kayah_Li Kana=Katakana Kawi=Kawi Khar=Kharoshthi Khmr=Khmer Khoj=Khojki Kits=Khitan_Small_Script Knda=Kannada Krai=Kirat_Rai Kthi=Kaithi Lana=Tai_Tham Laoo=Lao Latn=Latin Lepc=Lepcha Limb=Limbu Lina=Linear_A Linb=Linear_B Lisu=Lisu Lyci=Lycian Lydi=Lydian Mahj=Mahajani Maka=Makasar Mand=Mandaic Mani=Manichaean Marc=Marchen Medf=Medefaidrin Mend=Mende_Kikakui Merc=Meroitic_Cursive Mero=Meroitic_Hieroglyphs Mlym=Malayalam Modi=Modi Mong=Mongolian Mroo=Mro Mtei=Meetei_Mayek Mult=Multani Mymr=Myanmar Nagm=Nag_Mundari Nand=Nandinagari Narb=Old_North_Arabian Nbat=Nabataean Newa=Newa Nkoo=Nko Nshu=Nushu Ogam=Ogham Olck=Ol_Chiki Onao=Ol_Onal Orkh=Old_Turkic Orya=Oriya Osge=Osage Osma=Osmanya Ougr=Old_Uyghur Palm=Palmyrene Pauc=Pau_Cin_Hau Pcun=Proto_Cuneiform Perm=Old_Permic Phag=Phags_Pa Phli=Inscriptional_Pahlavi Phlp=Psalter_Pahlavi Phnx=Phoenician Plrd=Miao Prti=Inscriptional_Parthian Rjng=Rejang Rohg=Hanifi_Rohingya Runr=Runic Samr=Samaritan Sarb=Old_South_Arabian Saur=Saurashtra Seal=Seal Sgnw=SignWriting Shaw=Shavian Shrd=Sharada Sidd=Siddham Sidt=Sidetic Sind=Khudawadi Sinh=Sinhala Sogd=Sogdian Sogo=Old_Sogdian Sora=Sora_Sompeng Soyo=Soyombo Sund=Sundanese Sunu=Sunuwar Sylo=Syloti_Nagri Syrc=Syriac Tagb=Tagbanwa Takr=Takri Tale=Tai_Le Talu=New_Tai_Lue Taml=Tamil Tang=Tangut Tavt=Tai_Viet Tayo=Tai_Yo Telu=Telugu Tfng=Tifinagh Tglg=Tagalog Thaa=Thaana Thai=Thai Tibt=Tibetan Tirh=Tirhuta Tnsa=Tangsa Todr=Todhri Tols=Tolong_Siki Toto=Toto Tutg=Tulu_Tigalari Ugar=Ugaritic Vaii=Vai Vith=Vithkuqi Wara=Warang_Citi Wcho=Wancho Xpeo=Old_Persian Xsux=Cuneiform Yezi=Yezidi Yiii=Yi Zanb=Zanabazar_Square Zinh=Inherited=Qaai Zyyy=Common Zzzz=Unknown";
const PROPERTIES =
  "AHex=ASCII_Hex_Digit Alpha=Alphabetic Bidi_C=Bidi_Control Bidi_M=Bidi_Mirrored CI=Case_Ignorable Cased CWCF=Changes_When_Casefolded CWCM=Changes_When_Casemapped CWL=Changes_When_Lowercased CWKCF=Changes_When_NFKC_Casefolded CWT=Changes_When_Titlecased CWU=Changes_When_Uppercased Dash DI=Default_Ignorable_Code_Point Dep=Deprecated Dia=Diacritic Emoji EComp=Emoji_Component EMod=Emoji_Modifier EBase=Emoji_Modifier_Base EPres=Emoji_Presentation XO_NFC=Expands_On_NFC XO_NFD=Expands_On_NFD XO_NFKC=Expands_On_NFKC XO_NFKD=Expands_On_NFKD ExtPict=Extended_Pictographic Ext=Extender Comp_Ex=Full_Composition_Exclusion Gr_Base=Grapheme_Base Gr_Ext=Grapheme_Extend Gr_Link=Grapheme_Link Hex=Hex_Digit Hyphen IDSB=IDS_Binary_Operator IDST=IDS_Trinary_Operator IDSU=IDS_Unary_Operator ID_Compat_Math_Continue ID_Compat_Math_Start IDC=ID_Continue IDS=ID_Start Ideo=Ideographic Join_C=Join_Control LOE=Logical_Order_Exception Lower=Lowercase Math MCM=Modifier_Combining_Mark NChar=Noncharacter_Code_Point Pat_Syn=Pattern_Syntax Pat_WS=Pattern_White_Space PCM=Prepended_Concatenation_Mark QMark=Quotation_Mark Radical RI=Regional_Indicator STerm=Sentence_Terminal SD=Soft_Dotted Term=Terminal_Punctuation UIdeo=Unified_Ideograph Upper=Uppercase VS=Variation_Selector WSpace=White_Space XIDC=XID_Continue XIDS=XID_Start";
const BIDI =
  "AL=Arabic_Letter AN=Arabic_Number B=Paragraph_Separator BN=Boundary_Neutral CS=Common_Separator EN=European_Number ES=European_Separator ET=European_Terminator FSI=First_Strong_Isolate L=Left_To_Right LRE=Left_To_Right_Embedding LRI=Left_To_Right_Isolate LRO=Left_To_Right_Override NSM=Nonspacing_Mark ON=Other_Neutral PDF=Pop_Directional_Format PDI=Pop_Directional_Isolate R=Right_To_Left RLE=Right_To_Left_Embedding RLI=Right_To_Left_Isolate RLO=Right_To_Left_Override S=Segment_Separator WS=White_Space";
// ---- end of Unicode names ----

type Node =
  | { k: "unit" }
  | { k: "seq"; xs: Node[] }
  | { k: "alt"; xs: Node[] }
  | { k: "group"; x: Node }
  | { k: "repeat"; x: Node; low: number; high: number }
  | { k: "zero" } // an assertion or a lookaround
  | { k: "ref" }; // a back reference

// How many units `n` always matches, or -1 if that is not fixed.
function length(n: Node): number {
  switch (n.k) {
    case "unit":
      return 1;
    case "zero":
      return 0;
    case "ref":
      return -1;
    case "group":
      return length(n.x);
    case "seq": {
      let total = 0;
      for (const x of n.xs) {
        const k = length(x);
        if (k < 0) return -1;
        total += k;
      }
      return total;
    }
    case "alt": {
      const k = length(n.xs[0]);
      return n.xs.every((x) => length(x) === k) ? k : -1;
    }
    case "repeat": {
      const k = length(n.x);
      if (k <= 0) return k;
      return n.low !== n.high ? -1 : k * n.low;
    }
  }
}

const POSIX = [
  "alnum",
  "alpha",
  "ascii",
  "blank",
  "cntrl",
  "digit",
  "graph",
  "lower",
  "print",
  "punct",
  "space",
  "upper",
  "word",
  "xdigit",
];

const isDigit = (c: number) => c >= 48 && c <= 57;
const isHex = (c: number) =>
  isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
const isWord = (c: number) =>
  isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const show = (c: number) => String.fromCodePoint(c);

// Characters, as core.tsugi's `graphemeEnd` makes them; Intl.Segmenter
// does the same work.
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// Names as core.tsugi's `rxLoose` compares them.
const loose = (n: string) =>
  [...n].filter((c) => !" _-\t\n\v\f\r".includes(c)).map((c) =>
    c >= "A" && c <= "Z" ? c.toLowerCase() : c
  ).join("");

const named = (names: string, n: string) =>
  names.split(" ").some((v) => v.split("=").some((x) => loose(x) === loose(n)));

// Whether `\p{name}` is a property, as `rxPropertyOf` decides.
function isProperty(name: string): boolean {
  const at = [...name].findIndex((c) => c === "=" || c === ":");
  if (at >= 0) {
    const key = loose(name.slice(0, at));
    const value = name.slice(at + 1);
    if (key === "gc" || key === "generalcategory") {
      return named(CATEGORIES, value);
    }
    if (
      key === "sc" || key === "script" || key === "scx" ||
      key === "scriptextensions"
    ) return named(SCRIPTS, value);
    if (key === "bc" || key === "bidiclass") return named(BIDI, value);
    return false;
  }
  const v = loose(name);
  return ["any", "ascii", "l&", "xan", "xwd", "xps", "xsp", "xuc"].includes(
    v,
  ) ||
    named(CATEGORIES, name) || named(PROPERTIES, name) || named(SCRIPTS, name);
}

// The groups that `(*name:...)` makes, as core.tsugi's `rxAssertionNames`
// has them, two names each.
const ASSERTIONS = [
  "pla",
  "positive_lookahead",
  "nla",
  "negative_lookahead",
  "plb",
  "positive_lookbehind",
  "nlb",
  "negative_lookbehind",
  "atomic",
  "atomic",
  "sr",
  "script_run",
  "asr",
  "atomic_script_run",
  "napla",
  "non_atomic_positive_lookahead",
  "naplb",
  "non_atomic_positive_lookbehind",
];

// The settings at the start of a pattern, as `rxIsSetting` has them.
const SETTINGS = [
  "LF",
  "CR",
  "CRLF",
  "ANYCRLF",
  "ANY",
  "NUL",
  "UTF",
  "UCP",
  "NOTEMPTY",
  "NOTEMPTY_ATSTART",
  "NO_AUTO_POSSESS",
  "NO_DOTSTAR_ANCHOR",
  "NO_JIT",
  "NO_START_OPT",
  "LIMIT_MATCH",
  "LIMIT_DEPTH",
  "LIMIT_HEAP",
  "LIMIT_RECURSION",
  "BSR_ANYCRLF",
  "BSR_UNICODE",
];

const VERBS = [
  "FAIL",
  "F",
  "ACCEPT",
  "COMMIT",
  "PRUNE",
  "SKIP",
  "THEN",
  "MARK",
  "",
];

// Why `source` with `switches` is not a pattern, or undefined if it is.
export function checkRegExp(
  source: string,
  switches: string,
): string | undefined {
  const sw = { i: false, m: false, s: false, x: false, n: false };
  let bytesMode = false;
  let unicode = false;
  for (const s of switches) {
    if (s === "i" || s === "m" || s === "s" || s === "x" || s === "n") {
      sw[s] = true;
    } else if (s === "b") bytesMode = true;
    else if (s === "u") unicode = true;
    else return "unknown switch `" + s + "`";
  }
  if (bytesMode && unicode) {
    return "the switches `b` and `u` cannot both be on";
  }
  const cps = [...source].map((c) => c.codePointAt(0)!);
  let i = 0;
  let error: string | undefined;
  let groups = 0;
  const names = new Map<string, number>();
  const refs: number[] = [];
  const namedRefs: string[] = [];
  let flags = { ...sw };
  const call: Node = { k: "ref" };

  const failed = (why: string) => {
    if (error === undefined) error = why;
    i = cps.length;
  };
  const more = () => i < cps.length;
  const peek = (k: number) => i + k < cps.length ? cps[i + k] : -1;
  const eat = (c: number) => {
    if (peek(0) !== c) return false;
    i++;
    return true;
  };
  const skip = () => {
    if (!flags.x) return;
    while (more()) {
      const c = cps[i];
      if (c === 35) { while (more() && cps[i] !== 10) i++; }
      else if (c === 32 || (c >= 9 && c <= 13)) i++;
      else return;
    }
  };
  const text = (from: number, to: number) =>
    String.fromCodePoint(...cps.slice(from, to));

  // The units of literal code points: characters, or bytes.
  const units = (pending: number[]): Node[] => {
    if (error !== undefined) return [];
    if (bytesMode) return pending.map(() => ({ k: "unit" }));
    const s = String.fromCodePoint(...pending);
    return [...segmenter.segment(s)].map(() => ({ k: "unit" }));
  };

  const number = (from: number): [number, number] => {
    let j = from;
    let n = 0;
    while (j < cps.length && isDigit(cps[j])) {
      if (n <= 1000000) n = n * 10 + cps[j] - 48;
      j++;
    }
    return [n, j];
  };

  const quantifier = (): [number, number] | undefined => {
    const c = peek(0);
    let low = 0;
    let high = -1;
    if (c === 42) i++;
    else if (c === 43) {
      low = 1;
      i++;
    } else if (c === 63) {
      high = 1;
      i++;
    } else if (c === 123) {
      const [a, j] = number(i + 1);
      const first = j > i + 1;
      let k = j;
      let b = 0;
      let second = false;
      let comma = false;
      if (k < cps.length && cps[k] === 44) {
        comma = true;
        const [m, l] = number(k + 1);
        second = l > k + 1;
        b = m;
        k = l;
      }
      if (k >= cps.length || cps[k] !== 125 || (!first && !second)) {
        return undefined;
      }
      const written = text(i, k + 1);
      i = k + 1;
      low = first ? a : 0;
      high = !comma ? a : second ? b : -1;
      if (low > 65535 || high > 65535) {
        failed("a count is at most 65535");
        return undefined;
      }
      if (high >= 0 && high < low) {
        failed("the counts of `" + written + "` are out of order");
        return undefined;
      }
    } else return undefined;
    if (!eat(63)) eat(43);
    return [low, high];
  };

  const name = (close: number): string => {
    const start = i;
    while (more() && isWord(cps[i])) i++;
    const end = i;
    if (end === start || isDigit(cps[start]) || !eat(close)) {
      failed(
        "a group name is letters, digits and `_`, not first a digit, " +
          "and then `" + show(close) + "`",
      );
      return "";
    }
    return text(start, end);
  };

  const codePoint = (n: number) => {
    if (bytesMode && n > 255) {
      failed("in bytes mode, a byte is at most `\\xff`");
    } else if (n > 0x10ffff) failed("a code point is at most `\\x{10ffff}`");
    else if (!bytesMode && n >= 0xd800 && n <= 0xdfff) {
      failed("a surrogate is not a character");
    }
  };

  const octalFrom = (n: number, more_: number): number => {
    let k = 0;
    while (k < more_ && more() && cps[i] >= 48 && cps[i] <= 55) {
      n = n * 8 + cps[i] - 48;
      i++;
      k++;
    }
    codePoint(n);
    return n;
  };

  // After `\`: a code point, "set" for a set, or a node.
  const escape = (inClass: boolean): number | "set" | Node => {
    if (!more()) {
      failed("`\\` ends the pattern");
      return 0;
    }
    const c = cps[i++];
    if ("dDwWsShHvV".includes(show(c))) return "set";
    const simple = "tnrfea".indexOf(show(c));
    if (simple >= 0) return [9, 10, 13, 12, 27, 7][simple];
    if (c === 120) {
      let n = 0;
      if (eat(123)) {
        const start = i;
        while (more() && isHex(cps[i])) {
          if (n <= 0x10ffff) n = n * 16 + parseInt(show(cps[i]), 16);
          i++;
        }
        if (i === start || !eat(125)) {
          failed("`\\x{` is followed by hex digits and `}`");
          return 0;
        }
      } else {
        let k = 0;
        while (k < 2 && more() && isHex(cps[i])) {
          n = n * 16 + parseInt(show(cps[i]), 16);
          i++;
          k++;
        }
      }
      codePoint(n);
      return n;
    }
    if (c === 111) {
      if (!eat(123)) {
        failed("`\\o` is followed by `{` and octal digits");
        return 0;
      }
      const start = i;
      let n = 0;
      while (more() && cps[i] >= 48 && cps[i] <= 55) {
        if (n <= 0x10ffff) n = n * 8 + cps[i] - 48;
        i++;
      }
      if (i === start || !eat(125)) {
        failed("`\\o{` is followed by octal digits and `}`");
        return 0;
      }
      codePoint(n);
      return n;
    }
    if (c === 99) {
      const x = peek(0);
      if (x < 32 || x > 126) {
        failed("`\\c` needs a character after it");
        return 0;
      }
      i++;
      return (x >= 97 && x <= 122 ? x - 32 : x) ^ 64;
    }
    if (c === 48) return octalFrom(0, 2);
    if (c === 78 && peek(0) === 123 && peek(1) === 85 && peek(2) === 43) {
      i += 3;
      const start = i;
      let n = 0;
      while (more() && isHex(cps[i])) {
        if (n <= 0x10ffff) n = n * 16 + parseInt(show(cps[i]), 16);
        i++;
      }
      if (i === start || !eat(125)) {
        failed("`\\N{U+` is followed by hex digits and `}`");
        return 0;
      }
      if (bytesMode) {
        failed("`\\N{U+...}` is not for bytes mode");
        return 0;
      }
      codePoint(n);
      return n;
    }
    if (c === 112 || c === 80) {
      let n = "";
      if (eat(123)) {
        eat(94);
        const start = i;
        while (more() && cps[i] !== 125) i++;
        if (!more()) {
          failed("`\\p{` is not closed");
          return 0;
        }
        n = text(start, i);
        i++;
      } else {
        const l = peek(0);
        if (!((l >= 65 && l <= 90) || (l >= 97 && l <= 122))) {
          failed("`\\p` is followed by a letter or `{name}`");
          return 0;
        }
        n = show(l);
        i++;
      }
      if (isProperty(n)) return "set";
      failed("`\\p{" + n + "}` is not a property");
      return 0;
    }
    if (inClass) {
      if (c === 98) return 8;
      if (c >= 49 && c <= 55) return octalFrom(c - 48, 2);
      if (c < 128 && isWord(c)) {
        failed("`\\" + show(c) + "` is not an escape in a class");
        return 0;
      }
      return c;
    }
    if (c === 78 || c === 88) return { k: "unit" };
    if (c === 82) {
      return bytesMode
        ? {
          k: "alt",
          xs: [{ k: "seq", xs: [{ k: "unit" }, { k: "unit" }] }, { k: "unit" }],
        }
        : { k: "unit" };
    }
    if ("bBAzZGK".includes(show(c))) return { k: "zero" };
    if (c === 69) return { k: "seq", xs: [] };
    if (c >= 49 && c <= 57) {
      const [n, j] = number(i - 1);
      i = j;
      refs.push(n);
      return { k: "ref" };
    }
    if (c === 103) {
      const open = peek(0);
      if (open === 60 || open === 39) {
        const close = open === 60 ? 62 : 39;
        i++;
        const d = peek(0);
        if (isDigit(d) || ((d === 43 || d === 45) && isDigit(peek(1)))) {
          if (groupNumber(close) < 0) return 0;
          return call;
        }
        namedRefs.push(name(close));
        return call;
      }
      const braced = eat(123);
      const minus = eat(45);
      const [n, j] = number(i);
      if (j > i) {
        i = j;
        if (braced && !eat(125)) {
          failed("`\\g{` is not closed");
          return 0;
        }
        let group = n;
        if (minus) {
          group = groups - n + 1;
          if (n === 0 || group < 1) {
            failed("a relative reference goes back past the first group");
            return 0;
          }
        }
        refs.push(group);
        return { k: "ref" };
      }
      if (braced && !minus) {
        namedRefs.push(name(125));
        return { k: "ref" };
      }
      failed("`\\g` is followed by a group number or `{name}`");
      return 0;
    }
    if (c === 107) {
      const open = peek(0);
      const close = open === 60
        ? 62
        : open === 39
        ? 39
        : open === 123
        ? 125
        : -1;
      if (close < 0) {
        failed("`\\k` is followed by `<name>`, `'name'` or `{name}`");
        return 0;
      }
      i++;
      namedRefs.push(name(close));
      return { k: "ref" };
    }
    if (c < 128 && isWord(c)) {
      failed("`\\" + show(c) + "` is not an escape");
      return 0;
    }
    return c;
  };

  const klass = (): Node => {
    eat(94);
    let first = true;
    while (true) {
      if (!more()) {
        failed("`[` is not closed");
        return { k: "seq", xs: [] };
      }
      const c = cps[i];
      if (c === 93 && !first) {
        i++;
        break;
      }
      first = false;
      if (c === 91 && peek(1) === 58) {
        let j = i + 2;
        if (j < cps.length && cps[j] === 94) j++;
        const start = j;
        while (j < cps.length && cps[j] >= 97 && cps[j] <= 122) j++;
        if (j + 1 < cps.length && cps[j] === 58 && cps[j + 1] === 93) {
          const n = text(start, j);
          if (POSIX.includes(n)) {
            i = j + 2;
            continue;
          }
          failed("`[:" + n + ":]` is not a class");
          return { k: "seq", xs: [] };
        }
      }
      if (c === 92 && peek(1) === 81) {
        i += 2;
        while (more() && !(cps[i] === 92 && peek(1) === 69)) i++;
        if (more()) i += 2;
        continue;
      }
      let lo = -1;
      if (c === 92) {
        i++;
        const e = escape(true);
        if (typeof e === "number") lo = e;
        if (lo < 0) continue;
      } else {
        lo = c;
        i++;
      }
      if (peek(0) === 45 && peek(1) >= 0 && peek(1) !== 93) {
        i++;
        let hi = -1;
        const d = cps[i];
        if (d === 92) {
          i++;
          const e = escape(true);
          if (typeof e === "number") hi = e;
        } else if (!(d === 91 && peek(1) === 58)) {
          hi = d;
          i++;
        }
        if (error !== undefined) return { k: "seq", xs: [] };
        if (hi < 0) {
          failed("a range in a class must end in a character");
          return { k: "seq", xs: [] };
        }
        if (hi < lo) {
          failed(
            "the range `" + show(lo) + "-" + show(hi) + "` is out of order",
          );
          return { k: "seq", xs: [] };
        }
      }
    }
    return { k: "unit" };
  };

  const repeatable = (n: Node) =>
    n.k !== "zero" && !(n.k === "seq" && n.xs.length === 0);

  // In `(?|...)`, `reset` is the number of the last group before it, and
  // each choice numbers its groups from there.
  const choices = (reset = -1): Node[] => {
    const was = { ...flags };
    const alts = [sequence()];
    let most = groups;
    while (eat(124)) {
      if (reset >= 0) {
        most = Math.max(most, groups);
        groups = reset;
      }
      alts.push(sequence());
    }
    groups = Math.max(groups, most);
    flags = was;
    if (!eat(41)) failed("`(` is not closed");
    return alts;
  };

  const body = (): Node => {
    const alts = choices();
    return alts.length === 1 ? alts[0] : { k: "alt", xs: alts };
  };

  function groupNumber(close: number): number {
    const plus = eat(43);
    const minus = !plus && eat(45);
    const [n, j] = number(i);
    i = j;
    if (!eat(close)) {
      failed("a group number is followed by `" + show(close) + "`");
      return -1;
    }
    let g = n;
    if (plus) {
      g = groups + n;
      if (n === 0) {
        failed("a relative reference goes forward by 1 or more");
        return -1;
      }
    } else if (minus) {
      g = groups - n + 1;
      if (n === 0 || g < 1) {
        failed("a relative reference goes back past the first group");
        return -1;
      }
    }
    refs.push(g);
    return g;
  }

  const branches = (): Node | undefined => {
    const alts = choices();
    if (alts.length > 2) {
      failed("a condition has at most two choices");
      return undefined;
    }
    const zero: Node = { k: "zero" };
    const other: Node = alts.length === 2 ? alts[1] : { k: "seq", xs: [] };
    return {
      k: "alt",
      xs: [{ k: "seq", xs: [zero, alts[0]] }, { k: "seq", xs: [zero, other] }],
    };
  };

  const condition = (): Node | undefined => {
    const c = peek(0);
    const d = peek(1);
    if (c === 63) {
      const e = peek(2);
      if (d === 61 || d === 33) {
        i += 2;
        body();
        return branches();
      }
      if (d === 60 && (e === 61 || e === 33)) {
        i += 3;
        const b = body();
        behind(b);
        return branches();
      }
      failed("`(?(?` is followed by `=`, `!`, `<=` or `<!`");
      return undefined;
    }
    if (isDigit(c) || ((c === 43 || c === 45) && isDigit(d))) {
      if (groupNumber(41) < 0) return undefined;
    } else if (c === 60 || c === 39) {
      i++;
      namedRefs.push(name(c === 60 ? 62 : 39));
      if (!eat(41)) {
        failed("the condition of `(?(` ends with `)`");
        return undefined;
      }
    } else if (c === 82 && (d === 41 || d === 38 || isDigit(d))) {
      i++;
      if (eat(38)) namedRefs.push(name(41));
      else if (isDigit(d)) {
        if (groupNumber(41) < 0) return undefined;
      } else i++;
    } else if (i + 7 <= cps.length && text(i, i + 7) === "DEFINE)") {
      i += 7;
      const alts = choices();
      if (alts.length > 1) {
        failed("`(?(DEFINE)` has only one choice");
        return undefined;
      }
      return { k: "zero" };
    } else {
      namedRefs.push(name(41));
    }
    if (error !== undefined) return undefined;
    return branches();
  };

  const named = (close: number): Node => {
    const n = name(close);
    if (error !== undefined) return { k: "seq", xs: [] };
    const g = groups + 1;
    const m = names.get(n);
    if (m !== undefined && m !== g) {
      failed("the group name `" + n + "` is used twice");
      return { k: "seq", xs: [] };
    }
    for (const [other, k] of names) {
      if (other !== n && k === g) {
        failed("group " + g + " has two names");
        return { k: "seq", xs: [] };
      }
    }
    groups = g;
    names.set(n, g);
    return { k: "group", x: body() };
  };

  // A verb or a group that begins with `(*`, which is passed.
  const verb = (): Node | undefined => {
    const start = i;
    while (more() && cps[i] !== 41 && cps[i] !== 58) i++;
    if (!more()) {
      failed("`(*` is not closed");
      return undefined;
    }
    const n = text(start, i);
    let arg = "";
    if (eat(58)) {
      const k = ASSERTIONS.indexOf(n);
      if (k >= 0) {
        const b = body();
        const kind = Math.floor(k / 2);
        if (kind === 2 || kind === 3 || kind === 8) return behind(b);
        if (kind === 4 || kind === 5 || kind === 6) return { k: "group", x: b };
        return { k: "zero" };
      }
      const from = i;
      while (more() && cps[i] !== 41) i++;
      if (!more()) {
        failed("`(*` is not closed");
        return undefined;
      }
      arg = text(from, i);
      if (arg === "") {
        failed("the name after `(*" + n + ":` is empty");
        return undefined;
      }
      if (n !== "" && n.charCodeAt(0) >= 97) {
        failed("`(*" + n + ":` is not a kind of group");
        return undefined;
      }
    }
    i++;
    if (!VERBS.includes(n)) {
      const written = "`(*" + n + ")`";
      failed(
        written +
          (SETTINGS.includes(n)
            ? " goes at the start of the pattern"
            : " is not a verb"),
      );
      return undefined;
    }
    if ((n === "MARK" || n === "") && arg === "") {
      failed("`(*MARK)` needs a name: `(*MARK:name)`");
      return undefined;
    }
    return { k: "zero" };
  };

  // The settings at the start of a pattern, such as (*UCP).
  const settings = () => {
    while (peek(0) === 40 && peek(1) === 42) {
      let j = i + 2;
      while (
        j < cps.length && ((cps[j] >= 65 && cps[j] <= 90) || cps[j] === 95)
      ) {
        j++;
      }
      const n = text(i + 2, j);
      if (!SETTINGS.includes(n)) return;
      let value = -1;
      if (j < cps.length && cps[j] === 61) {
        const [v, k] = number(j + 1);
        if (k === j + 1) {
          failed("`(*" + n + "=` is followed by digits and `)`");
          return;
        }
        value = v;
        j = k;
      }
      if (j >= cps.length || cps[j] !== 41) {
        failed("`(*" + n + "` is not closed");
        return;
      }
      i = j + 1;
      const limits = n.length > 6 && n.startsWith("LIMIT_");
      if (limits && value < 0) {
        failed("`(*" + n + ")` needs a number: `(*" + n + "=n)`");
        return;
      }
      if (!limits && value >= 0) {
        failed("`(*" + n + ")` takes no number");
        return;
      }
      if (n === "UTF" && bytesMode) {
        failed("`(*UTF)` cannot be on in bytes mode");
        return;
      }
    }
  };

  const behind = (n: Node): Node => {
    const alts = n.k === "alt" ? n.xs : [n];
    for (const a of alts) {
      if (length(a) < 0) failed("a lookbehind must be of a fixed length");
    }
    return { k: "zero" };
  };

  const group = (): Node | undefined => {
    if (eat(42)) return verb();
    if (!eat(63)) {
      if (flags.n) return body();
      groups++;
      return { k: "group", x: body() };
    }
    const c = peek(0);
    const d = peek(1);
    if (c === 58) {
      i++;
      return body();
    }
    if (c === 62) {
      i++;
      return { k: "group", x: body() };
    }
    if (c === 61 || c === 33) {
      i++;
      body();
      return { k: "zero" };
    }
    if (c === 60 && (d === 61 || d === 33)) {
      i += 2;
      return behind(body());
    }
    if (c === 42) {
      i++;
      body();
      return { k: "zero" };
    }
    if (c === 60 && d === 42) {
      i += 2;
      return behind(body());
    }
    if (c === 60 || c === 39) {
      i++;
      return named(c === 60 ? 62 : 39);
    }
    if (c === 80 && d === 60) {
      i += 2;
      return named(62);
    }
    if (c === 80 && d === 61) {
      i += 2;
      namedRefs.push(name(41));
      return { k: "ref" };
    }
    if (c === 35) {
      while (more() && cps[i] !== 41) i++;
      if (!eat(41)) failed("`(?#` is not closed");
      return undefined;
    }
    if (c === 124) {
      i++;
      const alts = choices(groups);
      return alts.length === 1 ? alts[0] : { k: "alt", xs: alts };
    }
    if (c === 82 && d === 41) {
      i += 2;
      return call;
    }
    if (c === 38 || (c === 80 && d === 62)) {
      i += c === 38 ? 1 : 2;
      namedRefs.push(name(41));
      return call;
    }
    if (isDigit(c) || ((c === 43 || c === 45) && isDigit(d))) {
      if (groupNumber(41) < 0) return undefined;
      return call;
    }
    if (c === 40) {
      i++;
      return condition();
    }
    let on = true;
    const set = { ...flags };
    const start = i;
    while (more() && cps[i] !== 41 && cps[i] !== 58) {
      const s = show(cps[i]);
      if (s === "-") on = false;
      else if (s === "i" || s === "m" || s === "s" || s === "x" || s === "n") {
        set[s] = on;
      } else if (s === "b" || s === "u") {
        failed("`" + s + "` cannot be switched inside a pattern");
        return undefined;
      } else if (i === start) {
        failed("`(?" + s + "` is not a kind of group");
        return undefined;
      } else {
        failed("unknown switch `" + s + "`");
        return undefined;
      }
      i++;
    }
    if (!more()) {
      failed("`(` is not closed");
      return undefined;
    }
    const colon = cps[i] === 58;
    i++;
    const was = { ...flags };
    flags = set;
    if (!colon) return undefined;
    const n = body();
    flags = was;
    return n;
  };

  const sequence = (): Node => {
    const items: Node[] = [];
    let pending: number[] = [];
    let canRepeat = false;
    const flush = () => {
      if (pending.length === 0) return;
      items.push(...units(pending));
      pending = [];
    };
    while (true) {
      skip();
      if (!more()) break;
      const c = cps[i];
      if (c === 124 || c === 41) break;
      const q = quantifier();
      if (q !== undefined) {
        const [low, high] = q;
        if (pending.length > 0) {
          const us = units(pending);
          pending = [];
          const last = us.pop()!;
          items.push(...us, { k: "repeat", x: last, low, high });
        } else if (canRepeat) {
          const last = items.pop()!;
          items.push({ k: "repeat", x: last, low, high });
        } else {
          failed("`" + show(c) + "` follows nothing to repeat");
          break;
        }
        canRepeat = false;
        continue;
      }
      if (c === 92 && peek(1) === 81) {
        i += 2;
        while (more() && !(cps[i] === 92 && peek(1) === 69)) {
          pending.push(cps[i]);
          i++;
        }
        if (more()) i += 2;
        continue;
      }
      if (c === 92) {
        i++;
        const e = escape(false);
        if (typeof e === "number") pending.push(e);
        else if (e === "set") {
          flush();
          items.push({ k: "unit" });
          canRepeat = true;
        } else {
          flush();
          items.push(e);
          canRepeat = repeatable(e);
        }
        continue;
      }
      if (c === 40 || c === 91 || c === 46 || c === 94 || c === 36) {
        flush();
        i++;
        canRepeat = true;
        if (c === 40) {
          const g = group();
          if (g !== undefined) {
            items.push(g);
            canRepeat = repeatable(g);
          } else canRepeat = false;
        } else if (c === 91) items.push(klass());
        else if (c === 46) items.push({ k: "unit" });
        else {
          items.push({ k: "zero" });
          canRepeat = false;
        }
        continue;
      }
      pending.push(c);
      i++;
    }
    flush();
    return items.length === 1 ? items[0] : { k: "seq", xs: items };
  };

  function alternation(): Node {
    const alts = [sequence()];
    while (eat(124)) alts.push(sequence());
    return alts.length === 1 ? alts[0] : { k: "alt", xs: alts };
  }

  settings();
  alternation();
  if (more()) failed("`)` closes nothing");
  for (const n of refs) {
    if (n > groups) failed("group " + n + " does not exist");
  }
  for (const n of namedRefs) {
    if (!names.has(n)) failed("there is no group named `" + n + "`");
  }
  return error;
}
