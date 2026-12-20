// json: a document of 100000 items made from a generator, written as JSON
// by the standard library's encoding/json, read back into values of type
// any, walked all the way down, and written again. Then the lengths of the
// two texts, and what the walk counted: objects, arrays, keys, strings and
// their characters, numbers and their sum.
package main

import (
	"encoding/json"
	"fmt"
)

const items = 100000

var syllables = []string{
	"ka", "ri", "to", "su", "me", "no", "ha", "yu",
	"ze", "po", "la", "mi", "do", "ne", "fu", "wo",
}

var seed uint32 = 42

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
func next() uint32 {
	seed = seed*1664525 + 1013904223
	return seed
}

func item(i int) map[string]any {
	a := next()
	name := syllables[a>>28] + syllables[a>>24&15] + syllables[a>>20&15]
	b := next()
	// An empty slice, not nil, which would be written as null.
	tags := []any{}
	for k := range b >> 30 {
		tags = append(tags, syllables[b>>(16+4*k)&15])
	}
	score := next() >> 22
	d := next()
	pos := map[string]any{"x": d >> 22, "y": d >> 12 & 1023}
	return map[string]any{
		"id": i, "name": name, "tags": tags, "score": score, "pos": pos,
	}
}

type walk struct {
	objects, arrays, keys, strings, chars, numbers, sum int
}

func (w *walk) visit(v any) {
	switch v := v.(type) {
	case map[string]any:
		w.objects++
		w.keys += len(v)
		for _, x := range v {
			w.visit(x)
		}
	case []any:
		w.arrays++
		for _, x := range v {
			w.visit(x)
		}
	case string:
		w.strings++
		w.chars += len(v)
	case float64:
		w.numbers++
		w.sum += int(v)
	}
}

func main() {
	list := make([]any, 0, items)
	for i := range items {
		list = append(list, item(i))
	}
	doc := map[string]any{"count": items, "items": list}
	text, err := json.Marshal(doc)
	if err != nil {
		panic(err)
	}
	var parsed any
	if err := json.Unmarshal(text, &parsed); err != nil {
		panic(err)
	}
	var w walk
	w.visit(parsed)
	back, err := json.Marshal(parsed)
	if err != nil {
		panic(err)
	}
	fmt.Println(len(text), len(back))
	fmt.Println(w.objects, w.arrays, w.keys, w.strings, w.chars, w.numbers,
		w.sum)
}
