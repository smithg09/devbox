export type DnsRecord = { name: string; type: number; TTL: number; data: string };
export type DnsReply = {
  Status: number;
  AD?: boolean;
  Answer?: DnsRecord[];
  Authority?: DnsRecord[];
  Comment?: string | string[];
};

export const TYPES = {
  A: { number: 1, text: "IPv4 addresses" },
  AAAA: { number: 28, text: "IPv6 addresses" },
  CNAME: { number: 5, text: "Alias of" },
  MX: { number: 15, text: "Mail servers" },
  NS: { number: 2, text: "Name servers" },
  TXT: { number: 16, text: "Text" },
  SOA: { number: 6, text: "Zone" },
  CAA: { number: 257, text: "Who may issue certificates" },
  SRV: { number: 33, text: "Services" },
  PTR: { number: 12, text: "Host name" },
} as const;
export type TypeName = keyof typeof TYPES;

export const RESOLVERS = {
  Google: "https://dns.google/resolve",
  Cloudflare: "https://cloudflare-dns.com/dns-query",
} as const;
export type Resolver = keyof typeof RESOLVERS;

const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;

function reverseIpv6(address: string): string {
  const [head, tail = ""] = address.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = address.includes("::") ? Array(8 - left.length - right.length).fill("0") : [];
  const digits = [...left, ...zeros, ...right].map(g => g.padStart(4, "0")).join("");
  return `${[...digits].reverse().join(".")}.ip6.arpa`;
}

/** What to ask for. A pasted web address is cut down to its host, and an IP is turned around. */
export function readName(input: string): { name: string; types: TypeName[] } {
  const text = input.trim().replace(/\.$/, "");
  const bare = text.replace(/^\[|\]$/g, "");
  if (IPV4.test(bare)) {
    return { name: `${bare.split(".").reverse().join(".")}.in-addr.arpa`, types: ["PTR"] };
  }
  if (/^[0-9a-f:]+$/i.test(bare) && bare.split(":").length > 2) {
    return { name: reverseIpv6(bare), types: ["PTR"] };
  }
  // The URL parser also turns names such as münchen.de into what DNS uses.
  const { hostname } = new URL(/^[a-z][\w+.-]*:\/\//i.test(text) ? text : `http://${text}`);
  const types = Object.keys(TYPES).filter(t => t !== "PTR") as TypeName[];
  return { name: hostname, types: /arpa$/.test(hostname) ? ["PTR"] : types };
}

export async function lookUp(name: string, types: TypeName[], resolver: Resolver) {
  return Promise.all(
    types.map(async type => {
      const url = new URL(RESOLVERS[resolver]);
      url.searchParams.set("name", name);
      url.searchParams.set("type", String(TYPES[type].number));
      const res = await fetch(url, { headers: { accept: "application/dns-json" } });
      if (!res.ok) throw new Error(`${resolver} answered with status ${res.status}.`);
      return { type, reply: (await res.json()) as DnsReply };
    })
  );
}

/** An alias shows up in every reply, so each record is kept once, under its own type. */
export function group(replies: DnsReply[]): { type: TypeName; records: DnsRecord[] }[] {
  const seen = new Map<string, DnsRecord>();
  for (const reply of replies) {
    for (const record of reply.Answer ?? []) {
      seen.set(`${record.name.replace(/\.$/, "")} ${record.type} ${record.data}`, record);
    }
  }
  const all = [...seen.values()];
  return (Object.keys(TYPES) as TypeName[])
    .map(type => ({
      type,
      records: all
        .filter(r => r.type === TYPES[type].number)
        .sort((a, b) => a.data.localeCompare(b.data, undefined, { numeric: true })),
    }))
    .filter(g => g.records.length);
}

export function problem(reply: DnsReply, asked: string): string {
  if (reply.Status === 3) return `${asked} doesn't exist. Check the spelling.`;
  if (reply.Status === 2) {
    return `The name servers for ${asked} didn't answer, or their DNSSEC signature is wrong.`;
  }
  if (reply.Status) return `The lookup for ${asked} failed with DNS status ${reply.Status}.`;
  return `${asked} exists, but has none of these records.`;
}

export function timeLeft(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `${+(seconds / 3600).toFixed(1)} h`;
  return `${+(seconds / 86400).toFixed(1)} d`;
}
