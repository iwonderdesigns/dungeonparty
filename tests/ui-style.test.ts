import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Keep new styles on the tokens in src/app/style.css. DESIGN.md explains them.
const root = "src/app/";
const files = readdirSync(root, { recursive: true, encoding: "utf8" });
const read = (file: string) => readFileSync(root + file, "utf8");
const tokenBlock = /:root \{[^}]*\}/;
const sheets = files
  .filter((file) => file.endsWith(".css"))
  .map((file) => {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    return {
      file,
      css: file === "style.css" ? css.replace(tokenBlock, "") : css,
    };
  });

// Map surfaces, shadows and scrims over artwork. Remove a color here with its
// last use. Before adding one, check that no token fits.
const literalColors: Record<string, string[]> = {
  "style.css": [
    "#073a2a #09071788 #0a171642 #131a1b #141323e6 #171b1cf5 #244a40 #343142",
    "#354441 #47615b #63ffba55 #86cd83 #a3cf55 #ace858 #fff6c9 #fff8b934",
    "#fff9ea",
  ],
  "adventures/workshop.css": [
    "#006055 #08071388 #08725a #087579 #09091755 #09091799 #134d47 #141323eb",
    "#15142755 #15142788 #343142 #354441 #37272366 #46504d #46504e #672e22",
    "#683822 #80502566 #904321 #a2e7cb #a88152 #d3d1d6 #e4e2e6 #e9d5a0",
    "#ffce7926 #ffdc92 #ffe196 #ffe3a1 #fff #fff5d6 #fff6ce #ffffff66",
  ],
  "markdown-field.css": ["#856bcf88"],
};

it("uses color tokens outside the listed exceptions", () => {
  for (const { file, css } of sheets) {
    const found = css.match(
      /#[\da-f]{3,8}\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([^)]*\)/gi,
    );
    const used = new Set(found?.map((color) => color.toLowerCase()));
    const allowed = (literalColors[file] ?? []).join(" ").split(" ");
    expect([...used].sort(), file).toEqual(allowed.filter(Boolean).sort());
  }
});

it("uses the seven text sizes", () => {
  const stray: string[] = [];
  for (const { file, css } of sheets)
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      for (const [value] of body.matchAll(/\bfont(?:-size)?:[^;]*/g)) {
        const sizes = value.replace(/var\([^)]*\)(\/[\d.]+\w*)?/g, "");
        if (!/\d(?:px|r?em|%|v[wh]|pt)/.test(sizes)) continue;
        const onMap = selector.includes(".map-stage") && /\b12px/.test(sizes);
        const prose = selector.includes(".rich-text") && /\dem\b/.test(sizes);
        if (!onMap && !prose)
          stray.push(`${file} · ${selector.trim()} · ${value}`);
      }
  expect(stray).toEqual([]);
});

it("keeps literal colors and sizes out of class names", () => {
  const stray = files
    .filter((file) => file.endsWith(".tsx"))
    .flatMap((file) =>
      (
        read(file).match(
          /\btext-(?:xs|base|lg|\d?xl|\[[^\]]*\])(?![\w-])|\b(?:bg|text|border|outline|fill|stroke)-\[#[^\]]*\]/g,
        ) ?? []
      ).map((name) => `${file} · ${name}`),
    );
  expect(stray).toEqual([]);
});

it("documents every shared token", () => {
  const [tokens] = read("style.css").match(tokenBlock)!;
  const guide = readFileSync("DESIGN.md", "utf8");
  const missing = [...tokens.matchAll(/^\s*(--[\w-]+):/gm)]
    .map(([, token]) => token)
    .filter((token) => !guide.includes("`" + token + "`"));
  expect(missing).toEqual([]);
});
