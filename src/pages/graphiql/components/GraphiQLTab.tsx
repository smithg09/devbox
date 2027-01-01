import { Status } from "@/components/Pane";
import { useMonaco } from "@graphiql/react";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker.js?worker";
import JsonWorker from "monaco-editor/esm/vs/language/json/json.worker.js?worker";
import GraphQLWorker from "../graphql.worker?worker";
import { GraphiQL } from "graphiql";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { DEVBOX_THEME, defineDevboxTheme } from "../../../components/Monaco/utils";
import { GraphQLTab } from "../types/graphql";
import { buildHeadersObject } from "../utils/fetcher";

import "graphiql/style.css";

interface GraphiQLTabProps {
  tab: GraphQLTab;
  onUpdate: (updates: Partial<GraphQLTab>) => void;
}

const THEME = { dark: DEVBOX_THEME, light: DEVBOX_THEME };

/** Gives GraphiQL's own copy of Monaco the app's colours and font. */
function EditorLook() {
  const monaco = useMonaco(state => state.monaco);
  useEffect(() => {
    if (!monaco) return;
    defineDevboxTheme(monaco as any);
    monaco.editor.setTheme(DEVBOX_THEME);
    const dress = (editor: { updateOptions: (options: object) => void }) =>
      editor.updateOptions({
        fontFamily: '"JetBrains Mono Variable", monospace',
        fontSize: 13,
        lineHeight: 20,
      });
    monaco.editor.getEditors().forEach(dress);
    const watch = monaco.editor.onDidCreateEditor(dress as any);
    return () => watch.dispose();
  }, [monaco]);
  return null;
}

export const GraphiQLTab: React.FC<GraphiQLTabProps> = ({ tab, onUpdate }) => {
  const startTimeRef = useRef<number>(0);

  // GraphiQL runs its own copy of Monaco, which needs to be told where its workers are. The other
  // editors load theirs another way, so this is taken back when the page closes.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const scope = globalThis as any;
    const before = scope.MonacoEnvironment;
    scope.MonacoEnvironment = {
      getWorker: (_: string, label: string) =>
        label === "json"
          ? new JsonWorker()
          : label === "graphql"
            ? new GraphQLWorker()
            : new EditorWorker(),
    };
    setReady(true);
    return () => {
      scope.MonacoEnvironment = before;
    };
  }, []);

  const fetcher = useMemo(() => {
    if (!tab.endpoint) return null;

    const headersObj = buildHeadersObject(tab.headers);

    // Create a custom fetcher function that handles metrics
    return async (graphQLParams: any, opts: any) => {
      startTimeRef.current = performance.now();
      const { headers = {} } = opts;

      try {
        const response = await fetch(tab.endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...headersObj,
            ...headers,
          },
          body: JSON.stringify(graphQLParams),
          mode: "cors",
          credentials: "omit",
        });

        const duration = performance.now() - startTimeRef.current;

        // Clone response to read it first
        const clonedResponse = response.clone();
        const responseText = await clonedResponse.text();
        const responseSize = new Blob([responseText]).size;

        // Parse response
        let jsonResponse;
        try {
          jsonResponse = JSON.parse(responseText);
        } catch (e) {
          throw new Error(`Invalid JSON response: ${responseText}`);
        }

        // Update metrics and response
        onUpdate({
          response: {
            data: jsonResponse.data,
            errors: jsonResponse.errors,
            extensions: jsonResponse.extensions,
            duration: Math.round(duration),
            size: responseSize,
          },
          lastError: undefined,
        });

        // Check for HTTP errors after updating metrics
        if (!response.ok) {
          throw new Error(
            `HTTP ${response.status}: ${response.statusText}${responseText ? ` - ${responseText}` : ""}`
          );
        }

        return jsonResponse;
      } catch (error) {
        const duration = performance.now() - startTimeRef.current;
        let errorMessage = "Request failed";

        if (error instanceof Error) {
          if (error.name === "NotAllowedError" || error.message.includes("CORS")) {
            errorMessage =
              "This endpoint doesn't allow requests from here. Its server has to allow other origins (CORS).";
          } else if (error.name === "TypeError" && error.message.includes("Failed to fetch")) {
            errorMessage =
              "Couldn't reach the endpoint. Check the address and your connection. The server may also block requests from other origins (CORS).";
          } else {
            errorMessage = error.message;
          }
        }

        onUpdate({
          lastError: errorMessage,
          response: {
            data: undefined,
            errors: [{ message: errorMessage }],
            extensions: undefined,
            duration: Math.round(duration),
            size: 0,
          },
        });

        throw error;
      }
    };
  }, [tab.endpoint, tab.headers, onUpdate]);

  if (!fetcher || !ready) {
    return null;
  }

  return (
    <>
      <EditorLook />
      <GraphiQL
        forcedTheme="dark"
        editorTheme={THEME}
        shouldPersistHeaders={false}
        defaultEditorToolsVisibility="variables"
        initialQuery={tab.query}
        fetcher={fetcher}
        onEditQuery={(query: string) => onUpdate({ query })}
        onEditVariables={(variables: string) => onUpdate({ variables })}
        onEditOperationName={(operationName: string) => onUpdate({ operationName })}
      >
        <GraphiQL.Logo>
          {tab.response && (
            <Status tone={tab.response.errors ? "error" : "on"}>
              {tab.response.errors ? "Returned errors" : "Done"} in {tab.response.duration} ms,{" "}
              {(tab.response.size / 1024).toFixed(1)} KB
            </Status>
          )}
        </GraphiQL.Logo>
      </GraphiQL>
    </>
  );
};
