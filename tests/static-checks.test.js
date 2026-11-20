"use strict";
// Static source checks (Requirements 3.5, 3.7).
// 1. Outside config.js, src/*.js has no magic numbers, colour strings or asset/storage names.
// 2. Functions marked `// @hot` contain no allocating constructs.
// Plain text scanning only: comments and string contents are blanked before checking.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const SRC_DIR = path.join(__dirname, "..", "src");
const ALLOWED_NUMBERS = new Set(["0", "1", "2"]);
const REGEX_PREV = "(,=:[!&|?{};";

// Returns { code, strings }. `code` has the same length and line layout as `text`;
// comments are blanked, string/template/regex contents are blanked (delimiters kept).
function scan(text) {
  const out = text.split("");
  const strings = [];
  const n = text.length;
  let i = 0;
  let prev = ""; // last significant char of code
  let prevWord = "";
  function blank(from, to) {
    for (let k = from; k < to; k++) {
      if (out[k] !== "\n" && out[k] !== "\r") out[k] = " ";
    }
  }
  function lineOf(idx) {
    return text.slice(0, idx).split("\n").length;
  }
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    if (c === "/" && d === "/") {
      let j = i;
      while (j < n && text[j] !== "\n") j++;
      blank(i, j);
      i = j;
    } else if (c === "/" && d === "*") {
      let j = text.indexOf("*/", i + 2);
      j = j === -1 ? n : j + 2;
      blank(i, j);
      i = j;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < n && text[j] !== c) {
        if (text[j] === "\\") j++;
        j++;
      }
      strings.push({ value: text.slice(i + 1, j), line: lineOf(i) });
      blank(i + 1, j);
      i = j + 1;
      prev = c;
      prevWord = "";
    } else if (c === "/" && (prev === "" || REGEX_PREV.includes(prev) || prevWord === "return")) {
      let j = i + 1;
      let inClass = false;
      while (j < n && (text[j] !== "/" || inClass)) {
        if (text[j] === "\\") j++;
        else if (text[j] === "[") inClass = true;
        else if (text[j] === "]") inClass = false;
        j++;
      }
      blank(i + 1, j);
      i = j + 1;
      prev = "/";
      prevWord = "";
    } else {
      if (!/\s/.test(c)) {
        prev = c;
        if (/[A-Za-z_$]/.test(c)) {
          let j = i;
          while (j < n && /[\w$]/.test(text[j])) j++;
          prevWord = text.slice(i, j);
          prev = text[j - 1];
          i = j;
          continue;
        }
        prevWord = "";
      }
      i++;
    }
  }
  return { code: out.join(""), strings };
}

function lineAt(text, idx) {
  return text.slice(0, idx).split("\n").length;
}

function srcFiles() {
  return fs.readdirSync(SRC_DIR).filter((f) => f.endsWith(".js")).sort();
}

