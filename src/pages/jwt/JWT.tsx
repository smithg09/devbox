import { receive } from "@/utils/handoff";
import { Pane, PaneText, Split, Workspace } from "@/components/Pane";
import { useEffect, useRef, useState } from "react";
import classes from "./JWT.module.css";
import type { BeforeMount, OnMount } from "@monaco-editor/react";
import { editor } from "monaco-editor";
import { Badge, Group, Select } from "@mantine/core";
import { CopyButton } from "@/components/CopyButton";
import { MonacoEditor } from "@/components/Monaco/Editor";
import { defineDevboxTheme } from "@/components/Monaco/utils";
import { decodeJwt, decodeProtectedHeader, jwtVerify, SignJWT } from "jose";

const decodedView = {
  extraOptions: {
    readOnly: true,
    lineNumbers: "off",
    folding: false,
    lineDecorationsWidth: 12,
    lineNumbersMinChars: 0,
    renderLineHighlight: "none",
  },
} as const;

const JWTEditor = () => {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const [algorithm] = useState<string>("HS256");
  const [jwt, setJwt] = useState<string>("");
  const [header, setHeader] = useState<string>("");
  const [payload, setPayload] = useState<string>("");
  const [isVerified, setIsVerified] = useState<boolean>(false);
  const [secretBase64, setSecretBase64] = useState<boolean>(false);

  const [secret, setSecret] = useState<string>("a-string-secret-at-least-256-bits-long");

  const handleEditorDidMount: OnMount = editor => {
    editorRef.current = editor;
  };

  const registerJwtLanguage: BeforeMount = monaco => {
    defineDevboxTheme(monaco);
    // Register custom language
    monaco.languages.register({ id: "jwt" });
    monaco.languages.setMonarchTokensProvider("jwt", {
      tokenizer: {
        root: [
          [/^[^.]+/, "jwt.header"],
          [/\./, "jwt.dot"],
          [/[^.]+(?=\.)/, "jwt.payload"],
          [/[^.]+$/, "jwt.signature"],
        ],
      },
    });
  };

  const verifyJwt = async (secret: string) => {
    try {
      const key = new TextEncoder().encode(secret);
      await jwtVerify(jwt, key, { algorithms: [algorithm] });
      setIsVerified(true);
    } catch (e) {
      setIsVerified(false);
      console.log(e);
    }
  };

  useEffect(() => {
    const pasted = receive("/jwt");
    if (pasted) {
      // Someone else's token: the sample secret means nothing for it.
      setSecret("");
      setJwt(pasted);
      return;
    }
    (async () => {
      const jwt = await new SignJWT({
        name: "John Doe",
      })
        .setProtectedHeader({ alg: algorithm, typ: "JWT" })
        .setIssuedAt()
        .setExpirationTime("2h")
        .setSubject("1234567890")
        .sign(new TextEncoder().encode(secret));

      setJwt(jwt);
      await verifyJwt(secret);
    })();
    // Note: should be returned but throws an error when formatted
    () => {
      editorRef.current?.dispose();
      setJwt("");
    };
  }, [algorithm]);

  useEffect(() => {
    if (jwt) {
      const parts = jwt.split(".");
      if (parts.length === 3) {
        const [headerPart, payloadPart] = parts;

        try {
          const decodedPayload = decodeJwt(`${jwt}`);
          setPayload(JSON.stringify(decodedPayload, null, 2));
        } catch (e) {
          setPayload(payloadPart);
        }

        try {
          const decodedHeader = decodeProtectedHeader(jwt);
          setHeader(JSON.stringify(decodedHeader, null, 2));
        } catch (e) {
          setHeader(headerPart);
        }
      }
      (async () => {
        await verifyJwt(secret);
      })();
    }
  }, [jwt]);

  return (
    <Workspace>
      <Split>
        <Pane
          label="Token"
          action={
            jwt ? (
              <Badge
                size="lg"
                variant="light"
                color={isVerified ? "green" : secret ? "red" : "gray"}
              >
                {isVerified
                  ? "Signature verified"
                  : secret
                    ? "Signature not verified"
                    : "Add the secret to verify"}
              </Badge>
            ) : undefined
          }
        >
          <MonacoEditor
            language="jwt"
            setValue={e => setJwt(e || "")}
            value={jwt}
            beforeMount={registerJwtLanguage}
            onEditorMounted={handleEditorDidMount}
            extraOptions={{
              fontSize: 15,
              lineHeight: 25,
              lineNumbers: "off",
              glyphMargin: false,
              folding: false,
              lineDecorationsWidth: 16,
              lineNumbersMinChars: 0,
              padding: { top: 14 },
              renderLineHighlight: "none",
              wrappingStrategy: "advanced",
              scrollbar: { vertical: "hidden", horizontal: "hidden" },
            }}
          />
        </Pane>
        <Split rows="minmax(0, 1fr) minmax(0, 2fr) 150px">
          <Pane
            className={classes.header}
            label={<span className={classes.headerLabel}>Header</span>}
            action={
              <CopyButton variant="subtle" fullWidth={false} value={header} label="Copy header" />
            }
          >
            <MonacoEditor path="header.json" language="json" value={header} {...decodedView} />
          </Pane>
          <Pane
            className={classes.payload}
            label={<span className={classes.payloadLabel}>Payload</span>}
            action={
              <CopyButton variant="subtle" fullWidth={false} value={payload} label="Copy payload" />
            }
          >
            <MonacoEditor path="payload.json" language="json" value={payload} {...decodedView} />
          </Pane>
          <Pane
            className={classes.secret}
            label="Secret"
            action={
              <Group gap="xs">
                <Select
                  aria-label="Secret encoding"
                  data={["UTF-8", "base64url"]}
                  w={120}
                  size="xs"
                  value={secretBase64 ? "base64url" : "UTF-8"}
                  onChange={e => setSecretBase64(e === "base64url")}
                />
              </Group>
            }
          >
            <PaneText
              aria-label="Secret"
              placeholder="Enter your secret to check the signature"
              value={secret}
              onChange={async e => {
                setSecret(e.currentTarget.value);
                await verifyJwt(e.currentTarget.value);
              }}
            />
          </Pane>
        </Split>
      </Split>
    </Workspace>
  );
};

export default JWTEditor;
