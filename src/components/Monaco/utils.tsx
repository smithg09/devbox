import type { editor } from "monaco-editor";

type Monaco = typeof import("monaco-editor/esm/vs/editor/editor.api");

export const DEVBOX_THEME = "devbox";

/** The app's own editor theme: the field charcoal with the website's syntax colours. */
export const devboxTheme: editor.IStandaloneThemeData = {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "", foreground: "ececec" },
    { token: "comment", foreground: "8a8a8a" },
    { token: "jwt.header", foreground: "9fb0ff" },
    { token: "jwt.payload", foreground: "8fdcb4" },
    { token: "jwt.signature", foreground: "a9a9a9" },
    { token: "jwt.dot", foreground: "ffffff" },
    { token: "keyword", foreground: "f7a3c0" },
    { token: "string", foreground: "8fdcb4" },
    { token: "string.escape", foreground: "8fd0ff" },
    { token: "string.key.json", foreground: "9fb0ff" },
    { token: "string.value.json", foreground: "8fdcb4" },
    { token: "string.sql", foreground: "8fdcb4" },
    { token: "predefined.sql", foreground: "9fb0ff" },
    { token: "operator.sql", foreground: "a9a9a9" },
    { token: "number", foreground: "8fd0ff" },
    { token: "regexp", foreground: "f7a3c0" },
    { token: "constant", foreground: "8fd0ff" },
    { token: "type", foreground: "b5bde7" },
    { token: "tag", foreground: "9fb0ff" },
    { token: "attribute.name", foreground: "b5bde7" },
    { token: "attribute.value", foreground: "8fdcb4" },
    { token: "attribute.value.number", foreground: "8fd0ff" },
    { token: "attribute.value.unit", foreground: "8fd0ff" },
    { token: "predefined", foreground: "9fb0ff" },
    { token: "operator", foreground: "a9a9a9" },
    { token: "delimiter", foreground: "a9a9a9" },
  ],
  colors: {
    "editor.background": "#181818",
    "editor.foreground": "#ececec",
    "editorGutter.background": "#181818",
    "editorLineNumber.foreground": "#6a6a6a",
    "editorLineNumber.activeForeground": "#b5bde7",
    "editor.lineHighlightBackground": "#ffffff08",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#4a5bbf80",
    "editor.inactiveSelectionBackground": "#4a5bbf40",
    "editorCursor.foreground": "#ffffff",
    "editorIndentGuide.background1": "#ffffff12",
    "editorIndentGuide.activeBackground1": "#ffffff2e",
    "editorBracketHighlight.foreground1": "#a9a9a9",
    "editorBracketHighlight.foreground2": "#b5bde7",
    "editorBracketHighlight.foreground3": "#8fd0ff",
    "editorWidget.background": "#2b2b2b",
    "editorWidget.border": "#3a3a3a",
    "scrollbarSlider.background": "#ffffff1f",
    "scrollbarSlider.hoverBackground": "#ffffff33",
    "scrollbar.shadow": "#00000000",
    "editorOverviewRuler.border": "#00000000",
    "diffEditor.insertedTextBackground": "#2f9a7055",
    "diffEditor.removedTextBackground": "#d9533c55",
    "diffEditor.insertedLineBackground": "#2f9a7026",
    "diffEditor.removedLineBackground": "#d9533c26",
  },
};

// GraphiQL brings a second copy of Monaco, so each one is measured once.
const remeasured = new WeakSet<Monaco>();

/** Call from `beforeMount`, so the first paint is already themed. */
export function defineDevboxTheme(monaco: Monaco): void {
  monaco.editor.defineTheme(DEVBOX_THEME, devboxTheme);
  if (!remeasured.has(monaco)) {
    remeasured.add(monaco);
    // Monaco caches character widths. Measure again once the webfont is in, or the cursor drifts.
    document.fonts
      ?.load('12px "JetBrains Mono Variable"')
      .then(() => monaco.editor.remeasureFonts())
      .catch(() => undefined);
  }
}

export function monacoOnMountHandler(_editor: editor.IStandaloneCodeEditor, monaco: Monaco): void {
  monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: true,
  });
}
