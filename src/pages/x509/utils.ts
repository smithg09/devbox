import forge from "node-forge";

export type ParsedExtension = { oid: string; name: string; text: string; critical: boolean };

export type ParsedCertificate = {
  type: "cert" | "csr";
  pem: string;
  der: Uint8Array;
  subject: Record<string, string>;
  issuer?: Record<string, string>;
  serialHex?: string;
  version?: number;
  validFrom?: string;
  validTo?: string;
  signatureAlgorithm: string;
  publicKey: string;
  fingerprints: { sha1: string; sha256: string };
  /** The hosts, addresses and emails it covers. */
  names: string[];
  extensions: ParsedExtension[];
};

type Node = forge.asn1.Asn1;
const { asn1, pki } = forge;

const NAMES: Record<string, string> = {
  "1.2.840.10045.2.1": "EC",
  "1.2.840.10045.3.1.7": "P-256",
  "1.3.132.0.34": "P-384",
  "1.3.132.0.35": "P-521",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
  "1.2.840.10045.4.3.2": "ECDSA with SHA-256",
  "1.2.840.10045.4.3.3": "ECDSA with SHA-384",
  "1.2.840.10045.4.3.4": "ECDSA with SHA-512",
  "1.2.840.113549.1.1.5": "RSA with SHA-1",
  "1.2.840.113549.1.1.10": "RSA-PSS",
  "1.2.840.113549.1.1.11": "RSA with SHA-256",
  "1.2.840.113549.1.1.12": "RSA with SHA-384",
  "1.2.840.113549.1.1.13": "RSA with SHA-512",
  "2.5.29.14": "Subject key ID",
  "2.5.29.15": "Key usage",
  "2.5.29.17": "Alternative names",
  "2.5.29.19": "Basic constraints",
  "2.5.29.31": "Revocation lists",
  "2.5.29.32": "Policies",
  "2.5.29.35": "Authority key ID",
  "2.5.29.37": "Extended key usage",
  "1.3.6.1.5.5.7.1.1": "Authority information",
  "1.3.6.1.4.1.11129.2.4.2": "Transparency timestamps",
};
const nameOf = (oid: string) =>
  NAMES[oid] ?? (pki.oids as Record<string, string>)[oid] ?? "Unknown";

const USES: Record<string, string> = {
  digitalSignature: "Digital signature",
  nonRepudiation: "Non-repudiation",
  keyEncipherment: "Key encipherment",
  dataEncipherment: "Data encipherment",
  keyAgreement: "Key agreement",
  keyCertSign: "Signing certificates",
  cRLSign: "Signing revocation lists",
  serverAuth: "Server sign-in (TLS)",
  clientAuth: "Client sign-in (TLS)",
  codeSigning: "Code signing",
  emailProtection: "Email protection",
  timeStamping: "Time stamping",
};

const children = (node: Node) => node.value as Node[];
const raw = (node: Node) => node.value as string;
const oidOf = (node: Node) => asn1.derToOid(raw(node));
const toBytes = (binary: string) => Uint8Array.from(binary, c => c.charCodeAt(0));
const hex = (binary: string) => forge.util.bytesToHex(binary);
const spaced = (text: string) => text.toUpperCase().match(/../g)?.join(":") ?? "";

async function digest(data: Uint8Array, algorithm: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest(algorithm, data));
  return spaced(Array.from(hash, b => b.toString(16).padStart(2, "0")).join(""));
}

function distinguishedName(node: Node): Record<string, string> {
  const map: Record<string, string> = {};
  for (const set of children(node)) {
    for (const pair of children(set)) {
      const [type, value] = children(pair);
      const oid = oidOf(type);
      const long = (pki.oids as Record<string, string>)[oid] ?? oid;
      let text = raw(value);
      try {
        text = forge.util.decodeUtf8(text);
      } catch {
        // Older names use single-byte text, which is readable as it is.
      }
      map[long] = map[long] ? `${map[long]}, ${text}` : text;
    }
  }
  return map;
}

/** Forge only reads RSA keys here, so the key is read from its description instead. */
function publicKey(node: Node): string {
  const [algorithm, bits] = children(node);
  const [oidNode, params] = children(algorithm);
  const oid = oidOf(oidNode);
  if (oid === pki.oids.rsaEncryption) {
    const [modulus] = children(asn1.fromDer(raw(bits).slice(1)));
    return `RSA, ${raw(modulus).replace(/^\0+/, "").length * 8} bits`;
  }
  const curve = params?.type === asn1.Type.OID ? nameOf(oidOf(params)) : "";
  return [nameOf(oid), curve].filter(Boolean).join(", ");
}

/** Every web address inside an extension, wherever it sits. */
function addresses(node: Node): string[] {
  if (Array.isArray(node.value)) return node.value.flatMap(addresses);
  const isUri = node.tagClass === asn1.Class.CONTEXT_SPECIFIC && Number(node.type) === 6;
  return isUri ? [node.value] : [];
}

function ipText(binary: string): string {
  const bytes = toBytes(binary);
  if (bytes.length === 4) return bytes.join(".");
  const groups = hex(binary).match(/.{4}/g) ?? [];
  return groups
    .map(g => g.replace(/^0{1,3}/, ""))
    .join(":")
    .replace(/(^|:)0(:0)+(:|$)/, "::");
}

