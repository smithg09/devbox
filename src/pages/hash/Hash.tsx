import { Digest, Digests } from "@/components/Digests";
import { Workspace } from "@/components/Pane";
import { fromBase64 } from "@/utils/http";
import { receive } from "@/utils/handoff";
import { algo, enc, lib } from "crypto-js";
import { useState } from "react";

const browser =
  (name: string): Digest =>
  async data =>
    new Uint8Array(await crypto.subtle.digest(name, data));

/** For the two the browser doesn't have. Works in pieces, so a big file doesn't freeze the app. */
const own =
  (kind: typeof algo.MD5): Digest =>
  async data => {
    const hasher = (kind as any).create();
    const PIECE = 2 * 1024 * 1024;
    for (let i = 0; i < data.length; i += PIECE) {
      hasher.update(lib.WordArray.create(data.slice(i, i + PIECE) as any));
      if (i + PIECE < data.length) await new Promise(resolve => setTimeout(resolve));
    }
    return fromBase64(hasher.finalize().toString(enc.Base64));
  };

const DIGESTS = [
  { name: "SHA-256", run: browser("SHA-256") },
  { name: "SHA-512", run: browser("SHA-512") },
  { name: "SHA-384", run: browser("SHA-384") },
  { name: "SHA-224", run: own(algo.SHA224) },
  { name: "SHA-1", note: "Not safe for signatures", run: browser("SHA-1") },
  { name: "MD5", note: "Not safe for signatures", run: own(algo.MD5) },
];

export default function Hash() {
  const [start] = useState(() => receive("/hash"));
  return (
    <Workspace>
      <Digests
        noun="Hash"
        plural="Hashes"
        digests={DIGESTS}
        start={start}
        compareLabel="Expected hash"
      />
    </Workspace>
  );
}
