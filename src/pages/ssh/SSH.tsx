import { Split, Workspace } from "@/components/Pane";
import { Start, StartBar, StartBox } from "@/components/Start";
import { Button, NativeSelect, PasswordInput, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { KeyDisplay } from "./components/KeyDisplay";
import { useKeyGeneration } from "./hooks/useKeyGeneration";
import classes from "./ssh.module.css";
import { KeyAlgorithm, KeyFormat, KeySize } from "./types/ssh";

const KINDS: { value: string; name: string; text: string }[] = [
  {
    value: "ed25519",
    name: "Ed25519",
    text: "Short and fast. Works with GitHub and OpenSSH 6.5+.",
  },
  { value: "rsa-4096", name: "RSA 4096", text: "For older servers that don't know Ed25519." },
  { value: "rsa-3072", name: "RSA 3072", text: "What ssh-keygen used by default until 2023." },
  { value: "rsa-2048", name: "RSA 2048", text: "The smallest size still considered safe." },
];

export default function SSH() {
  const [kind, setKind] = useState("ed25519");
  const [format, setFormat] = useState<KeyFormat>("openssh");
  const [comment, setComment] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const { isGenerating, generatedKeys, error, generateKeys, clearKeys } = useKeyGeneration();

  const generate = (e: React.FormEvent) => {
    e.preventDefault();
    const [algorithm, size] = kind.split("-");
    generateKeys({
      algorithm: algorithm as KeyAlgorithm,
      keySize: size ? (Number(size) as KeySize) : undefined,
      format,
      comment: comment.trim() || undefined,
      passphrase: passphrase || undefined,
    });
  };

  return (
    <Workspace>
      {generatedKeys ? (
        <KeyDisplay
          keys={generatedKeys}
          encrypted={Boolean(passphrase)}
          onClear={() => {
            clearKeys();
            setPassphrase("");
          }}
        />
      ) : (
        <Split columns="minmax(0, 1fr)">
          <Start text="You get a public key for the server and a private key to keep. Both are made on this device.">
            <form onSubmit={generate}>
              <StartBox>
                <div className={classes.form}>
                  <fieldset className={classes.kinds} disabled={isGenerating}>
                    <legend>Key type</legend>
                    {KINDS.map(k => (
                      <label key={k.value}>
                        <input
                          type="radio"
                          name="kind"
                          value={k.value}
                          checked={kind === k.value}
                          onChange={() => setKind(k.value)}
                        />
                        <b>{k.name}</b>
                        <span>{k.text}</span>
                      </label>
                    ))}
                  </fieldset>
                  <div className={classes.fields}>
                    <TextInput
                      label="Comment (optional)"
                      placeholder="work laptop"
                      value={comment}
                      onChange={e => setComment(e.currentTarget.value)}
                    />
                    <PasswordInput
                      label="Passphrase (optional)"
                      autoComplete="new-password"
                      value={passphrase}
                      onChange={e => setPassphrase(e.currentTarget.value)}
                    />
                    <NativeSelect
                      label="Private key format"
                      value={format}
                      onChange={e => setFormat(e.currentTarget.value as KeyFormat)}
                      data={[
                        { value: "openssh", label: "OpenSSH" },
                        { value: "pem", label: "PEM" },
                      ]}
                    />
                  </div>
                  {format === "pem" && kind === "ed25519" && (
                    <Text size="sm" c="dimmed">
                      The ssh command can&apos;t read Ed25519 keys in PEM. Use OpenSSH for that.
                    </Text>
                  )}
                </div>
                <StartBar>
                  {error && (
                    <Text size="sm" c="red.3" role="alert" mr="auto">
                      {error}
                    </Text>
                  )}
                  <Button type="submit" loading={isGenerating}>
                    Generate keys
                  </Button>
                </StartBar>
              </StartBox>
            </form>
          </Start>
        </Split>
      )}
    </Workspace>
  );
}
