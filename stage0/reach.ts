// What of a module is reached: the emitter makes the whole of the runtime
// and sets every variable of core's, and a program needs little of either.
//
// A module is a list of forms, `(func $name ...)` and the like, each the
// text of one with the comments before it. A form names the others it needs
// by their `$name`s, so which are reached is found in the text alone.

// The names in a form, in order, its own first: not those in strings and
// comments, nor most of those of locals.
const NAMES =
  /;;[^\n]*|"(?:[^"\\]|\\[^])*"|(?<!local\.(?:get|set|tee) )\$[^\s()]+/g;

// The name of a form, or "" if it has none and is always there.
function own(form: string): string {
  for (const [s] of form.matchAll(NAMES)) if (s[0] === "$") return s;
  return "";
}

// The forms of a text that is laid out as the runtime is: each begins with
// a line of its own, two blanks in, with its comments above it.
export function forms(text: string): string[] {
  const out: string[] = [];
  let comments = false;
  for (const line of text.split("\n")) {
    if (line === "") continue;
    const comment = line.startsWith("  ;;");
    if (!comments && (comment || line.startsWith("  ("))) out.push(line);
    else out[out.length - 1] += "\n" + line;
    comments = comment;
  }
  return out;
}

// Which of the forms `all` the text `from` leads to: what gives them, by
// their place. `also` has what a variable that is reached leads to
// besides: the function that makes the value it is given at the start.
export class Reached {
  private found = new Set<string>();

  constructor(all: string[], from: string, also: Map<string, string>) {
    const by = new Map(all.map((form) => [own(form), form]));
    const ahead = [from];
    for (let form = ahead.pop(); form !== undefined; form = ahead.pop()) {
      // A segment of data leads nowhere, and may be long.
      if (form.startsWith("  (data ")) continue;
      for (const [name] of form.matchAll(NAMES)) {
        if (name[0] !== "$" || this.found.has(name)) continue;
        const next = by.get(name);
        if (next === undefined) continue;
        this.found.add(name);
        ahead.push(next);
        const more = also.get(name);
        if (more !== undefined) ahead.push(more);
      }
    }
  }

  has(name: string): boolean {
    return this.found.has(name);
  }

  // Whether a name that begins so is reached.
  any(prefix: string): boolean {
    return [...this.found].some((name) => name.startsWith(prefix));
  }

  // Those of `some` that are reached or have no name.
  of(some: string[]): string[] {
    return some.filter((form) => {
      const name = own(form);
      return name === "" || this.found.has(name);
    });
  }
}
