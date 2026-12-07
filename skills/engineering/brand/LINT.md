# The lint guard

A page that skips the design system does it in a fixed pattern, so a linter catches it and no reviewer has to. The Design system epic adds this **guard** to the project's own linter and runs it in the CI job that already lints.

It fails on, everywhere outside the shared components' folder:

- **a raw element where a shared component exists**: `<button>`, `<input>`, `<select>`, `<textarea>`, `<table>`, `<h1>` to `<h6>`, `<dialog>`,
- **a colour literal**: hex, `rgb()`, `hsl()` or `oklch()` in a page or a feature's styles,
- **an arbitrary value** in a utility class: `text-[13px]`, `bg-[#2238c4]`, `p-[7px]`.

For ESLint (flat config) and JSX, adapt the globs and the list to the components the project has:

```js
{
  files: ["apps/*/src/**/*.{ts,tsx}"],
  ignores: ["**/components/ui/**", "**/*.test.*"],
  rules: {
    "no-restricted-syntax": ["error",
      { selector: "JSXOpeningElement[name.name=/^(button|input|select|textarea|table|dialog|h[1-6])$/]", message: "Use the shared component (see DESIGN.md): a raw element skips the design system." },
      { selector: ":matches(Literal[value=/(#[0-9a-fA-F]{3,8}\\b|\\b(rgb|hsl|oklch)a?\\()/], TemplateElement[value.raw=/(#[0-9a-fA-F]{3,8}\\b|\\b(rgb|hsl|oklch)a?\\()/])", message: "Use a colour token from DESIGN.md." },
      { selector: "JSXAttribute[name.name='className'] :matches(Literal[value=/-\\[[^\\]]+\\]/], TemplateElement[value.raw=/-\\[[^\\]]+\\]/])", message: "Use the spacing, type and colour scale: no arbitrary values." },
    ],
  },
}
```

On another stack, write the same three rules in its linter: for React Native, `no-restricted-imports` on `Text`, `Pressable` and `TextInput` from `react-native` outside the shared components; for CSS, Stylelint's `color-no-hex` and `declaration-property-value-disallowed-list`.

On a codebase that already has screens, the guard is on everywhere from the epic's first ticket, and that ticket puts the linter's file-level disable comment for the guard's rules at the top of every file that fails (`/* eslint-disable no-restricted-syntax -- design guard: pending */`, Biome's `// biome-ignore-all`), with the marker `design guard: pending`. Then one ticket per folder brings its files up to the guard and deletes their comment; the epic is done when `grep -r "design guard: pending"` finds nothing.

Keep the guard's scope out of any list the tickets would each edit. A config entry per folder (an `includes` or `ignores` list that every ticket appends to or trims) makes every pair of tickets conflict on that one file: on one such epic, 14 of 15 merge conflicts were that list.
