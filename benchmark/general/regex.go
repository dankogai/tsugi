// regex: a text of 2 * 10^5 words, made as wordcount's is, searched by
// Go's regexp: how many matches three patterns have, and the text with
// each `(su|me)(no|ha)` written as its second group, a `-` and its first:
// its length and first 40 bytes.
package main

import (
	"fmt"
	"regexp"
	"strings"
)

const words = 200000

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

// How many times the pattern matches the text.
func matches(pattern, text string) int {
	return len(regexp.MustCompile(pattern).FindAllStringIndex(text, -1))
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

	fmt.Println(matches(`ka(ri|to)+su`, text))
	fmt.Println(matches(`[mn][eo] [mn][eo]`, text))
	fmt.Println(matches(`(ze|po)[a-z]*la`, text))
	re := regexp.MustCompile(`(su|me)(no|ha)`)
	swapped := re.ReplaceAllString(text, "${2}-${1}")
	fmt.Println(len(swapped), swapped[:40])
}
