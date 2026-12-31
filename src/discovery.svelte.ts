import { Hub, type Match } from "./hub.svelte";
import { opdsPage } from "./opds";
import type { Link } from "./webLinks";
import { invoke } from "@tauri-apps/api/core";
import { webLinks } from "./webLinks";
import {
  downloads,
  renewable,
  requestWeb,
  type Download,
} from "./downloads.svelte";
import { gutenberg, gutenbergPage } from "./gutenberg";

type Page = {
  title: string;
  links: Link[];
  author?: string;
  series?: string;
  description?: string;
  cover?: string;
  address: string;
  label: string;
  files?: Map<string, Link[]>;
  language?: string;
  edition?: string;
};
export const catalog = "https://ww3.lectulandia.com/";
export type Source = "Lectulandia" | "Gutenberg" | "HTTPS" | "OPDS";
export class Discovery {
  hub = new Hub();
  fromHub = $state(false);
  openMatch({ source, address, hit, files }: Match) {
    this.reset();
    this.hub.active = false;
    this.fromHub = true;
    this.source =
      source === "Lectulandia" || source === "Gutenberg" ? source : "OPDS";
    if (files) {
      this.target = address;
      this.page = {
        address,
        title: hit.title,
        label: hit.title,
        author: hit.author || "",
        series: hit.series,
        language: hit.language,
        edition: hit.edition,
        description: "",
        cover: undefined,
        links: files,
      };
    } else void this.load(hit.href, hit.title);
  }
  source = $state<Source>("Lectulandia");
  direct = $derived(this.source === "HTTPS");
  manager = $state(false);
  query = $state("");
  page = $state.raw<Page>();
  history: Page[] = [];
  pending = $state(false);
  cancelled = $state(false);
  bytes = $state(0);
  error = $state("");
  target = $state("");
  lastFormat = "";
  label = $state("");
  result = $state.raw<Download>();
  task = $state<number>();
  private version = 0;
  reset() {
    this.version++;
    this.task = undefined;
    this.history = [];
    this.page = undefined;
    this.result = undefined;
    this.error = this.target = this.query = "";
  }
  back() {
    this.version++;
    this.task = undefined;
    this.page = this.history.pop();
    this.target = this.page?.address || "";
    this.result = undefined;
    this.error = "";
  }
  openFile(hit: Link) {
    const page = this.page;
    const files = page?.files?.get(hit.href);
    if (!page || !files) return false;
    this.resetSelection();
    this.history.push(page);
    this.page = {
      ...page,
      files: undefined,
      links: files,
      title: hit.title,
      language: hit.language,
      edition: hit.edition,
      author: hit.author || "",
      series: hit.series,
      label: hit.title,
    };
    return true;
  }
  private resetSelection() {
    this.version++;
    this.task = undefined;
    this.result = undefined;
    this.error = "";
  }
  async load(url: string, label: string, fresh = false, format = "") {
    if (this.pending) return;
    if (fresh) {
      this.page = undefined;
      this.history = [];
    }
    const token = ++this.version;
    this.task = undefined;
    this.target = url;
    this.label = label;
    this.lastFormat = format;
    this.error = "";
    this.cancelled = false;
    this.result = undefined;
    this.bytes = 0;
    try {
      let reply;
      if (format || this.direct) {
        const job = downloads.enqueue(url, label, format || "HTTPS", false, {
          author: this.page?.author,
          series: this.page?.series,
          page:
            this.page && renewable(this.page.address)
              ? this.page.address
              : undefined,
        });
        this.task = job.id;
        reply = await job.promise;
      } else {
        this.pending = true;
        reply = await requestWeb(url, label, (n) => (this.bytes = n), true);
      }
      if (token !== this.version) return;
      if ("html" in reply) {
        if (this.cancelled) return;
        const parsed =
          new URL(reply.url).origin === gutenberg &&
          new URL(reply.url).pathname.includes(".opds")
            ? gutenbergPage(reply.html, reply.url, label)
            : this.source === "OPDS"
              ? opdsPage(reply.html, reply.url)
              : webLinks(reply.html, reply.url, label);
        if (this.page) this.history.push(this.page);
        if (this.history.length > 12) this.history.shift();
        this.page = {
          ...parsed,
          address: reply.url,
          label: this.source === "OPDS" ? parsed.title : label,
        };
        this.target = reply.url;
      } else this.result = reply;
    } catch (e) {
      if (token === this.version) this.error = String(e);
    } finally {
      if (token === this.version) {
        this.pending = false;
        this.task = undefined;
      }
    }
  }
  async cancel() {
    this.cancelled = true;
    try {
      await invoke("web_cancel", { catalog: true });
    } catch (e) {
      this.error = String(e);
    }
  }
  async browser() {
    try {
      const url = new URL(this.target);
      if (url.origin === gutenberg)
        url.pathname = url.pathname.replace(".opds", "");
      await invoke("web_browser", { url: url.href });
    } catch (e) {
      this.error = String(e);
    }
  }
}