function extension(node: Node): { found: ParsedExtension; names: string[] } {
  const parts = children(node);
  const oid = oidOf(parts[0]);
  const critical = parts.length > 2;
  const bytes = raw(parts[parts.length - 1]);
  const names: string[] = [];
  let text = spaced(hex(bytes));
  try {
    const value = asn1.fromDer(bytes, { decodeBitStrings: false } as any);
    const known = (pki as any).certificateExtensionFromAsn1(node) as Record<string, unknown>;
    const uses = Object.keys(known)
      .filter(k => known[k] === true && !["critical", "cA"].includes(k))
      .map(k => USES[k] ?? k);
    switch (oid) {
      case "2.5.29.14":
        text = spaced(hex(raw(value)));
        break;
      case "2.5.29.15":
      case "2.5.29.37":
        text = uses.join(", ");
        break;
      case "2.5.29.17":
        for (const name of children(value)) {
          const kind = Number(name.type);
          if (kind === 7) names.push(ipText(raw(name)));
          else if (typeof name.value === "string") names.push(name.value);
        }
        text = names.join(", ");
        break;
      case "2.5.29.19":
        text = known.cA ? "Can sign other certificates" : "Can't sign other certificates";
        if (known.pathLenConstraint !== undefined) {
          text += `, up to ${known.pathLenConstraint} levels below it`;
        }
        break;
      case "2.5.29.35": {
        const id = children(value).find(n => Number(n.type) === 0);
        if (id) text = spaced(hex(raw(id)));
        break;
      }
      case "2.5.29.32":
        text = children(value)
          .map(policy => oidOf(children(policy)[0]))
          .join(", ");
        break;
      default: {
        const found = addresses(value);
        if (found.length) text = found.join("\n");
      }
    }
  } catch {
    // Unknown contents stay as bytes.
  }
  return { found: { oid, name: nameOf(oid), text, critical }, names };
}

function readExtensions(list: Node[]) {
  const read = list.map(extension);
  return { extensions: read.map(r => r.found), names: read.flatMap(r => r.names) };
}

const time = (node: Node) =>
  (node.type === asn1.Type.UTCTIME
    ? asn1.utcTimeToDate(raw(node))
    : asn1.generalizedTimeToDate(raw(node))
  ).toISOString();

export async function parseDer(der: Uint8Array): Promise<ParsedCertificate> {
  let binary = "";
  for (const b of der) binary += String.fromCharCode(b);
  const [body, signature] = children(asn1.fromDer(binary, { decodeBitStrings: false } as any));
  const fields = children(body);
  const pemOf = (type: string) => forge.pem.encode({ type, body: binary }).replace(/\r\n/g, "\n");
  const [sha1, sha256] = await Promise.all([digest(der, "SHA-1"), digest(der, "SHA-256")]);
  const shared = {
    der,
    signatureAlgorithm: nameOf(oidOf(children(signature)[0])),
    fingerprints: { sha1, sha256 },
  };
  const context = (node: Node, tag: number) =>
    node.tagClass === asn1.Class.CONTEXT_SPECIFIC && Number(node.type) === tag;

  // A request has its name second. A certificate has a signature algorithm there.
  const isRequest = fields.length <= 4 && fields[0].type === asn1.Type.INTEGER;
  if (isRequest) {
    const wanted = children(fields[3] ?? ({ value: [] } as unknown as Node)).find(
      a => oidOf(children(a)[0]) === pki.oids.extensionRequest
    );
    return {
      ...shared,
      type: "csr",
      pem: pemOf("CERTIFICATE REQUEST"),
      subject: distinguishedName(fields[1]),
      publicKey: publicKey(fields[2]),
      ...readExtensions(wanted ? children(children(children(wanted)[1])[0]) : []),
    };
  }

  const hasVersion = context(fields[0], 0);
  const [serial, , issuer, validity, subject, key, ...rest] = hasVersion ? fields.slice(1) : fields;
  const list = rest.find(n => context(n, 3));
  return {
    ...shared,
    type: "cert",
    pem: pemOf("CERTIFICATE"),
    version: hasVersion ? raw(children(fields[0])[0]).charCodeAt(0) + 1 : 1,
    serialHex: spaced(hex(raw(serial))),
    issuer: distinguishedName(issuer),
    validFrom: time(children(validity)[0]),
    validTo: time(children(validity)[1]),
    subject: distinguishedName(subject),
    publicKey: publicKey(key),
    ...readExtensions(list ? children(children(list)[0]) : []),
  };
}

/** Reads every certificate and request in a PEM text. Keys and anything else are passed over. */
export async function parsePem(text: string): Promise<ParsedCertificate[]> {
  const blocks = text.matchAll(
    /-----BEGIN ((?:TRUSTED |X509 |NEW )?CERTIFICATE(?: REQUEST)?)-----([\s\S]*?)-----END \1-----/g
  );
  return Promise.all([...blocks].map(b => parseDer(toBytes(atob(b[2].replace(/\s+/g, ""))))));
}
