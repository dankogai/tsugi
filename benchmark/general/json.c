// json: a document of 100000 items made from a generator, written as JSON,
// read back, walked all the way down, and written again. Then the lengths
// of the two texts, and what the walk counted: objects, arrays, keys,
// strings and their characters, numbers and their sum. C's library has no
// JSON, so here is a small reader and writer: what RFC 8259 has, but for
// \u escapes past ASCII.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define ITEMS 100000

static const char *syllables[16] = {"ka", "ri", "to", "su", "me", "no",
                                    "ha", "yu", "ze", "po", "la", "mi",
                                    "do", "ne", "fu", "wo"};

static uint32_t seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
static uint32_t next(void) { return seed = seed * 1664525u + 1013904223u; }

// A value: null, true or false, a number, a string, an array or an object.
// An object holds its keys in `keys`, each with the value of the same
// place in `items`.
typedef enum { NUL, TRUE, FALSE, NUMBER, STRING, ARRAY, OBJECT } Kind;

typedef struct Value {
  Kind kind;
  double number;
  char *string;
  size_t length; // of the string, or of the array or object
  size_t room;
  struct Value *items;
  struct Value *keys;
} Value;

static Value number(double x) { return (Value){.kind = NUMBER, .number = x}; }

static Value string(const char *s, size_t n) {
  char *copy = malloc(n + 1);
  memcpy(copy, s, n);
  copy[n] = 0;
  return (Value){.kind = STRING, .string = copy, .length = n};
}

static void push(Value *v, Value x) {
  if (v->length == v->room) {
    v->room = v->room ? v->room * 2 : 4;
    v->items = realloc(v->items, v->room * sizeof *v->items);
    if (v->kind == OBJECT)
      v->keys = realloc(v->keys, v->room * sizeof *v->keys);
  }
  v->items[v->length++] = x;
}

static void set(Value *v, const char *key, Value x) {
  push(v, x);
  v->keys[v->length - 1] = string(key, strlen(key));
}

static void release(Value *v) {
  for (size_t i = 0; i < v->length && v->kind >= ARRAY; i++) {
    release(&v->items[i]);
    if (v->kind == OBJECT) release(&v->keys[i]);
  }
  free(v->items);
  free(v->keys);
  free(v->string);
}

// Writing.

typedef struct {
  char *bytes;
  size_t length, room;
} Buffer;

static void put(Buffer *b, const char *s, size_t n) {
  if (b->length + n > b->room) {
    while (b->length + n > b->room) b->room = b->room ? b->room * 2 : 16;
    b->bytes = realloc(b->bytes, b->room);
  }
  memcpy(b->bytes + b->length, s, n);
  b->length += n;
}

static void writeString(Buffer *b, const char *s, size_t n) {
  put(b, "\"", 1);
  size_t start = 0;
  for (size_t i = 0; i < n; i++) {
    unsigned char c = s[i];
    if (c == '"' || c == '\\' || c < 0x20) {
      char escape[8];
      put(b, s + start, i - start);
      if (c == '"' || c == '\\') snprintf(escape, sizeof escape, "\\%c", c);
      else snprintf(escape, sizeof escape, "\\u%04x", c);
      put(b, escape, strlen(escape));
      start = i + 1;
    }
  }
  put(b, s + start, n - start);
  put(b, "\"", 1);
}

static void write(Buffer *b, const Value *v) {
  char digits[32];
  switch (v->kind) {
  case NUL: put(b, "null", 4); break;
  case TRUE: put(b, "true", 4); break;
  case FALSE: put(b, "false", 5); break;
  case NUMBER:
    if (v->number == (double)(int64_t)v->number)
      snprintf(digits, sizeof digits, "%lld", (long long)v->number);
    else snprintf(digits, sizeof digits, "%.17g", v->number);
    put(b, digits, strlen(digits));
    break;
  case STRING: writeString(b, v->string, v->length); break;
  case ARRAY:
    put(b, "[", 1);
    for (size_t i = 0; i < v->length; i++) {
      if (i) put(b, ",", 1);
      write(b, &v->items[i]);
    }
    put(b, "]", 1);
    break;
  case OBJECT:
    put(b, "{", 1);
    for (size_t i = 0; i < v->length; i++) {
      if (i) put(b, ",", 1);
      writeString(b, v->keys[i].string, v->keys[i].length);
      put(b, ":", 1);
      write(b, &v->items[i]);
    }
    put(b, "}", 1);
    break;
  }
}

// Reading: text that is not JSON stops the program.

static const char *at;

static void fail(void) {
  fprintf(stderr, "not JSON at %.20s\n", at);
  exit(1);
}

static void space(void) {
  while (*at == ' ' || *at == '\t' || *at == '\n' || *at == '\r') at++;
}

