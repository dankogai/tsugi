// regex: a text of 2 * 10^5 words, made as wordcount's is, searched by
// regular expressions of the standard library, POSIX's: how many matches
// three patterns have, and the text with each `(su|me)(no|ha)` written as
// its second group, a `-` and its first: its length and first 40 bytes.
#include <regex.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define WORDS 200000

static const char *syllables[] = {
    "ka", "ri", "to", "su", "me", "no", "ha", "yu",
    "ze", "po", "la", "mi", "do", "ne", "fu", "wo",
};

static uint32_t seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
static uint32_t next(void) { return seed = seed * 1664525u + 1013904223u; }

static regex_t compiled(const char *pattern) {
  regex_t re;
  if (regcomp(&re, pattern, REG_EXTENDED)) exit(1);
  return re;
}

// The first match of `re` in text[from, length) in m, or 0 if none.
static int search(regex_t *re, const char *text, size_t from, size_t length,
                  regmatch_t *m, size_t groups) {
  m[0].rm_so = from;
  m[0].rm_eo = length;
  int flags = REG_STARTEND | (from > 0 ? REG_NOTBOL : 0);
  return regexec(re, text, groups, m, flags) == 0;
}

static long matches(const char *pattern, const char *text, size_t length) {
  regex_t re = compiled(pattern);
  regmatch_t m[1];
  long n = 0;
  for (size_t at = 0; search(&re, text, at, length, m, 1); at = m[0].rm_eo)
    n++;
  regfree(&re);
  return n;
}

int main(void) {
  // The text.
  char *text = malloc(WORDS * 7);
  size_t length = 0;
  for (int i = 0; i < WORDS; i++) {
    if (i > 0) text[length++] = ' ';
    int n = 1 + (next() >> 16) % 3;
    for (int k = 0; k < n; k++) {
      memcpy(text + length, syllables[next() >> 28], 2);
      length += 2;
    }
  }
  text[length] = 0;

  printf("%ld\n", matches("ka(ri|to)+su", text, length));
  printf("%ld\n", matches("[mn][eo] [mn][eo]", text, length));
  printf("%ld\n", matches("(ze|po)[a-z]*la", text, length));

  // The text with the groups of each match swapped.
  regex_t re = compiled("(su|me)(no|ha)");
  regmatch_t m[3];
  char *out = malloc(length + length / 4 + 1);
  size_t n = 0, at = 0;
  for (; search(&re, text, at, length, m, 3); at = m[0].rm_eo) {
    memcpy(out + n, text + at, m[0].rm_so - at);
    n += m[0].rm_so - at;
    memcpy(out + n, text + m[2].rm_so, m[2].rm_eo - m[2].rm_so);
    n += m[2].rm_eo - m[2].rm_so;
    out[n++] = '-';
    memcpy(out + n, text + m[1].rm_so, m[1].rm_eo - m[1].rm_so);
    n += m[1].rm_eo - m[1].rm_so;
  }
  memcpy(out + n, text + at, length - at);
  n += length - at;
  printf("%zu %.40s\n", n, out);
  regfree(&re);
  free(text), free(out);
  return 0;
}
