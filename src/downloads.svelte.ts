import { invoke, Channel } from "@tauri-apps/api/core";
export type Download = { id: number; kind: string; duplicate: boolean };
type PageReply = { html: string; url: string };
type Reply = Download | PageReply;
export async function requestWeb(
  url: string,
  label: string,
  update: (n: number) => void,
  catalog = false,
) {
  const progress = new Channel<number>();
  progress.onmessage = update;
  try {
    return await invoke<Reply>(catalog ? "web_catalog" : "web_import", {
      url,
      label,
      progress,
    });
  } finally {
    progress.onmessage = () => {};
  }
}

type Entry = {
  label: string;
  host: string;
  format: string;
  time: number;
  state: "Añadido" | "Duplicado" | "Cancelado" | "Error";
  book?: number;
};
type Task = {
  id: number;
  url: string;
  label: string;
  host: string;
  format: string;
  bytes: number;
  stopping: boolean;
};
type RecordItem = Entry & { retry?: string; reason?: string };
const key = "yachay.downloads.v1";
function restore(): RecordItem[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(data))
      return data
        .slice(0, 100)
        .filter(
          (e) =>
            e &&
            typeof e.label === "string" &&
            typeof e.host === "string" &&
            typeof e.format === "string" &&
            Number.isFinite(e.time) && Math.abs(e.time) <= 8.64e15 &&
            ["Añadido", "Duplicado", "Cancelado", "Error"].includes(e.state),
        )
        .map(({ label, host, format, time, state, book }) => ({
          label,
          host,
          format,
          time,
          state,
          book,
        }));
  } catch {}
  return [];
}

// One transfer at a time per WebView profile. No URLs or raw server errors on disk.
class Downloads {
  queued = $state<Task[]>([]);
  current = $state<Task>();
  history = $state<RecordItem[]>(restore());
  paused = $state(false);
  storageError = $state(false);
  quick = $state(false);
  count = $derived(this.queued.length + Number(!!this.current));
  private serial = 0;
  private callbacks = new Map<
    number,
    { resolve: (value: Reply) => void; reject: (e: string) => void }
  >();
  private persist() {
    try {
      localStorage.setItem(
        key,
        JSON.stringify(
          this.history.map(({ label, host, format, time, state, book }) => ({
            label,
            host,
            format,
            time,
            state,
            book,
          })),
        ),
      );
      this.storageError = false;
    } catch {
      this.storageError = true;
    }
  }
  clear() {
    this.history = [];
    this.persist();
  }
  private record(
    task: Task,
    state: Entry["state"],
    book?: Download,
    reason?: string,
  ) {
    this.history.unshift({
      label: task.label,
      host: task.host,
      format: book?.kind.toUpperCase() || task.format,
      time: Date.now(),
      state,
      book: book?.id,
      retry: book ? undefined : task.url,
      reason,
    });
    this.history.length = Math.min(100, this.history.length);
    this.persist();
  }
  enqueue(url: string, label: string, format: string) {
    if (this.current?.url === url || this.queued.some((j) => j.url === url))
      throw Error("El enlace ya está en la cola.");
    if (this.count >= 50)
      throw Error("La cola está llena. Espera a que termine una descarga.");
    const id = ++this.serial;
    const promise = new Promise<Reply>((resolve, reject) =>
      this.callbacks.set(id, { resolve, reject }),
    );
    this.queued.push({
      id,
      url,
      label: label.slice(0, 180),
      host: new URL(url).hostname,
      format,
      bytes: 0,
      stopping: false,
    });
    void this.pump();
    return { id, promise };
  }
  toggle() {
    this.paused = !this.paused;
    void this.pump();
  }
  first(id: number) {
    const i = this.queued.findIndex((t) => t.id === id);
    if (i > 0) this.queued.unshift(this.queued.splice(i, 1)[0]);
  }
  async cancel(id: number) {
    if (this.current?.id === id) {
      this.current.stopping = true;
      try {
        await invoke("web_cancel", { catalog: false });
      } catch {
        if (this.current?.id === id) this.current.stopping = false;
      }
      return;
    }
    const i = this.queued.findIndex((t) => t.id === id);
    if (i < 0) return;
    const task = this.queued.splice(i, 1)[0];
    this.record(task, "Cancelado");
    this.callbacks.get(id)?.reject("Descarga cancelada.");
    this.callbacks.delete(id);
  }
  async pump() {
    if (this.current || this.paused || this.quick) return;
    const task = this.queued.shift();
    if (!task) return;
    this.current = task;
    const cb = this.callbacks.get(task.id)!;
    try {
      const reply = await requestWeb(
        task.url,
        task.label,
        (n) => (task.bytes = n),
      );
      if ("html" in reply) {
        if (task.format !== "HTTPS")
          throw Error(
            "El sitio devolvió una página en lugar del libro. Abre la ficha en el navegador.",
          );
      } else {
        this.record(task, reply.duplicate ? "Duplicado" : "Añadido", reply);
        window.dispatchEvent(new Event("folio-refresh"));
      }
      cb.resolve(reply);
    } catch (e) {
      const message = String(e);
      this.record(
        task,
        task.stopping ? "Cancelado" : "Error",
        undefined,
        message,
      );
      cb.reject(message);
    } finally {
      this.callbacks.delete(task.id);
      this.current = undefined;
      void this.pump();
    }
  }
  // Keep the existing quick import modal mutually exclusive with the worker.
  async immediate(url: string, label: string, update: (n: number) => void) {
    if (this.quick || this.current)
      throw Error(
        "Hay una descarga activa. Usa Descubre para añadir otra a la cola.",
      );
    this.quick = true;
    try {
      const reply = await requestWeb(url, label, update);
      if (!("html" in reply))
        this.record(
          {
            id: 0,
            url,
            label,
            host: new URL(url).hostname,
            format: "",
            bytes: 0,
            stopping: false,
          },
          reply.duplicate ? "Duplicado" : "Añadido",
          reply,
        );
      return reply;
    } finally {
      this.quick = false;
      void this.pump();
    }
  }
}
export const downloads = new Downloads();
