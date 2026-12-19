// word-count: a text of two million words, each of one to three syllables
// from a generator, split at its spaces and counted in a hash table, which
// C has none of in its standard library, so here is one. Then the number of
// words, of different words, and the ten most frequent, the more frequent
// first and those as frequent in the order of their bytes.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define WORDS 2000000

static const char *syllables[16] = {"ka", "ri", "to", "su", "me", "no",
                                    "ha", "yu", "ze", "po", "la", "mi",
                                    "do", "ne", "fu", "wo"};

static uint32_t seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
static uint32_t next(void) { return seed = seed * 1664525u + 1013904223u; }

typedef struct {
  const char *word;
  size_t length;
  long count;
} Entry;

static Entry *table;
static size_t capacity = 1024, used = 0;

static uint32_t hash(const char *s, size_t n) {
  uint32_t h = 2166136261u;
  for (size_t i = 0; i < n; i++) h = (h ^ (uint8_t)s[i]) * 16777619u;
  return h;
}

static Entry *slot(Entry *t, size_t cap, const char *s, size_t n) {
  size_t i = hash(s, n) & (cap - 1);
  while (t[i].word &&
         !(t[i].length == n && memcmp(t[i].word, s, n) == 0))
    i = (i + 1) & (cap - 1);
  return &t[i];
}

static void grow(void) {
  size_t cap = capacity * 2;
  Entry *t = calloc(cap, sizeof *t);
  for (size_t i = 0; i < capacity; i++)
    if (table[i].word)
      *slot(t, cap, table[i].word, table[i].length) = table[i];
  free(table);
  table = t;
  capacity = cap;
}

static void add(const char *s, size_t n) {
  Entry *e = slot(table, capacity, s, n);
  if (!e->word) {
    e->word = s;
    e->length = n;
    if (++used * 2 > capacity) {
      grow();
      e = slot(table, capacity, s, n);
    }
  }
  e->count++;
}

static int order(const void *a, const void *b) {
  const Entry *x = a, *y = b;
  if (x->count != y->count) return x->count > y->count ? -1 : 1;
  size_t n = x->length < y->length ? x->length : y->length;
  int c = memcmp(x->word, y->word, n);
  if (c) return c;
  return (x->length > y->length) - (x->length < y->length);
}

int main(void) {
  // The text.
  size_t size = 0, room = 1 << 20;
  char *text = malloc(room);
  for (int i = 0; i < WORDS; i++) {
    int n = 1 + (next() >> 16) % 3;
    if (room - size < 8) text = realloc(text, room *= 2);
    if (i > 0) text[size++] = ' ';
    for (int k = 0; k < n; k++) {
      memcpy(text + size, syllables[next() >> 28], 2);
      size += 2;
    }
  }
  // Its words, counted.
  table = calloc(capacity, sizeof *table);
  long words = 0;
  size_t start = 0;
  for (size_t i = 0; i <= size; i++) {
    if (i == size || text[i] == ' ') {
      add(text + start, i - start);
      words++;
      start = i + 1;
    }
  }
  // The most frequent.
  Entry *entries = malloc(used * sizeof *entries);
  size_t m = 0;
  for (size_t i = 0; i < capacity; i++)
    if (table[i].word) entries[m++] = table[i];
  qsort(entries, m, sizeof *entries, order);
  printf("%ld %zu\n", words, m);
  for (size_t i = 0; i < 10 && i < m; i++)
    printf("%.*s %ld\n", (int)entries[i].length, entries[i].word,
           entries[i].count);
  return 0;
}
