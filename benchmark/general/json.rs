// json: a document of 100000 items made from a generator, written as JSON,
// read back, walked all the way down, and written again. Then the lengths
// of the two texts, and what the walk counted: objects, arrays, keys,
// strings and their characters, numbers and their sum. Rust's standard
// library has no JSON, and no crates are fetched here, so here is a small
// reader and writer, as json.c has: what RFC 8259 has, but for \u escapes
// past ASCII.
use std::fmt::Write;

const ITEMS: usize = 100000;

const SYLLABLES: [&str; 16] = [
    "ka", "ri", "to", "su", "me", "no", "ha", "yu", //
    "ze", "po", "la", "mi", "do", "ne", "fu", "wo",
];

struct Generator {
    seed: u32,
}

impl Generator {
    // The next number: x * 1664525 + 1013904223, modulo 2^32.
    fn next(&mut self) -> u32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        self.seed
    }
}

// A value: null, true or false, a number, a string, an array or an object.
// An object holds its keys in order, each with its value.
enum Value {
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    Array(Vec<Value>),
    Object(Vec<(String, Value)>),
}

// Writing.

fn write_string(out: &mut String, s: &str) {
    out.push('"');
    let mut start = 0;
    for (i, c) in s.bytes().enumerate() {
        if c == b'"' || c == b'\\' || c < 0x20 {
            out.push_str(&s[start..i]);
            if c == b'"' || c == b'\\' {
                out.push('\\');
                out.push(c as char);
            } else {
                write!(out, "\\u{c:04x}").unwrap();
            }
            start = i + 1;
        }
    }
    out.push_str(&s[start..]);
    out.push('"');
}

fn write_value(out: &mut String, v: &Value) {
    match v {
        Value::Null => out.push_str("null"),
        Value::Bool(true) => out.push_str("true"),
        Value::Bool(false) => out.push_str("false"),
        // A whole number without a point, any other the fewest digits
        // that read back as the same number.
        Value::Number(x) => write!(out, "{x}").unwrap(),
        Value::String(s) => write_string(out, s),
        Value::Array(items) => {
            out.push('[');
            for (i, item) in items.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                write_value(out, item);
            }
            out.push(']');
        }
        Value::Object(members) => {
            out.push('{');
            for (i, (key, item)) in members.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                write_string(out, key);
                out.push(':');
                write_value(out, item);
            }
            out.push('}');
        }
    }
}

fn to_json(v: &Value) -> String {
    let mut out = String::new();
    write_value(&mut out, v);
    out
}

// Reading: text that is not JSON is an error that says where.

struct Reader<'a> {
    text: &'a str,
    at: usize,
}

impl<'a> Reader<'a> {
    fn fail<T>(&self) -> Result<T, String> {
        let rest = &self.text.as_bytes()[self.at.min(self.text.len())..];
        let shown = &rest[..rest.len().min(20)];
        Err(format!("not JSON at {}", String::from_utf8_lossy(shown)))
    }

    fn peek(&self) -> Option<u8> {
        self.text.as_bytes().get(self.at).copied()
    }

    fn space(&mut self) {
        while let Some(b' ' | b'\t' | b'\n' | b'\r') = self.peek() {
            self.at += 1;
        }
    }

    fn expect(&mut self, c: u8) -> Result<(), String> {
        self.space();
        if self.peek() != Some(c) {
            return self.fail();
        }
        self.at += 1;
        Ok(())
    }

    fn literal(&mut self, word: &str, v: Value) -> Result<Value, String> {
        if !self.text[self.at..].starts_with(word) {
            return self.fail();
        }
        self.at += word.len();
        Ok(v)
    }

    fn read_string(&mut self) -> Result<String, String> {
        self.expect(b'"')?;
        let mut s = String::new();
        loop {
            let start = self.at;
            while let Some(c) = self.peek() {
                if c == b'"' || c == b'\\' || c < 0x20 {
                    break;
                }
                self.at += 1;
            }
            s.push_str(&self.text[start..self.at]);
            match self.peek() {
                Some(b'"') => break,
                Some(b'\\') => self.at += 1,
                _ => return self.fail(),
            }
            let Some(c) = self.peek() else {
                return self.fail();
            };
            self.at += 1;
            let out = match c {
                b'"' | b'\\' | b'/' => c as char,
                b'b' => '\u{8}',
                b'f' => '\u{c}',
                b'n' => '\n',
                b'r' => '\r',
                b't' => '\t',
                b'u' => {
                    let digits = self.text.get(self.at..self.at + 4);
                    let code = digits
                        .filter(|d| d.bytes().all(|b| b.is_ascii_hexdigit()))
                        .and_then(|d| u8::from_str_radix(d, 16).ok());
                    match code {
                        Some(code) if code <= 0x7f => {
                            self.at += 4;
                            code as char
                        }
                        _ => return self.fail(),
                    }
                }
                _ => return self.fail(),
            };
            s.push(out);
        }
        self.at += 1;
        Ok(s)
    }

