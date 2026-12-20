// word-count: a text of two million words, each of one to three syllables
// from a generator, split at its spaces and counted in a map. Then the
// number of words, of different words, and the ten most frequent, the more
// frequent first and those as frequent in the order of their bytes.
package main

import (
	"cmp"
	"fmt"
	"slices"
	"strings"
)

const words = 2000000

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

type entry struct {
	word  string
	count int
}

func main() {
	// The text.
	var b strings.Builder
	for i := range words {
		if i > 0 {
			b.WriteByte(' ')
		}
		n := 1 + (next()>>16)%3
		for range n {
			b.WriteString(syllables[next()>>28])
		}
	}
	text := b.String()

	// Its words, counted.
	split := strings.Split(text, " ")
	counts := map[string]int{}
	for _, w := range split {
		counts[w]++
	}

	// The most frequent.
	entries := make([]entry, 0, len(counts))
	for w, n := range counts {
		entries = append(entries, entry{w, n})
	}
	slices.SortFunc(entries, func(x, y entry) int {
		return cmp.Or(cmp.Compare(y.count, x.count),
			strings.Compare(x.word, y.word))
	})
	fmt.Println(len(split), len(counts))
	for _, e := range entries[:min(10, len(entries))] {
		fmt.Println(e.word, e.count)
	}
}
