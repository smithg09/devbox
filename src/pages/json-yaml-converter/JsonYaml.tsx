import { receive } from "@/utils/handoff";
import { Pane, Split, Workspace, textFacts } from "@/components/Pane";
import { Checkbox, Group, SegmentedControl } from "@mantine/core";
import YAML from "js-yaml";
import { useCallback, useEffect, useState } from "react";

import { CopyButton } from "@/components/CopyButton";
import { MonacoEditor } from "@/components/Monaco/Editor";

const SAMPLE = `{\n  \"name\": \"DevBox\",\n  \"features\": [\n    {\n      \"id\": 1,\n      \"name\": \"JSON Formatter\",\n      \"enabled\": true\n    }\n  ]\n}`;

const isJson = (text: string) => /^\s*[[{]/.test(text);

export default function JsonYaml() {
  const [pasted] = useState(() => receive("/json-yaml"));
  const [execMode, setExecMode] = useState<"json" | "yaml" | string>(
    pasted && !isJson(pasted) ? "yaml" : "json"
  );
  const [input, setInput] = useState(pasted ?? SAMPLE);
  const [output, setOutput] = useState("");
  const [wrap, setWrap] = useState(true);

  const convert = useCallback(
    (value: string) => {
      if (!value) {
        setOutput("");
        return;
      }
      try {
        if (execMode === "json") {
          const parsed = JSON.parse(value);
          const dumped = YAML.dump(parsed, { indent: 2 });
          setOutput(dumped.trim());
        } else {
          const parsed: any = YAML.load(value);
          setOutput(JSON.stringify(parsed, null, 2));
        }
      } catch (e: any) {
        console.error(e);
      }
    },
    [execMode]
  );

  useEffect(() => {
    // Initial conversion on component mount
    convert(input);
  }, []);

  const toggleExecMode = (m: string) => {
    setExecMode(m);
    const tempInput = input;
    setInput(output);
    setOutput(tempInput);
  };

  const [inputName, outputName] = execMode === "json" ? ["JSON", "YAML"] : ["YAML", "JSON"];

  return (
    <Workspace>
      <Group gap="md">
        <SegmentedControl
          size="xs"
          value={execMode}
          onChange={e => toggleExecMode(e)}
          data={[
            { value: "json", label: "JSON to YAML" },
            { value: "yaml", label: "YAML to JSON" },
          ]}
        />
        <Checkbox
          size="xs"
          label="Wrap lines"
          checked={wrap}
          onChange={e => setWrap(e.currentTarget.checked)}
        />
      </Group>
      <Split>
        <Pane
          label={inputName}
          footer={textFacts(input)}
          action={
            <CopyButton
              fullWidth={false}
              variant="light"
              value={input}
              label={`Copy ${inputName}`}
            />
          }
        >
          <MonacoEditor
            value={input}
            language={execMode}
            extraOptions={{ contextmenu: false, wordWrap: wrap ? "on" : "off" }}
            setValue={e => {
              const v = (e as string) || "";
              setInput(v);
              convert(v);
            }}
          />
        </Pane>
        <Pane
          label={outputName}
          footer={textFacts(output)}
          action={<CopyButton fullWidth={false} value={output} label={`Copy ${outputName}`} />}
        >
          <MonacoEditor
            language={execMode === "json" ? "yaml" : "json"}
            value={output}
            extraOptions={{ readOnly: true, contextmenu: false, wordWrap: wrap ? "on" : "off" }}
          />
        </Pane>
      </Split>
    </Workspace>
  );
}