    fn read_number(&mut self) -> Result<Value, String> {
        let start = self.at;
        while let Some(b'0'..=b'9' | b'-' | b'+' | b'.' | b'e' | b'E') =
            self.peek()
        {
            self.at += 1;
        }
        match self.text[start..self.at].parse() {
            Ok(x) => Ok(Value::Number(x)),
            Err(_) => {
                self.at = start;
                self.fail()
            }
        }
    }

    fn read_value(&mut self) -> Result<Value, String> {
        self.space();
        match self.peek() {
            Some(b'{') => {
                self.at += 1;
                let mut members = Vec::new();
                self.space();
                if self.peek() == Some(b'}') {
                    self.at += 1;
                    return Ok(Value::Object(members));
                }
                loop {
                    let key = self.read_string()?;
                    self.expect(b':')?;
                    members.push((key, self.read_value()?));
                    self.space();
                    if self.peek() == Some(b'}') {
                        self.at += 1;
                        return Ok(Value::Object(members));
                    }
                    self.expect(b',')?;
                }
            }
            Some(b'[') => {
                self.at += 1;
                let mut items = Vec::new();
                self.space();
                if self.peek() == Some(b']') {
                    self.at += 1;
                    return Ok(Value::Array(items));
                }
                loop {
                    items.push(self.read_value()?);
                    self.space();
                    if self.peek() == Some(b']') {
                        self.at += 1;
                        return Ok(Value::Array(items));
                    }
                    self.expect(b',')?;
                }
            }
            Some(b'"') => Ok(Value::String(self.read_string()?)),
            Some(b'n') => self.literal("null", Value::Null),
            Some(b't') => self.literal("true", Value::Bool(true)),
            Some(b'f') => self.literal("false", Value::Bool(false)),
            _ => self.read_number(),
        }
    }
}

fn parse(text: &str) -> Result<Value, String> {
    let mut reader = Reader { text, at: 0 };
    let v = reader.read_value()?;
    reader.space();
    if reader.at < text.len() {
        return reader.fail();
    }
    Ok(v)
}

// The walk.

#[derive(Default)]
struct Walk {
    objects: usize,
    arrays: usize,
    keys: usize,
    strings: usize,
    chars: usize,
    numbers: usize,
    sum: i64,
}

impl Walk {
    fn visit(&mut self, v: &Value) {
        match v {
            Value::Object(members) => {
                self.objects += 1;
                self.keys += members.len();
                for (_, item) in members {
                    self.visit(item);
                }
            }
            Value::Array(items) => {
                self.arrays += 1;
                for item in items {
                    self.visit(item);
                }
            }
            Value::String(s) => {
                self.strings += 1;
                self.chars += s.len();
            }
            Value::Number(x) => {
                self.numbers += 1;
                self.sum += *x as i64;
            }
            Value::Null | Value::Bool(_) => {}
        }
    }
}

fn item(i: usize, generator: &mut Generator) -> Value {
    let syllable = |x: u32| SYLLABLES[(x & 15) as usize];
    let a = generator.next();
    let name = [syllable(a >> 28), syllable(a >> 24), syllable(a >> 20)];
    let b = generator.next();
    let tags = (0..b >> 30)
        .map(|k| Value::String(syllable(b >> (16 + 4 * k)).to_string()))
        .collect();
    let score = generator.next() >> 22;
    let d = generator.next();
    let pos = vec![
        ("x".to_string(), Value::Number((d >> 22) as f64)),
        ("y".to_string(), Value::Number(((d >> 12) & 1023) as f64)),
    ];
    Value::Object(vec![
        ("id".to_string(), Value::Number(i as f64)),
        ("name".to_string(), Value::String(name.concat())),
        ("tags".to_string(), Value::Array(tags)),
        ("score".to_string(), Value::Number(score as f64)),
        ("pos".to_string(), Value::Object(pos)),
    ])
}

fn main() {
    let mut generator = Generator { seed: 42 };
    let items = (0..ITEMS).map(|i| item(i, &mut generator)).collect();
    let doc = Value::Object(vec![
        ("count".to_string(), Value::Number(ITEMS as f64)),
        ("items".to_string(), Value::Array(items)),
    ]);
    let text = to_json(&doc);
    let parsed = match parse(&text) {
        Ok(v) => v,
        Err(message) => {
            eprintln!("{message}");
            std::process::exit(1);
        }
    };
    let mut walk = Walk::default();
    walk.visit(&parsed);
    let back = to_json(&parsed);
    println!("{} {}", text.len(), back.len());
    println!(
        "{} {} {} {} {} {} {}",
        walk.objects,
        walk.arrays,
        walk.keys,
        walk.strings,
        walk.chars,
        walk.numbers,
        walk.sum
    );
}
