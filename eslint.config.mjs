import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
const popups = ["alert", "confirm", "prompt"].map((name) => ({
  name,
  message: "Use useConfirm or an inline message.",
}));
export default [
  ...next,
  ...ts,
  {
    files: ["src/{engine,contracts}/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            "**/server/**",
            "**/app/**",
            "react",
            "next/*",
            "node:*",
            "**/plans/**",
          ],
        },
      ],
    },
  },
  {
    // Shared UI rules. DESIGN.md explains the replacements.
    files: ["src/app/**/*.tsx"],
    rules: {
      "no-restricted-globals": ["error", ...popups],
      "no-restricted-properties": [
        "error",
        ...popups.flatMap(({ name, message }) =>
          ["window", "globalThis"].map((object) => ({
            object,
            property: name,
            message,
          })),
        ),
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXOpeningElement[name.name=/^[a-z]/][name.name!='input'] > JSXAttribute[name.name='title']",
          message: "Use IconButton, which provides the shared tooltip.",
        },
        {
          selector:
            ":matches(MemberExpression[property.name=/^toLocale(Date|Time)String$/], MemberExpression[object.callee.name='Date'][property.name='toLocaleString'], MemberExpression[object.name='Intl'][property.name='DateTimeFormat'])",
          message: "Use Timestamp for dates.",
        },
      ],
    },
  },
  {
    files: ["src/app/timestamp.tsx"],
    rules: { "no-restricted-syntax": "off" },
  },
];
