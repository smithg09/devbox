import { receive } from "@/utils/handoff";
import { Pane, Split, Workspace, textFacts } from "@/components/Pane";
import { CopyButton } from "@/components/CopyButton";
import { Group, NativeSelect, Select, Switch, TextInput } from "@mantine/core";
import { InputData, jsonInputForTargetLanguage, quicktype } from "quicktype-core";
import { useCallback, useEffect, useState } from "react";

import { MonacoEditor } from "@/components/Monaco/Editor";
import { DEFAULT_INPUT, DEFAULT_LANG, DEFAULT_NAME, LANGUAGE_PRESET } from "./constant";
import { LANGUAGE_OPTION_DEFS, initialLanguageOptionValues } from "./languageOptions";

export default function Quicktype() {
  const [output, setOutput] = useState("");
  const [input, setInput] = useState<string>(() => receive("/quicktype") ?? DEFAULT_INPUT);
  const [language, setLanguage] = useState<string | undefined>(DEFAULT_LANG);
  const [typeName, setTypeName] = useState(DEFAULT_NAME);
  const [langOptions, setLangOptions] = useState<Record<string, string>>(
    initialLanguageOptionValues[language || ""] || {}
  );

  // Reset language option values when language changes
  useEffect(() => {
    if (!language) return;
    setLangOptions(prev => ({ ...initialLanguageOptionValues[language], ...prev }));
  }, [language]);

  const generateQuickType = useCallback(
    async (e: string) => {
      try {
        const jsonInput = jsonInputForTargetLanguage(language || ("rust" as any));
        await jsonInput.addSource({
          name: typeName,
          samples: [e],
        });
        const inputData = new InputData();
        inputData.addInput(jsonInput);
        const o = await quicktype({
          inputData,
          lang: (language as any) || (DEFAULT_LANG as any),
          rendererOptions: langOptions,
        });
        setOutput(o.lines.join("\n"));
      } catch (err: any) {
        setOutput("// invalid input json");
      }
    },
    [language, typeName, langOptions]
  );

  useEffect(() => {
    const t = setTimeout(() => generateQuickType(input), 400);
    return () => clearTimeout(t);
  }, [input, language, typeName, generateQuickType]);

  return (
    <Workspace>
      <Group gap="xs" dir="row" justify="space-between" align="flex-end">
        <Group align="flex-start">
          <TextInput
            size="xs"
            label="Name"
            placeholder="Type name"
            value={typeName}
            onChange={e => setTypeName(e.currentTarget.value)}
          />
          <NativeSelect
            size="xs"
            label="Language"
            value={language}
            onChange={e => setLanguage(e.currentTarget.value)}
            data={LANGUAGE_PRESET.map(l => ({
              value: l.language,
              label: l.label,
            }))}
          />
        </Group>

        {/* Language specific options */}
        {language && LANGUAGE_OPTION_DEFS[language] && (
          <Group gap={12} wrap="nowrap" align="flex-end" justify="flex-start" flex={1}>
            {LANGUAGE_OPTION_DEFS[language].map(opt => {
              const value = langOptions[opt.key];
              const setValue = (v: string | boolean) =>
                setLangOptions(lo => ({ ...lo, [opt.key]: String(v) }));
              if (opt.type === "boolean") {
                return (
                  <Switch
                    mb={8}
                    key={opt.key}
                    size="xs"
                    label={opt.label}
                    checked={value === "true"}
                    onChange={e => setValue(e.currentTarget.checked)}
                  />
                );
              }
              if (opt.type === "text") {
                return (
                  <TextInput
                    key={opt.key}
                    size="xs"
                    label={opt.label}
                    value={value || opt.default || ""}
                    onChange={e => setValue(e.currentTarget.value)}
                  />
                );
              }
              if (opt.type === "select") {
                return (
                  <Select
                    key={opt.key}
                    size="xs"
                    label={opt.label}
                    value={value || opt.default || undefined}
                    onChange={v => v && setValue(v)}
                    data={(opt.options || []).map(o => ({ value: o.value, label: o.label }))}
                  />
                );
              }
              return null;
            })}
          </Group>
        )}
      </Group>
      <Split columns="minmax(0, 2fr) minmax(0, 3fr)">
        <Pane label="JSON" footer={textFacts(input)}>
          <MonacoEditor value={input} language="json" setValue={e => setInput(e || "")} />
        </Pane>
        <Pane
          label="Types"
          footer={textFacts(output)}
          action={<CopyButton fullWidth={false} value={output} label="Copy types" />}
        >
          <MonacoEditor
            value={output}
            language={LANGUAGE_PRESET.find(l => l.language === language)?.sourceLang || "text"}
            extraOptions={{ readOnly: true }}
          />
        </Pane>
      </Split>
    </Workspace>
  );
}
