import { saveDataToFile } from "@/utils/functions";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { CopyButton } from "@/components/CopyButton";
import { Empty, Pane, PaneText, Split, Workspace } from "@/components/Pane";
import { Button, Group, NativeSelect, SegmentedControl, Switch } from "@mantine/core";
import type { DiffOnMount } from "@monaco-editor/react";
import { useEffect, useMemo, useRef, useState } from "react";
import classes from "./diff.module.css";
import { createTwoFilesPatch } from "diff";
import { XMLParser } from "fast-xml-parser";

const LANGUAGE_OPTIONS = [
  { value: "plaintext", label: "Text" },
  { value: "json", label: "JSON" },
  { value: "xml", label: "XML" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "rust", label: "Rust" },
  { value: "go", label: "Go" },
  { value: "java", label: "Java" },
  { value: "csharp", label: "C#" },
  { value: "php", label: "PHP" },
  { value: "markdown", label: "Markdown" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
];

function tryFormatJson(input: string): string {
  try {
    const parsed = JSON.parse(input);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return input;
  }
}

export default function Diff() {
  const [original, setOriginal] = useState<string>(
    `{\n  \"name\": \"DevBox\",\n  \"features\": [\n    {\n      \"id\": 1,\n      \"name\": \"JSON Formatter\",\n      \"enabled\": true\n    }\n  ]\n}`
  );
  const [modified, setModified] = useState<string>(
    `{\n  \"name\": \"DevBox\",\n  \"features\": [\n    {\n      \"id\": 2,\n      \"name\": \"Diff\",\n      \"enabled\": true\n    }\n  ]\n}`
  );

  const [language, setLanguage] = useState<string>("json");
  const [layout, setLayout] = useState<"side" | "inline">("side");
  const [viewMode, setViewMode] = useState<"editor" | "changes" | "patch">("editor");
  const [ignoreTrimWhitespace, setIgnoreTrimWhitespace] = useState<boolean>(true);
  const [wordWrap, setWordWrap] = useState<boolean>(true);

  const originalRef = useRef<string>(original);
  const modifiedRef = useRef<string>(modified);
  const originalTimerRef = useRef<number | null>(null);
  const modifiedTimerRef = useRef<number | null>(null);
  const debounceMs = 250;

  // keep refs in sync
  if (originalRef.current !== original) originalRef.current = original;
  if (modifiedRef.current !== modified) modifiedRef.current = modified;

  // Infer language from the left/original input and update selection
  useEffect(() => {
    const detectLanguageFromContent = (text: string): string => {
      const src = text.trim();
      if (!src) return "plaintext";

      // PHP
      if (/^<\?php/.test(src)) return "php";

      // TypeScript (avoid generic :type annotations to prevent CSS/Markdown collisions)
      if (/\binterface\b|\btype\s+\w+\s*=|\benum\b/.test(src)) {
        return "typescript";
      }

      // JavaScript (anchor to start of line; avoid CSS var() and CSS @import)
      if (/^\s*(function\b|const\s|let\s|var\s|import\s|export\s)/m.test(src) || /=>/.test(src)) {
        return "javascript";
      }

      // HTML (check before XML)
      if (/(<!DOCTYPE\s+html>|<html\b)/i.test(src)) return "html";
      if (/<(div|span|article|header|footer|main|nav|script|style)\b[\s\S]*?>/i.test(src)) {
        return "html";
      }

      // CSS (place before JS to avoid picking up var(...) or @import)
      if (
        /^[^{]+\{[\s\S]*?:[\s\S]*?;[\s\S]*?\}/m.test(src) ||
        /@media\b|@keyframes\b/.test(src) ||
        /^\s*@import\b/m.test(src)
      ) {
        return "css";
      }

      // JSON
      if (src.startsWith("{") || src.startsWith("[")) {
        try {
          JSON.parse(src);
          return "json";
        } catch (e) {
          /* ignore */
        }
      }

      // XML (avoid mis-detecting HTML which we checked above)
      if (src.startsWith("<") && /<\/?[a-zA-Z_][\w\-:.]*[\s\S]*?>/.test(src)) {
        try {
          const parser = new XMLParser({ ignoreAttributes: false });
          // If parsing succeeds and contains an object, treat as XML
          const parsed = parser.parse(src);
          if (parsed && typeof parsed === "object") return "xml";
        } catch (e) {
          /* ignore */
        }
      }

      // Python
      if (/^\s*def\s+\w+\(.*\)\s*:\s*$/m.test(src) || /\bimport\s+\w+\b/.test(src)) {
        return "python";
      }

      // Go
      if (/^\s*package\s+\w+/m.test(src) || /\bfunc\s+\w+\(.*\)\s*\{/m.test(src)) {
        return "go";
      }

      // Rust
      if (/\bfn\s+\w+\s*\(|\blet\s+mut\b|\bimpl\b|\bmatch\b/.test(src)) {
        return "rust";
      }

      // Markdown (after HTML to avoid collisions)
      if (
        /^\s{0,3}#{1,6}\s+.+/m.test(src) ||
        /```[a-zA-Z0-9_-]*/.test(src) ||
        /^\s*[-*+]\s+\S+/m.test(src)
      ) {
        return "markdown";
      }

      return "plaintext";
    };

    const detected = detectLanguageFromContent(original);
    if (detected && detected !== language) {
      setLanguage(detected);
    }
  }, [original]);

  const onDiffMount: DiffOnMount = diffEditor => {
    // Keep editors editable on both sides
    const orig = diffEditor.getOriginalEditor();
    const mod = diffEditor.getModifiedEditor();
    orig.onDidChangeModelContent(() => {
      const value = orig.getValue();
      if (value === originalRef.current) return;
      if (originalTimerRef.current) window.clearTimeout(originalTimerRef.current);
      originalTimerRef.current = window.setTimeout(() => {
        originalRef.current = value;
        setOriginal(value);
      }, debounceMs) as unknown as number;
    });
    mod.onDidChangeModelContent(() => {
      const value = mod.getValue();
      if (value === modifiedRef.current) return;
      if (modifiedTimerRef.current) window.clearTimeout(modifiedTimerRef.current);
      modifiedTimerRef.current = window.setTimeout(() => {
        modifiedRef.current = value;
        setModified(value);
      }, debounceMs) as unknown as number;
    });
  };

  const diffOptions = useMemo(
    () => ({
      originalEditable: true,
      readOnly: false,
      renderSideBySide: layout === "side",
      // Monaco falls back to inline in narrow windows. The choice belongs to the switch above.
      useInlineViewWhenSpaceIsLimited: false,
      ignoreTrimWhitespace,
      renderIndicators: true,
      renderOverviewRuler: true,
      wordWrap: wordWrap ? "on" : "off",
    }),
    [layout, ignoreTrimWhitespace, wordWrap]
  );

  const prettyPrintIfJson = () => {
    if (language !== "json") return;
    setOriginal(prev => tryFormatJson(prev));
    setModified(prev => tryFormatJson(prev));
  };

  type Change = { path: string; type: "added" | "removed" | "modified"; before?: any; after?: any };

  const computeJsonChanges = (a: string, b: string): Change[] => {
    try {
      const objA = JSON.parse(a);
      const objB = JSON.parse(b);

      const changes: Change[] = [];
      const MAX_CHANGES = 5000;
      let exceeded = false;

      const walk = (left: any, right: any, path: string[]) => {
        if (exceeded) return;
        if (
          typeof left !== "object" ||
          left === null ||
          typeof right !== "object" ||
          right === null
        ) {
          if (JSON.stringify(left) !== JSON.stringify(right)) {
            changes.push({ path: path.join("."), type: "modified", before: left, after: right });
            if (changes.length >= MAX_CHANGES) {
              exceeded = true;
            }
          }
          return;
        }

        const leftKeys = new Set(Object.keys(left));
        const rightKeys = new Set(Object.keys(right));

        for (const key of leftKeys) {
          if (!rightKeys.has(key)) {
            changes.push({ path: [...path, key].join("."), type: "removed", before: left[key] });
            if (changes.length >= MAX_CHANGES) {
              exceeded = true;
              return;
            }
          }
        }
        for (const key of rightKeys) {
          if (!leftKeys.has(key)) {
            changes.push({ path: [...path, key].join("."), type: "added", after: right[key] });
            if (changes.length >= MAX_CHANGES) {
              exceeded = true;
              return;
            }
          } else {
            walk(left[key], right[key], [...path, key]);
          }
          if (exceeded) return;
        }
      };

      walk(objA, objB, []);
      return exceeded
        ? [
            ...changes,
            { path: "(truncated)", type: "modified", before: "…", after: "Too many changes" },
          ]
        : changes;
    } catch {
      // ignore parse errors
    }
    return [];
  };

  const computeXmlChanges = (a: string, b: string): Change[] => {
    try {
      const parser = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: "@",
        trimValues: true,
      });
      const objA = parser.parse(a);
      const objB = parser.parse(b);
      return computeJsonChanges(JSON.stringify(objA), JSON.stringify(objB));
    } catch {
      // ignore parse errors
    }
    return [];
  };

  const changes = useMemo<Change[]>(() => {
    if (viewMode !== "changes") return [];
    if (language === "json") return computeJsonChanges(original, modified);
    if (language === "xml") return computeXmlChanges(original, modified);
    return [];
  }, [viewMode, language, original, modified]);

  const patchText = useMemo(() => {
    if (viewMode !== "patch") return "";
    try {
      return createTwoFilesPatch("original", "changed", original, modified, "", "", { context: 3 });
    } catch {
      return "";
    }
  }, [viewMode, original, modified]);

  const downloadPatch = async () => {
    await saveDataToFile(patchText, "Save Patch", [{ name: "Patch File", extensions: ["patch"] }]);
  };

  const swap = () => {
    setOriginal(modified);
    setModified(original);
  };

  return (
    <Workspace>
      <Group gap={12} justify="space-between">
        <SegmentedControl
          size="xs"
          value={viewMode}
          onChange={v => setViewMode(v as "editor" | "changes" | "patch")}
          data={[
            { label: "Compare", value: "editor" },
            { label: "List of changes", value: "changes" },
            { label: "Patch", value: "patch" },
          ]}
        />
        {viewMode === "editor" && (
          <Group gap={12}>
            <Switch
              size="xs"
              checked={ignoreTrimWhitespace}
              onChange={e => setIgnoreTrimWhitespace(e.currentTarget.checked)}
              label="Ignore outer spaces"
            />
            <Switch
              size="xs"
              checked={wordWrap}
              onChange={e => setWordWrap(e.currentTarget.checked)}
              label="Wrap lines"
            />
            <SegmentedControl
              size="xs"
              value={layout}
              onChange={v => setLayout(v as "side" | "inline")}
              data={[
                { label: "Side by side", value: "side" },
                { label: "Inline", value: "inline" },
              ]}
            />
          </Group>
        )}
        {viewMode === "patch" && (
          <Group gap={8}>
            <Button size="xs" variant="light" onClick={downloadPatch} disabled={!patchText}>
              Save patch
            </Button>
            <CopyButton value={patchText} fullWidth={false} label="Copy patch" />
          </Group>
        )}
      </Group>
      <Split columns="minmax(0, 1fr)">
        <Pane
          label={
            viewMode === "editor"
              ? layout === "side"
                ? "Original on the left, changed on the right"
                : "Changed text"
              : viewMode === "changes"
                ? `${changes.length} ${changes.length === 1 ? "change" : "changes"}`
                : "Unified patch"
          }
          action={
            <>
              {language === "json" && (
                <Button size="xs" variant="subtle" onClick={prettyPrintIfJson}>
                  Format JSON
                </Button>
              )}
              <Button size="xs" variant="subtle" onClick={swap}>
                Swap sides
              </Button>
              <NativeSelect
                size="xs"
                aria-label="Language"
                w={124}
                data={LANGUAGE_OPTIONS}
                value={language}
                onChange={e => setLanguage(e.currentTarget.value)}
              />
            </>
          }
          footer={
            viewMode === "editor"
              ? layout === "side"
                ? "Paste or type on either side."
                : "To edit the original, switch to side by side."
              : undefined
          }
        >
          {viewMode === "editor" && (
            <div className={classes.editor}>
              <MonacoEditor
                mode="diff"
                language={language}
                onDiffEditorMounted={onDiffMount}
                diffProps={{
                  original,
                  modified,
                  originalLanguage: language,
                  modifiedLanguage: language,
                }}
                extraOptions={diffOptions as any}
              />
            </div>
          )}
          {viewMode === "changes" &&
            (changes.length === 0 ? (
              <Empty>
                {language === "json" || language === "xml"
                  ? "Both sides hold the same data."
                  : "This list works with JSON and XML. Use the patch for other text."}
              </Empty>
            ) : (
              <div className={classes.changes}>
                {changes.map((c, i) => (
                  <div key={`${c.path}-${i}`}>
                    <p>
                      <b>{c.path || "Whole document"}</b> {c.type}
                    </p>
                    {"before" in c && <code data-side="before">{JSON.stringify(c.before)}</code>}
                    {"after" in c && <code data-side="after">{JSON.stringify(c.after)}</code>}
                  </div>
                ))}
              </div>
            ))}
          {viewMode === "patch" && <PaneText aria-label="Patch" readOnly value={patchText} />}
        </Pane>
      </Split>
    </Workspace>
  );
}