static void expect(char c) {
  space();
  if (*at++ != c) fail();
}

static Value readString(void) {
  expect('"');
  Buffer b = {0};
  for (;;) {
    const char *start = at;
    while (*at != '"' && *at != '\\' && (unsigned char)*at >= 0x20) at++;
    put(&b, start, at - start);
    if (*at == '"') break;
    if (*at++ != '\\') fail();
    char c = *at++, out;
    switch (c) {
    case '"': case '\\': case '/': out = c; break;
    case 'b': out = '\b'; break;
    case 'f': out = '\f'; break;
    case 'n': out = '\n'; break;
    case 'r': out = '\r'; break;
    case 't': out = '\t'; break;
    case 'u': {
      unsigned code;
      if (sscanf(at, "%4x", &code) != 1 || code > 0x7f) fail();
      at += 4;
      out = (char)code;
      break;
    }
    default: fail();
    }
    put(&b, &out, 1);
  }
  at++;
  size_t n = b.length;
  put(&b, "", 1); // a NUL after it, as string() puts
  return (Value){.kind = STRING, .string = b.bytes, .length = n};
}

static Value readValue(void) {
  space();
  Value v = {0};
  switch (*at) {
  case '{':
    at++;
    v.kind = OBJECT;
    space();
    if (*at == '}') { at++; return v; }
    for (;;) {
      Value key = readString();
      expect(':');
      push(&v, readValue());
      v.keys[v.length - 1] = key;
      space();
      if (*at == '}') { at++; return v; }
      expect(',');
    }
  case '[':
    at++;
    v.kind = ARRAY;
    space();
    if (*at == ']') { at++; return v; }
    for (;;) {
      push(&v, readValue());
      space();
      if (*at == ']') { at++; return v; }
      expect(',');
    }
  case '"': return readString();
  case 'n':
    if (strncmp(at, "null", 4)) fail();
    at += 4;
    v.kind = NUL;
    return v;
  case 't':
    if (strncmp(at, "true", 4)) fail();
    at += 4;
    v.kind = TRUE;
    return v;
  case 'f':
    if (strncmp(at, "false", 5)) fail();
    at += 5;
    v.kind = FALSE;
    return v;
  default: {
    char *end;
    v = number(strtod(at, &end));
    if (end == at) fail();
    at = end;
    return v;
  }
  }
}

static Value parse(const char *text) {
  at = text;
  Value v = readValue();
  space();
  if (*at) fail();
  return v;
}

// The walk.

static long objects, arrays, keys, strings, chars, numbers, sum;

static void visit(const Value *v) {
  switch (v->kind) {
  case OBJECT: objects++; keys += v->length; break;
  case ARRAY: arrays++; break;
  case STRING: strings++; chars += v->length; return;
  case NUMBER: numbers++; sum += (long)v->number; return;
  default: return;
  }
  for (size_t i = 0; i < v->length; i++) visit(&v->items[i]);
}

static Value item(int i) {
  Value v = {.kind = OBJECT};
  uint32_t a = next();
  char name[7];
  memcpy(name, syllables[a >> 28], 2);
  memcpy(name + 2, syllables[(a >> 24) & 15], 2);
  memcpy(name + 4, syllables[(a >> 20) & 15], 2);
  uint32_t b = next();
  Value tags = {.kind = ARRAY};
  for (uint32_t k = 0; k < b >> 30; k++)
    push(&tags, string(syllables[(b >> (16 + 4 * k)) & 15], 2));
  uint32_t score = next() >> 22;
  uint32_t d = next();
  Value pos = {.kind = OBJECT};
  set(&pos, "x", number(d >> 22));
  set(&pos, "y", number((d >> 12) & 1023));
  set(&v, "id", number(i));
  set(&v, "name", string(name, 6));
  set(&v, "tags", tags);
  set(&v, "score", number(score));
  set(&v, "pos", pos);
  return v;
}

int main(void) {
  Value doc = {.kind = OBJECT}, items = {.kind = ARRAY};
  for (int i = 0; i < ITEMS; i++) push(&items, item(i));
  set(&doc, "count", number(ITEMS));
  set(&doc, "items", items);
  Buffer text = {0};
  write(&text, &doc);
  put(&text, "", 1);
  Value parsed = parse(text.bytes);
  visit(&parsed);
  Buffer back = {0};
  write(&back, &parsed);
  printf("%zu %zu\n", text.length - 1, back.length);
  printf("%ld %ld %ld %ld %ld %ld %ld\n", objects, arrays, keys, strings,
         chars, numbers, sum);
  release(&doc);
  release(&parsed);
  free(text.bytes);
  free(back.bytes);
  return 0;
}
