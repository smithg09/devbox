import { LIST_COLUMNS, Pane, PickList, PickRow, Split, Status, Workspace } from "@/components/Pane";
import { ResultRow } from "@/components/ResultRow";
import { Start, StartBar, StartBox, StartText } from "@/components/Start";
import { openFileAndGetData, saveBinaryToFile, saveDataToFile } from "@/utils/functions";
import { receive } from "@/utils/handoff";
import { Button, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import { SAMPLE_CERTIFICATES } from "./sample";
import type { ParsedCertificate } from "./utils";
import { parseDer, parsePem } from "./utils";
import classes from "./x509.module.css";

const DAY = 86_400_000;
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" });
const titleOf = (c: ParsedCertificate) =>
  c.subject.commonName ?? c.names[0] ?? c.subject.organizationName ?? "Unnamed certificate";
const nameText = (name: Record<string, string>) =>
  [name.commonName, name.organizationName, name.countryName].filter(Boolean).join(", ") ||
  Object.values(name).join(", ");

export default function X509() {
  const [input, setInput] = useState(() => receive("/x509") ?? "");
  const [items, setItems] = useState<ParsedCertificate[]>([]);
  const [chosen, setChosen] = useState(0);
  const [error, setError] = useState("");

  const show = (found: ParsedCertificate[]) => {
    setItems(found);
    setChosen(0);
    setError("");
  };

  const decode = async (text: string) => {
    try {
      const found = await parsePem(text);
      if (found.length) show(found);
      else {
        setError(
          /PRIVATE KEY/.test(text)
            ? "This is a private key. Paste the certificate that belongs to it instead."
            : "There is no certificate here. Include the BEGIN CERTIFICATE and END CERTIFICATE lines."
        );
      }
    } catch {
      setError("This certificate is damaged or cut short. Copy it again from the first line.");
    }
  };

  useEffect(() => {
    if (input) decode(input);
  }, []);

  const openFile = async () => {
    let bytes: Uint8Array;
    try {
      bytes = await openFileAndGetData(
        "Open a certificate",
        [{ name: "Certificate", extensions: ["pem", "crt", "cer", "der", "csr"] }],
        "binary"
      );
    } catch {
      return; // Nothing was chosen.
    }
    const text = new TextDecoder().decode(bytes);
    if (text.includes("-----BEGIN ")) return decode(text);
    try {
      show([await parseDer(bytes)]);
    } catch {
      setError("This file isn't a certificate DevBox can read.");
    }
  };

  const item = items[chosen];
  if (!item) {
    return (
      <Workspace>
        <Split columns="minmax(0, 1fr)">
          <Start text="See who it is for, who signed it and when it expires. Nothing leaves this device.">
            <StartBox>
              <StartText
                aria-label="Certificate"
                placeholder={"-----BEGIN CERTIFICATE-----"}
                value={input}
                onChange={e => {
                  const text = e.currentTarget.value;
                  setInput(text);
                  setError("");
                  if (/-----END [A-Z ]*CERTIFICATE( REQUEST)?-----\s*$/.test(text)) decode(text);
                }}
              />
              <StartBar>
                {error && (
                  <Text size="sm" c="red.3" role="alert" mr="auto" maw={380}>
                    {error}
                  </Text>
                )}
                <Button variant="subtle" onClick={() => decode(SAMPLE_CERTIFICATES)}>
                  Use a sample
                </Button>
                <Button variant="light" onClick={openFile}>
                  Open file
                </Button>
                <Button disabled={!input.trim()} onClick={() => decode(input)}>
                  Read certificate
                </Button>
              </StartBar>
            </StartBox>
          </Start>
        </Split>
      </Workspace>
    );
  }

  const fileName = titleOf(item)
    .replace(/[^\w.-]+/g, "_")
    .replace(/^[._]+/, "");
  const detail = (
    <Pane
      label={item.type === "csr" ? "Certificate request" : "Certificate"}
      action={
        <>
          <Button
            size="xs"
            variant="light"
            onClick={() =>
              saveDataToFile(
                item.pem,
                "Save as PEM",
                [{ name: "PEM", extensions: ["pem", "crt"] }],
                { title: "Saved", message: "The certificate is saved as PEM." },
                `${fileName}.pem`
              )
            }
          >
            Save PEM
          </Button>
          <Button
            size="xs"
            variant="light"
            onClick={() =>
              saveBinaryToFile(
                item.der,
                "Save as DER",
                [{ name: "DER", extensions: ["der"] }],
                { title: "Saved", message: "The certificate is saved as DER." },
                `${fileName}.der`
              )
            }
          >
            Save DER
          </Button>
          <Button
            size="xs"
            onClick={() => {
              setItems([]);
              setInput("");
            }}
          >
            Read another
          </Button>
        </>
      }
    >
      <Details key={item.fingerprints.sha256} item={item} />
    </Pane>
  );

  return (
    <Workspace>
      {items.length > 1 ? (
        <Split columns={LIST_COLUMNS}>
          <Pane label="In this file" footer={`${items.length} certificates`}>
            <PickList>
              {items.map((c, i) => (
                <PickRow key={i} selected={i === chosen} onClick={() => setChosen(i)}>
                  <Text size="sm" fw={560}>
                    {titleOf(c)}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {c.issuer ? `Signed by ${nameText(c.issuer)}` : "Certificate request"}
                  </Text>
                </PickRow>
              ))}
            </PickList>
          </Pane>
          {detail}
        </Split>
      ) : (
        <Split columns="minmax(0, 1fr)">{detail}</Split>
      )}
    </Workspace>
  );
}

/** Where today falls between the two dates. */
function Validity({ from, to }: { from: string; to: string }) {
  const start = Date.parse(from);
  const end = Date.parse(to);
  const now = Date.now();
  const days = Math.ceil(Math.abs(end - now) / DAY);
  const inDays = `${days.toLocaleString()} ${days === 1 ? "day" : "days"}`;
  const state =
    end < now
      ? { tone: "error" as const, text: `Expired ${inDays} ago` }
      : start > now
        ? { tone: "busy" as const, text: "Not valid yet" }
        : { tone: days <= 30 ? ("busy" as const) : ("on" as const), text: `Valid for ${inDays}` };
  const share = Math.min(1, Math.max(0, (now - start) / (end - start)));
  return (
    <div className={classes.validity} data-tone={state.tone}>
      <Status tone={state.tone}>{state.text}</Status>
      <div className={classes.track}>
        <i style={{ width: `${share * 100}%` }} />
      </div>
      <div className={classes.dates}>
        <time dateTime={from}>{date(from)}</time>
        <time dateTime={to}>{date(to)}</time>
      </div>
    </div>
  );
}

function Details({ item: c }: { item: ParsedCertificate }) {
  const selfSigned = c.issuer && nameText(c.issuer) === nameText(c.subject);
  return (
    <div className={classes.details}>
      <header>
        <h1>{titleOf(c)}</h1>
        <p>
          {c.issuer
            ? selfSigned
              ? "Signed by itself"
              : `Signed by ${nameText(c.issuer)}`
            : "Not signed by an authority yet"}
        </p>
      </header>
      {c.validFrom && c.validTo && <Validity from={c.validFrom} to={c.validTo} />}
      {c.names.length > 0 && (
        <section>
          <h2>Covers</h2>
          <ul className={classes.names}>
            {c.names.map(n => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>Details</h2>
        <ResultRow label="Subject" value={Object.values(c.subject).join(", ")} />
        {c.issuer && <ResultRow label="Issuer" value={Object.values(c.issuer).join(", ")} />}
        <ResultRow label="Public key" value={c.publicKey} copy={false} />
        <ResultRow label="Signature" value={c.signatureAlgorithm} copy={false} />
        {c.serialHex && <ResultRow label="Serial" value={c.serialHex} />}
        <ResultRow label="SHA-256" value={c.fingerprints.sha256} />
        <ResultRow label="SHA-1" value={c.fingerprints.sha1} />
      </section>
      {c.extensions.length > 0 && (
        <section>
          <h2>Extensions</h2>
          <dl className={classes.extensions}>
            {c.extensions.map(ext => (
              <div key={ext.oid}>
                <dt>
                  {ext.name}
                  <small>{ext.critical ? `${ext.oid}, critical` : ext.oid}</small>
                </dt>
                <dd>{ext.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