test("src files other than config.js have no magic numbers", () => {
  const problems = [];
  const numRe = /(?<![\w$])(?:0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(?![\w$])/g;
  for (const file of srcFiles()) {
    if (file === "config.js") continue;
    const { code } = scan(fs.readFileSync(path.join(SRC_DIR, file), "utf8"));
    code.split("\n").forEach((line, idx) => {
      if (line.includes("Math.PI")) return;
      let m;
      numRe.lastIndex = 0;
      while ((m = numRe.exec(line)) !== null) {
        if (!ALLOWED_NUMBERS.has(m[0])) {
          problems.push(`${file}:${idx + 1}: numeric literal ${m[0]}`);
        }
      }
    });
  }
  assert.deepStrictEqual(problems, []);
});

test("src files other than config.js have no colour, asset path or storage key strings", () => {
  const problems = [];
  for (const file of srcFiles()) {
    if (file === "config.js") continue;
    const { strings } = scan(fs.readFileSync(path.join(SRC_DIR, file), "utf8"));
    for (const s of strings) {
      if (/#[0-9a-fA-F]{3,8}\b/.test(s.value)) problems.push(`${file}:${s.line}: colour string "${s.value}"`);
      if (s.value.includes("assets/")) problems.push(`${file}:${s.line}: asset path "${s.value}"`);
      if (s.value.includes("flappyKiro")) problems.push(`${file}:${s.line}: storage key "${s.value}"`);
    }
  }
  assert.deepStrictEqual(problems, []);
});

// Finds the body (between the braces) of the function that follows each `// @hot` marker.
function hotBodies(raw, code) {
  const bodies = [];
  const markerRe = /\/\/\s*@hot\s*$/gm;
  let m;
  while ((m = markerRe.exec(raw)) !== null) {
    const fn = /\bfunction\b/g;
    fn.lastIndex = m.index + m[0].length;
    const f = fn.exec(code);
    if (!f) continue;
    let p = code.indexOf("(", f.index);
    let depth = 0;
    for (; p < code.length; p++) {
      if (code[p] === "(") depth++;
      else if (code[p] === ")" && --depth === 0) break;
    }
    const open = code.indexOf("{", p);
    depth = 0;
    let close = open;
    for (; close < code.length; close++) {
      if (code[close] === "{") depth++;
      else if (code[close] === "}" && --depth === 0) break;
    }
    bodies.push({ start: open, end: close, name: code.slice(f.index, open).replace(/\s+/g, " ").trim() });
  }
  return bodies;
}

function prevSignificant(body, idx) {
  let k = idx - 1;
  while (k >= 0 && /\s/.test(body[k])) k--;
  if (k < 0) return { ch: "", word: "" };
  let s = k;
  while (s >= 0 && /[\w$]/.test(body[s])) s--;
  return { ch: body[k], word: body.slice(s + 1, k + 1) };
}

function hotViolations(body) {
  const found = [];
  const rules = [
    [/\bnew\b/g, "new"],
    [/\.\.\./g, "spread"],
    [/\.\s*map\s*\(/g, ".map"],
    [/\.\s*filter\s*\(/g, ".filter"],
    [/\.\s*slice\s*\(/g, ".slice"],
    [/\.\s*concat\s*\(/g, ".concat"],
    [/\bArray\s*\.\s*from\b/g, "Array.from"],
    [/=>/g, "arrow function"],
    [/\.\s*bind\s*\(/g, "bind"],
    [/`/g, "template literal"]
  ];
  for (const [re, label] of rules) {
    let m;
    while ((m = re.exec(body)) !== null) found.push({ idx: m.index, label });
  }
  // Array literals: `[` that is not an index/member access.
  for (let k = 0; k < body.length; k++) {
    if (body[k] === "[") {
      const p = prevSignificant(body, k);
      const indexing = /[\w$)\]]/.test(p.ch) && p.word !== "return" && p.word !== "typeof";
      if (!indexing) found.push({ idx: k, label: "array literal" });
    } else if (body[k] === "{") {
      // Skip the function's own opening brace; inner `{` after these tokens is an object literal.
      const p = prevSignificant(body, k);
      if (k > 0 && ("(,=:[?!&|".includes(p.ch) || p.word === "return")) {
        found.push({ idx: k, label: "object literal" });
      }
    }
  }
  return found;
}

test("functions marked // @hot do not allocate", () => {
  const problems = [];
  let hotCount = 0;
  for (const file of srcFiles()) {
    const raw = fs.readFileSync(path.join(SRC_DIR, file), "utf8");
    const { code } = scan(raw);
    for (const b of hotBodies(raw, code)) {
      hotCount++;
      const body = code.slice(b.start + 1, b.end);
      for (const v of hotViolations(body)) {
        problems.push(`${file}:${lineAt(code, b.start + 1 + v.idx)}: ${v.label} in hot function "${b.name}"`);
      }
    }
  }
  assert.ok(hotCount > 0, "expected at least one // @hot function");
  assert.deepStrictEqual(problems, []);
});

test("hot-path scanner detects forbidden constructs (self-check)", () => {
  const sample = "x = [1]; y = {a: 1}; z = a.map(b => b); w = `t`; q = new Foo(); f(...r); a[0];";
  const labels = hotViolations(scan(sample).code).map((v) => v.label);
  for (const l of ["array literal", "object literal", ".map", "arrow function", "template literal", "new", "spread"]) {
    assert.ok(labels.includes(l), l);
  }
  assert.strictEqual(labels.filter((l) => l === "array literal").length, 1);
});
