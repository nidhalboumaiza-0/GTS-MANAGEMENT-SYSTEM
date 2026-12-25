import "server-only";
import { Readable } from "node:stream";
import { ImapFlow, type MessageStructureObject } from "imapflow";
import { simpleParser } from "mailparser";

export interface ImapMessagePayload {
  uid: number;
  source: Buffer;
  bodyStructure?: MessageStructureObject;
  internalDate?: Date | string | null;
}

export interface ImapAttachmentDownload {
  content: AsyncIterable<Uint8Array>;
  contentType: string;
  filename: string;
}

export interface ImapMailboxHandle {
  uidValidity: bigint;
  uidNext: number;
  fetchUids(startUid: number, opts?: { sinceDate?: Date }): Promise<number[]>;
  fetchMessagesByUids(uids: number[]): Promise<ImapMessagePayload[]>;
  downloadPart(uid: number, part: string): Promise<ImapAttachmentDownload | null>;
}

export interface EmailInboxClient {
  isConfigured(): boolean;
  getInboxAddress(): string | null;
  withReadOnlyMailbox<T>(fn: (mailbox: ImapMailboxHandle) => Promise<T>): Promise<T>;
}

export function readInboxCredentials(env: Record<string, string | undefined> = process.env): {
  email: string;
  appPassword: string;
} | null {
  const email = env.INBOX_EMAIL?.trim() ?? "";
  const appPassword = env.INBOX_APP_PASSWORD?.trim() ?? "";
  if (!email || !appPassword) return null;
  return { email, appPassword };
}

function buildImapMailboxHandle(client: ImapFlow): ImapMailboxHandle {
  const box = client.mailbox || { uidValidity: BigInt(0), uidNext: 1 };
  return {
    uidValidity: box.uidValidity,
    uidNext: box.uidNext,
    async fetchUids(startUid: number, opts?: { sinceDate?: Date }) {
      const safeStart = Math.max(1, startUid);
      const criteria = safeStart <= 1 && opts?.sinceDate
        ? { uid: `${safeStart}:*`, since: opts.sinceDate }
        : { uid: `${safeStart}:*` };
      const found = await client.search(criteria, { uid: true });
      return (Array.isArray(found) ? found : []).filter((uid) => uid >= safeStart).sort((a, b) => a - b);
    },
    async fetchMessagesByUids(uids: number[]) {
      if (uids.length === 0) return [];
      const rows: ImapMessagePayload[] = [];
      for await (const msg of client.fetch(uids, { uid: true, bodyStructure: true, source: true, internalDate: true }, { uid: true })) {
        if (msg.source) {
          const rawInternal = msg.internalDate instanceof Date || typeof msg.internalDate === "string" ? msg.internalDate : null;
          rows.push({ uid: msg.uid, source: msg.source, bodyStructure: msg.bodyStructure, internalDate: rawInternal });
        }
      }
      return rows.sort((a, b) => a.uid - b.uid);
    },
    async downloadPart(uid: number, part: string) {
      const downloaded = await client.download(String(uid), part, { uid: true });
      if (!downloaded?.content) return null;
      return {
        content: downloaded.content,
        contentType: downloaded.meta?.contentType || "application/octet-stream",
        filename: downloaded.meta?.filename || "attachment",
      };
    },
  };
}

export class ImapFlowInboxClient implements EmailInboxClient {
  private readonly creds: { email: string; appPassword: string } | null;

  constructor(env: Record<string, string | undefined> = process.env) {
    this.creds = readInboxCredentials(env);
  }

  isConfigured(): boolean {
    return this.creds !== null;
  }

  getInboxAddress(): string | null {
    return this.creds?.email ?? null;
  }

  async withReadOnlyMailbox<T>(fn: (mailbox: ImapMailboxHandle) => Promise<T>): Promise<T> {
    if (!this.creds) throw new Error("Inbox not configured");
    const client = new ImapFlow({
      host: "imap.gmail.com", port: 993, secure: true,
      auth: { user: this.creds.email, pass: this.creds.appPassword }, logger: false,
    });
    await client.connect();
    try {
      const lock = await client.getMailboxLock("INBOX", { readOnly: true });
      try {
        return await fn(buildImapMailboxHandle(client));
      } finally {
        lock.release();
      }
    } finally {
      await client.logout().catch(() => client.close());
    }
  }
}

export class InMemoryInboxClient implements EmailInboxClient {
  uidValidity: bigint;
  private readonly inboxEmail: string | null;
  messages: Array<{ uid: number; raw: Buffer | string; receivedAt?: Date | string }>;

  constructor(opts: {
    uidValidity?: bigint | number;
    inboxEmail?: string | null;
    messages?: Array<{ uid: number; raw: Buffer | string; receivedAt?: Date | string }>;
  }) {
    this.uidValidity = BigInt(opts.uidValidity ?? 1001);
    this.inboxEmail = opts.inboxEmail !== undefined ? opts.inboxEmail : "agency-inbox@example.tn";
    this.messages = [...(opts.messages ?? [])];
  }

  isConfigured(): boolean {
    return Boolean(this.inboxEmail);
  }

  getInboxAddress(): string | null {
    return this.inboxEmail;
  }

  async withReadOnlyMailbox<T>(fn: (mailbox: ImapMailboxHandle) => Promise<T>): Promise<T> {
    const sorted = [...this.messages].sort((a, b) => a.uid - b.uid);
    const maxUid = sorted.at(-1)?.uid ?? 0;
    const handle: ImapMailboxHandle = {
      uidValidity: this.uidValidity,
      uidNext: maxUid + 1,
      fetchUids: async (startUid: number, opts?: { sinceDate?: Date }) => {
        const sinceMs = startUid <= 1 && opts?.sinceDate ? opts.sinceDate.getTime() : null;
        return sorted
          .filter((m) => {
            if (m.uid < startUid) return false;
            if (sinceMs !== null && m.receivedAt !== undefined) {
              const ms = typeof m.receivedAt === "string" ? Date.parse(m.receivedAt) : m.receivedAt.getTime();
              if (Number.isFinite(ms) && ms < sinceMs) return false;
            }
            return true;
          })
          .map((m) => m.uid);
      },
      fetchMessagesByUids: async (uids: number[]) =>
        sorted
          .filter((m) => uids.includes(m.uid))
          .map((m) => ({
            uid: m.uid,
            source: Buffer.isBuffer(m.raw) ? m.raw : Buffer.from(m.raw, "utf-8"),
            internalDate: m.receivedAt ?? null,
          })),
      downloadPart: async (uid: number, part: string) => {
        const msg = sorted.find((m) => m.uid === uid);
        if (!msg) return null;
        const parsed = await simpleParser(msg.raw);
        const match = part.match(/^att-(\d+)$/);
        const idx = match ? Number.parseInt(match[1], 10) - 1 : 0;
        const att = parsed.attachments[idx] ?? parsed.attachments[0];
        if (!att) return null;
        return {
          content: Readable.from([att.content]),
          contentType: att.contentType || "application/octet-stream",
          filename: att.filename || `attachment-${idx + 1}`,
        };
      },
    };
    return fn(handle);
  }
}
