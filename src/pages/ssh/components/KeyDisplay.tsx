import { CopyButton } from "@/components/CopyButton";
import { Empty, LIST_COLUMNS, Pane, PaneText, Split } from "@/components/Pane";
import { saveDataToFile } from "@/utils/functions";
import { Button } from "@mantine/core";
import { useState } from "react";
import classes from "../ssh.module.css";
import { GeneratedKeyPair } from "../types/ssh";
import { randomArt } from "../utils/openssh";

type Props = { keys: GeneratedKeyPair; encrypted: boolean; onClear: () => void };

export function KeyDisplay({ keys, encrypted, onClear }: Props) {
  const [revealed, setRevealed] = useState(false);
  const rsa = keys.algorithm === "rsa";
  const file = rsa ? "id_rsa" : "id_ed25519";
  const save = (text: string, name: string) =>
    saveDataToFile(text, "Save key", [], { title: "Saved", message: `${name} is saved.` }, name);

  return (
    <Split columns={LIST_COLUMNS}>
      <Pane
        label="Fingerprint"
        action={
          <Button size="xs" variant="subtle" color="red" onClick={onClear}>
            Clear keys
          </Button>
        }
      >
        <div className={classes.print}>
          <pre aria-hidden="true">
            {randomArt(keys.fingerprint.sha256, rsa ? `RSA ${keys.keySize}` : "ED25519 256")}
          </pre>
          <dl>
            <div>
              <dt>SHA-256</dt>
              <dd>{keys.fingerprint.sha256}</dd>
            </div>
            <div>
              <dt>MD5</dt>
              <dd>{keys.fingerprint.md5}</dd>
            </div>
            {keys.comment && (
              <div>
                <dt>Comment</dt>
                <dd>{keys.comment}</dd>
              </div>
            )}
          </dl>
        </div>
      </Pane>
      <Split rows="minmax(0, 2fr) minmax(0, 3fr) auto">
        <Pane
          label="Public key"
          action={
            <>
              <Button
                size="xs"
                variant="subtle"
                onClick={() => save(`${keys.publicKey.trim()}\n`, `${file}.pub`)}
              >
                Save file
              </Button>
              <CopyButton value={keys.publicKey} fullWidth={false} label="Copy public key" />
            </>
          }
        >
          <PaneText aria-label="Public key" readOnly value={keys.publicKey} />
        </Pane>
        <Pane
          label="Private key"
          action={
            <>
              <Button size="xs" variant="subtle" onClick={() => setRevealed(v => !v)}>
                {revealed ? "Hide key" : "Show key"}
              </Button>
              <Button size="xs" variant="subtle" onClick={() => save(keys.privateKey, file)}>
                Save file
              </Button>
              <CopyButton
                variant="light"
                value={keys.privateKey}
                fullWidth={false}
                label="Copy private key"
              />
            </>
          }
          footer={
            encrypted
              ? "Encrypted with your passphrase"
              : "Not encrypted. Anyone with this file can use it."
          }
        >
          {revealed ? (
            <PaneText aria-label="Private key" readOnly value={keys.privateKey} />
          ) : (
            <Empty>The private key is hidden. Keep it to yourself.</Empty>
          )}
        </Pane>
        <Pane label="Use this key">
          <div className={classes.steps}>
            <p>Save both files in ~/.ssh, then protect the private one and test it:</p>
            <code>chmod 600 ~/.ssh/{file}</code>
            <code>ssh -i ~/.ssh/{file} user@host</code>
          </div>
        </Pane>
      </Split>
    </Split>
  );
}
