import { invoke, Channel } from "@tauri-apps/api/core";
export type Download = { id: number; kind: string; duplicate: boolean };
type PageReply = { html: string; url: string };
type Reply = Download | PageReply;
export async function requestWeb(
  url: string,
  label: string,
  update: (n: number) => void,
  catalog = false,
  slot = 0,
) {
  const progress = new Channel<number>();
  progress.onmessage = update;
  try {
    return await invoke<Reply>(catalog ? "web_catalog" : "web_import", {
      url,
      label,
      progress,
      slot,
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
  held: boolean;
};
type RecordItem = Entry & { retry?: string; reason?: string };
const queueKey = "yachay.queue.v1";
export function stable(raw: string) {
  try {
    const u = new URL(raw);
    return (
      raw.length <= 8192 &&
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.hash &&
      (!u.search ||
        (u.hostname === "ww3.lectulandia.com" &&
          u.pathname === "/download.php" &&
          [...u.searchParams.keys()].every((k) => k === "d" || k === "t")))
    );
  } catch {
    return false;
  }
}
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
            Number.isFinite(e.time) &&
            Math.abs(e.time) <= 8.64e15 &&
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
  notice = $state("");
  notifications = $state(true);
  queueError = $state(false);
  private timer?: number;
  notify(message: string) {
    if (!this.notifications) return;
    this.notice = message;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => (this.notice = ""), 5500);
  }
  toggleNotifications() {
    this.notifications = !this.notifications;
    this.notice = "";
    this.saveQueue();
  }
  private saveQueue() {
    if (this.restoring) return;
    const tasks = this.current ? [this.current, ...this.queued] : this.queued;
    try {
      localStorage.setItem(
        queueKey,
        JSON.stringify({
          paused: this.paused,
          notifications: this.notifications,
          tasks: tasks
            .filter((t) => !t.stopping && stable(t.url))
            .map(({ url, label, format, held }) => ({
              url,
              label,
              format,
              held,
            })),
        }),
      );
      this.queueError = false;
    } catch {
      this.queueError = true;
    }
  }
  private restoring = true;
  constructor() {
    try {
      const data = JSON.parse(localStorage.getItem(queueKey) || "{}");
      this.paused = data.paused === true;
      this.notifications = data.notifications !== false;
      if (Array.isArray(data.tasks))
        for (const t of data.tasks.slice(0, 50)) {
          if (
            typeof t?.url !== "string" ||
            !stable(t.url) ||
            typeof t.label !== "string" ||
            typeof t.format !== "string"
          )
            continue;
          try {
            const job = this.enqueue(t.url, t.label, t.format, t.held === true);
            void job.promise.catch(() => {});
          } catch {}
        }
    } catch {
      this.queueError = true;
    }
    this.restoring = false;
    if (this.count)
      queueMicrotask(() => {
        this.notify("Cola recuperada · " + this.count + " pendientes");
        void this.pump();
      });
  }
  async hold(job: Task) {
    if (job.stopping) return;
    job.held = !job.held;
    this.saveQueue();
    if (this.current?.id === job.id) {
      try {
        await invoke("web_cancel", { catalog: false, pause: true });
      } catch {
        job.held = false;
        this.saveQueue();
        this.notify("No se pudo pausar la descarga");
      }
    } else void this.pump();
  }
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
    for (const item of this.history)
      if (
        item.retry &&
        !this.queued.some((t) => t.url === item.retry) &&
        this.current?.url !== item.retry
      )
        void invoke("web_discard", { url: item.retry }).catch(() => {});
    this.history = [];
    this.persist();
  }
  private record(
    task: Task,
    state: Entry["state"],
    book?: Download,
    reason?: string,
  ) {
    this.notify(state + " · " + task.label);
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
  enqueue(url: string, label: string, format: string, held = false) {
    if (this.current?.url === url || this.queued.some((j) => j.url === url))
      throw Error("El enlace ya está en la cola.");
    if (this.count >= 50)
      throw Error("La cola está llena. Espera a que termine una descarga.");
    const host = new URL(url).hostname;
    const id = ++this.serial;
    const promise = new Promise<Reply>((resolve, reject) =>
      this.callbacks.set(id, { resolve, reject }),
    );
    this.queued.push({
      id,
      url,
      label: label.slice(0, 180),
      host,
      held,
      format,
      bytes: 0,
      stopping: false,
    });
    this.saveQueue();
    void this.pump();
    return { id, promise };
  }
  toggle() {
    this.paused = !this.paused;
    this.saveQueue();
    void this.pump();
  }
  first(id: number) {
    const i = this.queued.findIndex((t) => t.id === id);
    if (i > 0) this.queued.unshift(this.queued.splice(i, 1)[0]);
    this.saveQueue();
  }
  async cancel(id: number) {
    if (this.current?.id === id) {
      this.current.stopping = true;
      this.saveQueue();
      try {
        await invoke("web_cancel", { catalog: false });
      } catch {
        if (this.current?.id === id) this.current.stopping = false;
        this.saveQueue();
      }
      return;
    }
    const i = this.queued.findIndex((t) => t.id === id);
    if (i < 0) return;
    const task = this.queued.splice(i, 1)[0];
    this.saveQueue();
    void invoke("web_discard", { url: task.url }).catch(() => {});
    this.record(task, "Cancelado");
    this.callbacks.get(id)?.reject("Descarga cancelada.");
    this.callbacks.delete(id);
  }
  async pump() {
    if (this.restoring || this.current || this.paused || this.quick) return;
    const i = this.queued.findIndex((t) => !t.held);
    if (i < 0) return;
    const task = this.queued.splice(i, 1)[0];
    if (!task) return;
    this.current = task;
    this.saveQueue();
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
      if (task.held && !task.stopping) {
        this.queued.unshift(task);
        return;
      }
      const message = String(e);
      this.record(
        task,
        task.stopping ? "Cancelado" : "Error",
        undefined,
        message,
      );
      cb.reject(message);
    } finally {
      if (!this.queued.includes(task)) this.callbacks.delete(task.id);
      this.current = undefined;
      this.saveQueue();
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
            held: false,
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
