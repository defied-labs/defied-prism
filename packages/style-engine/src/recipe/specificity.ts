/**
 * CSS selector specificity (Selectors Level 4) for the selectors the recipe
 * compiler emits: classes, attributes, pseudo-classes, `::placeholder`,
 * descendant combinators and `:is()` / `:not()` / `:where()` with selector
 * lists. Anything else throws, so a new selector shape can't silently get a
 * wrong native order.
 */
export type Specificity = [ids: number, classes: number, types: number];

const add = (a: Specificity, b: Specificity): Specificity => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const max = (list: Specificity[]): Specificity =>
  list.reduce((best, s) => {
    for (let i = 0; i < 3; i++) if (s[i] !== best[i]) return s[i]! > best[i]! ? s : best;
    return best;
  }, [0, 0, 0] as Specificity);

/** Splits on commas outside parentheses and brackets. */
function splitList(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  }
  return [...out, list.slice(start)].map((s) => s.trim());
}

/** Index just past the bracket matching the opener at `from`. */
function closing(selector: string, from: number, open: string, close: string): number {
  let depth = 0;
  for (let i = from; i < selector.length; i++) {
    if (selector[i] === open) depth++;
    else if (selector[i] === close && --depth === 0) return i + 1;
  }
  throw new Error(`[prism] Unbalanced "${open}" in selector "${selector}".`);
}

export function specificity(selector: string): Specificity {
  let total: Specificity = [0, 0, 0];
  let i = 0;
  while (i < selector.length) {
    const c = selector[i]!;
    if (c === " " || c === ">" || c === "*") {
      i++;
    } else if (c === "#") {
      const m = /^#[\w-]+/.exec(selector.slice(i))!;
      total = add(total, [1, 0, 0]);
      i += m[0].length;
    } else if (c === ".") {
      const m = /^\.[\w-]+/.exec(selector.slice(i))!;
      total = add(total, [0, 1, 0]);
      i += m[0].length;
    } else if (c === "[") {
      total = add(total, [0, 1, 0]);
      i = closing(selector, i, "[", "]");
    } else if (selector.startsWith("::", i)) {
      const m = /^::[\w-]+/.exec(selector.slice(i))!;
      total = add(total, [0, 0, 1]);
      i += m[0].length;
    } else if (c === ":") {
      const m = /^:([\w-]+)(\()?/.exec(selector.slice(i));
      if (!m) throw new Error(`[prism] Can't read selector "${selector}" at ${i}.`);
      const name = m[1]!;
      if (!m[2]) {
        total = add(total, [0, 1, 0]);
        i += m[0].length;
        continue;
      }
      const open = i + m[0].length - 1;
      const end = closing(selector, open, "(", ")");
      const args = selector.slice(open + 1, end - 1);
      if (name === "where") {
        // contributes nothing
      } else if (name === "is" || name === "not" || name === "has") {
        total = add(total, max(splitList(args).map(specificity)));
      } else if (name === "nth-child" || name === "nth-of-type") {
        total = add(total, [0, 1, 0]);
      } else {
        throw new Error(`[prism] Unsupported pseudo-class ":${name}()" in selector "${selector}".`);
      }
      i = end;
    } else if (/[a-z]/i.test(c)) {
      const m = /^[a-z][\w-]*/i.exec(selector.slice(i))!;
      total = add(total, [0, 0, 1]);
      i += m[0].length;
    } else {
      throw new Error(`[prism] Can't read selector "${selector}" at ${i}.`);
    }
  }
  return total;
}
