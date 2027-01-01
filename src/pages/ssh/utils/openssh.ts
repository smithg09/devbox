import { pbkdf } from "bcrypt-pbkdf";
import forge from "node-forge";

// The openssh-key-v1 file format, as ssh-keygen writes it:
// https://github.com/openssh/openssh-portable/blob/master/PROTOCOL.key

const ROUNDS = 16;

export const toBytes = (binary: string) => Uint8Array.from(binary, c => c.charCodeAt(0));
export const toBinary = (bytes: Uint8Array) => {
  let out = "";
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
};

function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function uint32(n: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n);
  return out;
}

/** A value with its length in front. */
function field(value: Uint8Array | string): Uint8Array {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  return join(uint32(bytes.length), bytes);
}

const number = (n: forge.jsbn.BigInteger) => field(new Uint8Array(n.toByteArray()));

export const rsaPublicBlob = (key: forge.pki.rsa.PrivateKey) =>
  join(field("ssh-rsa"), number(key.e), number(key.n));

export const rsaFields = (key: forge.pki.rsa.PrivateKey) =>
  join(
    field("ssh-rsa"),
    number(key.n),
    number(key.e),
    number(key.d),
    number(key.qInv),
    number(key.p),
    number(key.q)
  );

export const ed25519Fields = (seed: Uint8Array, publicKey: Uint8Array) =>
  join(field("ssh-ed25519"), field(publicKey), field(join(seed, publicKey)));

export function openSshPrivateKey(
  publicBlob: Uint8Array,
  privateFields: Uint8Array,
  comment = "",
  passphrase?: string
): string {
  const check = crypto.getRandomValues(new Uint8Array(4));
  let secret = join(check, check, privateFields, field(comment));
  const block = passphrase ? 16 : 8;
  const padding = (block - (secret.length % block)) % block;
  secret = join(
    secret,
    Uint8Array.from({ length: padding }, (_, i) => i + 1)
  );

  let cipher = "none";
  let kdf = "none";
  let kdfOptions: Uint8Array = new Uint8Array();
  if (passphrase) {
    cipher = "aes256-ctr";
    kdf = "bcrypt";
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const pass = new TextEncoder().encode(passphrase);
    const derived = new Uint8Array(48);
    if (pbkdf(pass, pass.length, salt, salt.length, derived, derived.length, ROUNDS) !== 0) {
      throw new Error("The passphrase couldn't be applied, so no key was made.");
    }
    const aes = forge.cipher.createCipher("AES-CTR", toBinary(derived.subarray(0, 32)));
    aes.start({ iv: toBinary(derived.subarray(32)) });
    aes.update(forge.util.createBuffer(toBinary(secret)));
    aes.finish();
    secret = toBytes(aes.output.getBytes());
    kdfOptions = join(field(salt), uint32(ROUNDS));
  }

  const file = join(
    new TextEncoder().encode("openssh-key-v1\0"),
    field(cipher),
    field(kdf),
    field(kdfOptions),
    uint32(1),
    field(publicBlob),
    field(secret)
  );
  const lines = btoa(toBinary(file)).match(/.{1,70}/g)!;
  return [
    "-----BEGIN OPENSSH PRIVATE KEY-----",
    ...lines,
    "-----END OPENSSH PRIVATE KEY-----",
    "",
  ].join("\n");
}

/** The same key as PKCS#8, which OpenSSL and most languages read. */
export function ed25519Pkcs8(seed: Uint8Array, passphrase?: string): string {
  const { asn1, pki, pem } = forge;
  const { SEQUENCE, INTEGER, OID, OCTETSTRING } = asn1.Type;
  const make = (type: forge.asn1.Type, constructed: boolean, value: any) =>
    asn1.create(asn1.Class.UNIVERSAL, type, constructed, value);
  const inner = asn1.toDer(make(OCTETSTRING, false, toBinary(seed))).getBytes();
  const info = make(SEQUENCE, true, [
    make(INTEGER, false, "\0"),
    make(SEQUENCE, true, [make(OID, false, asn1.oidToDer("1.3.101.112").getBytes())]),
    make(OCTETSTRING, false, inner),
  ]);
  const text = passphrase
    ? pki.encryptedPrivateKeyToPem(
        pki.encryptPrivateKeyInfo(info, passphrase, { algorithm: "aes256", count: 100000 })
      )
    : pem.encode({ type: "PRIVATE KEY", body: asn1.toDer(info).getBytes() });
  return text.replace(/\r\n/g, "\n");
}

/** The picture `ssh-keygen -lv` draws for a key, so two keys can be told apart at a glance. */
export function randomArt(sha256: string, title: string): string {
  const WIDTH = 17;
  const HEIGHT = 9;
  const INK = " .o+=*BOX@%&#/^SE";
  const grid = Array.from({ length: HEIGHT }, () => new Array<number>(WIDTH).fill(0));
  let x = WIDTH >> 1;
  let y = HEIGHT >> 1;
  for (let byte of toBytes(atob(sha256.replace("SHA256:", "")))) {
    for (let i = 0; i < 4; i++) {
      x = Math.min(WIDTH - 1, Math.max(0, x + (byte & 1 ? 1 : -1)));
      y = Math.min(HEIGHT - 1, Math.max(0, y + (byte & 2 ? 1 : -1)));
      if (grid[y][x] < INK.length - 3) grid[y][x]++;
      byte >>= 2;
    }
  }
  grid[HEIGHT >> 1][WIDTH >> 1] = INK.length - 2;
  grid[y][x] = INK.length - 1;
  const edge = (label: string) => {
    const left = Math.floor((WIDTH - label.length) / 2);
    return `+${"-".repeat(left)}${label}${"-".repeat(WIDTH - label.length - left)}+`;
  };
  return [
    edge(`[${title}]`),
    ...grid.map(row => `|${row.map(n => INK[n]).join("")}|`),
    edge("[SHA256]"),
  ].join("\n");
}
