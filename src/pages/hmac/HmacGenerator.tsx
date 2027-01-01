import { Digests } from "@/components/Digests";
import { Workspace } from "@/components/Pane";
import { fromBase64 } from "@/utils/http";
import { Group, NativeSelect, PasswordInput } from "@mantine/core";
import { useMemo, useState } from "react";

type Kind = "text" | "hex" | "base64";

/** The key's bytes, or null when it isn't valid in the chosen format. */
function keyBytes(key: string, kind: Kind): Uint8Array | null {
  if (kind === "text") return new TextEncoder().encode(key);
  const compact = key.replace(/\s+/g, "");
  if (kind === "hex") {
    if (!/^([0-9a-f]{2})+$/i.test(compact)) return null;
    return Uint8Array.from(compact.match(/../g)!, pair => parseInt(pair, 16));
  }
  try {
    return fromBase64(compact.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
}

export default function HmacGenerator() {
  const [key, setKey] = useState("");
  const [kind, setKind] = useState<Kind>("text");
  const bytes = useMemo(() => keyBytes(key, kind), [key, kind]);
  const invalid = key !== "" && !bytes;

  const digests = useMemo(
    () =>
      ["SHA-256", "SHA-512", "SHA-384", "SHA-1"].map(hash => ({
        name: `HMAC-${hash.replace("-", "")}`,
        run: async (data: Uint8Array) => {
          const algorithm = { name: "HMAC", hash };
          const made = await crypto.subtle.importKey("raw", bytes!, algorithm, false, ["sign"]);
          return new Uint8Array(await crypto.subtle.sign("HMAC", made, data));
        },
      })),
    [bytes]
  );

  return (
    <Workspace>
      <Group align="flex-start" wrap="nowrap" gap={8}>
        <PasswordInput
          flex={1}
          aria-label="Secret key"
          placeholder="Secret key"
          autoComplete="off"
          value={key}
          error={invalid && `This key isn't valid ${kind === "hex" ? "hex" : "Base64"}.`}
          onChange={e => setKey(e.currentTarget.value)}
        />
        <NativeSelect
          aria-label="Key format"
          w={150}
          value={kind}
          onChange={e => setKind(e.currentTarget.value as Kind)}
          data={[
            { value: "text", label: "Key is text" },
            { value: "hex", label: "Key is hex" },
            { value: "base64", label: "Key is Base64" },
          ]}
        />
      </Group>
      <Digests
        noun="Signature"
        plural="Signatures"
        digests={digests}
        blocked={bytes?.length ? undefined : "Enter a secret key first"}
        compareLabel="Expected signature"
      />
    </Workspace>
  );
}
