import { invoke, Channel } from "@tauri-apps/api/core";
import { webLinks } from "./webLinks";

export type Download = {
  id: number;
  path: string;
  kind: string;
  duplicate: boolean;
};
export async function requestWeb(
  url: string,
  label: string,
  update: (n: number) => void,
) {
  const progress = new Channel<number>();
  progress.onmessage = update;
  try {
    return await invoke<Download | { html: string; url: string }>(
      "web_import",
      { url, label, progress },
    );
  } finally {
    progress.onmessage = () => {};
  }
}

type Page = ReturnType<typeof webLinks> & { address: string; label: string };
export const catalog = "https://ww3.lectulandia.com/";

// The shelf owns one session so navigation keeps results without storing searches on disk.
export class Discovery {
  query = $state("");
  direct = $state(false);
  page = $state.raw<Page>();
  history: Page[] = [];
  pending = $state(false);
  cancelled = $state(false);
  bytes = $state(0);
  error = $state("");
  target = $state("");
  label = $state("");
  result = $state.raw<Download>();
  reset() {
    this.history = [];
    this.page = undefined;
    this.result = undefined;
    this.error = this.target = this.query = "";
  }
  back() {
    this.page = this.history.pop();
    this.target = this.page?.address || "";
    this.result = undefined;
    this.error = "";
  }
  async load(
    url: string,
    label: string,
    complete: () => Promise<void>,
    fresh = false,
  ) {
    if (this.pending) return;
    if (fresh) {
      this.page = undefined;
      this.history = [];
    }
    this.target = url;
    this.label = label;
    this.pending = true;
    this.error = "";
    this.cancelled = false;
    this.result = undefined;
    this.bytes = 0;
    try {
      const reply = await requestWeb(url, label, (n) => (this.bytes = n));
      if ("html" in reply) {
        if (this.cancelled) return;
        const next = {
          ...webLinks(reply.html, reply.url, label),
          address: reply.url,
          label,
        };
        if (this.page) this.history.push(this.page);
        if (this.history.length > 12) this.history.shift();
        this.page = next;
        this.target = reply.url;
      } else {
        this.result = reply;
        await complete();
      }
    } catch (e) {
      this.error = String(e);
    } finally {
      this.pending = false;
    }
  }
  async cancel() {
    this.cancelled = true;
    try {
      await invoke("web_cancel");
    } catch (e) {
      this.error = String(e);
    }
  }
  async browser() {
    try {
      await invoke("web_browser", { url: this.target });
    } catch (e) {
      this.error = String(e);
    }
  }
}
