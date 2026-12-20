// regex: a text of 2 * 10^5 words, made as wordcount's is, searched by
// regular expressions: how many matches three patterns have, and the text
// with each `(su|me)(no|ha)` written as its second group, a `-` and its
// first: its length and first 40 bytes. Rust's standard library has none,
// and no crates are fetched here, so these are the system's, POSIX's
// regex.h, as regex.c uses, called through Rust's foreign functions. The
// layouts below are macOS's.
use std::ffi::{CStr, CString, c_char, c_int, c_void};

const WORDS: usize = 200000;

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

// regex_t and regmatch_t of <regex.h>.
#[repr(C)]
struct RegexT {
    re_magic: c_int,
    re_nsub: usize,
    re_endp: *const c_char,
    re_g: *mut c_void,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct RegMatch {
    rm_so: i64,
    rm_eo: i64,
}

const REG_EXTENDED: c_int = 0o1;
const REG_NOTBOL: c_int = 0o1;
const REG_STARTEND: c_int = 0o4;

unsafe extern "C" {
    fn regcomp(re: *mut RegexT, pattern: *const c_char, flags: c_int) -> c_int;
    fn regexec(
        re: *const RegexT,
        text: *const c_char,
        groups: usize,
        matches: *mut RegMatch,
        flags: c_int,
    ) -> c_int;
    fn regfree(re: *mut RegexT);
}

// A compiled pattern, freed when it is dropped.
struct Regex(RegexT);

impl Regex {
    fn new(pattern: &CStr) -> Regex {
        let mut re = RegexT {
            re_magic: 0,
            re_nsub: 0,
            re_endp: std::ptr::null(),
            re_g: std::ptr::null_mut(),
        };
        if unsafe { regcomp(&mut re, pattern.as_ptr(), REG_EXTENDED) } != 0 {
            std::process::exit(1);
        }
        Regex(re)
    }

    // The first match in text[from..length] in m, the whole and then each
    // group, or false if none.
    fn search(
        &self,
        text: &CStr,
        from: usize,
        length: usize,
        m: &mut [RegMatch],
    ) -> bool {
        m[0].rm_so = from as i64;
        m[0].rm_eo = length as i64;
        let flags = REG_STARTEND | if from > 0 { REG_NOTBOL } else { 0 };
        let p = text.as_ptr();
        unsafe { regexec(&self.0, p, m.len(), m.as_mut_ptr(), flags) == 0 }
    }
}

impl Drop for Regex {
    fn drop(&mut self) {
        unsafe { regfree(&mut self.0) }
    }
}

fn matches(pattern: &CStr, text: &CStr, length: usize) -> usize {
    let re = Regex::new(pattern);
    let mut m = [RegMatch::default()];
    let mut n = 0;
    let mut at = 0;
    while re.search(text, at, length, &mut m) {
        n += 1;
        at = m[0].rm_eo as usize;
    }
    n
}

fn main() {
    // The text.
    let mut generator = Generator { seed: 42 };
    let mut made = String::new();
    for i in 0..WORDS {
        if i > 0 {
            made.push(' ');
        }
        let n = 1 + (generator.next() >> 16) % 3;
        for _ in 0..n {
            made.push_str(SYLLABLES[(generator.next() >> 28) as usize]);
        }
    }
    let length = made.len();
    let text = CString::new(made).unwrap();

    println!("{}", matches(c"ka(ri|to)+su", &text, length));
    println!("{}", matches(c"[mn][eo] [mn][eo]", &text, length));
    println!("{}", matches(c"(ze|po)[a-z]*la", &text, length));

    // The text with the groups of each match swapped.
    let s = text.to_str().unwrap();
    let re = Regex::new(c"(su|me)(no|ha)");
    let mut m = [RegMatch::default(); 3];
    let span = |m: RegMatch| &s[m.rm_so as usize..m.rm_eo as usize];
    let mut out = String::with_capacity(length + length / 4);
    let mut at = 0;
    while re.search(&text, at, length, &mut m) {
        out.push_str(&s[at..m[0].rm_so as usize]);
        out.push_str(span(m[2]));
        out.push('-');
        out.push_str(span(m[1]));
        at = m[0].rm_eo as usize;
    }
    out.push_str(&s[at..]);
    println!("{} {}", out.len(), &out[..40]);
}
