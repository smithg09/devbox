import Editor, { DiffEditor, DiffOnMount, EditorProps, OnMount } from "@monaco-editor/react";
import { editor } from "monaco-editor";
import { defineDevboxTheme, DEVBOX_THEME, monacoOnMountHandler } from "./utils";

type MonacoEditorProps = {
  value?: string;
  setValue?: (e?: string) => void;
  extraOptions?: editor.IStandaloneDiffEditorConstructionOptions;
  height?: string;
  width?: string;
  onEditorMounted?: OnMount;
  onDiffEditorMounted?: DiffOnMount;
  language: string;
  mode?: "diff" | "regular";
  diffProps?: {
    original: string;
    modified: string;
    modifiedLanguage: string;
    originalLanguage: string;
  };
} & EditorProps;

/** Shared by every editor in the app, so they all read the same. */
export const EDITOR_OPTIONS: editor.IEditorOptions & editor.IGlobalEditorOptions = {
  fontFamily: '"JetBrains Mono Variable", Menlo, monospace',
  fontSize: 13,
  lineHeight: 21,
  padding: { top: 12, bottom: 12 },
  scrollBeyondLastLine: false,
  automaticLayout: true,
  smoothScrolling: true,
  minimap: { enabled: false },
  lineNumbersMinChars: 3,
  renderLineHighlight: "line",
  overviewRulerLanes: 0,
  scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
};

export const MonacoEditor = ({
  value,
  setValue,
  extraOptions,
  height = "100%",
  width = "100%",
  onEditorMounted,
  language,
  mode,
  onDiffEditorMounted,
  diffProps,
  ...rest
}: MonacoEditorProps) => {
  const diffOnMount: DiffOnMount = (editor, monaco) => {
    monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
      noSemanticValidation: true,
      noSyntaxValidation: true,
    });

    if (onDiffEditorMounted) {
      onDiffEditorMounted(editor, monaco);
    }
  };

  const onMount: OnMount = (editor, monaco) => {
    monacoOnMountHandler(editor, monaco);

    if (onEditorMounted) {
      onEditorMounted(editor, monaco);
    }
  };

  if (mode === "diff") {
    return (
      <DiffEditor
        {...diffProps}
        theme={DEVBOX_THEME}
        beforeMount={defineDevboxTheme}
        onMount={diffOnMount}
        loading={null}
        options={{ ...EDITOR_OPTIONS, ...extraOptions }}
      />
    );
  }

  return (
    <Editor
      value={value}
      language={language}
      height={height}
      width={width}
      onChange={setValue}
      theme={DEVBOX_THEME}
      beforeMount={defineDevboxTheme}
      onMount={onMount}
      loading={null}
      options={{ ...EDITOR_OPTIONS, wordWrap: "on", ...extraOptions }}
      {...rest}
    />
  );
};
