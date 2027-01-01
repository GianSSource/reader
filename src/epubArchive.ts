import { invoke } from "@tauri-apps/api/core";
import {
  Reader,
  Uint8ArrayWriter,
  ZipReader,
  type FileEntry,
} from "@zip.js/zip.js";
import { constrained, MiB } from "./performance";

// Aligned blocks coalesce the ZIP headers and nearby small entries on a share.
const block = 128 * 1024;
type Descriptor = { length: number; version: string };
class LibraryReader extends Reader<number> {
  private blocks = new Map<number, Promise<Uint8Array>>();
  constructor(
    private id: number,
    private descriptor: Descriptor,
  ) {
    super(id);
    this.size = descriptor.length;
  }
  trim() { this.blocks.clear(); }
  private getBlock(begin: number) {
    const cached = this.blocks.get(begin);
    if (cached) {
      this.blocks.delete(begin);
      this.blocks.set(begin, cached);
      return cached;
    }
    const end = Math.min(begin + block, this.size);
    const task = invoke<ArrayBuffer>("book_range", {
      id: this.id,
      version: this.descriptor.version,
      begin,
      end,
    }).then((buffer) => {
      if (buffer.byteLength !== end - begin)
        throw Error("Bloque EPUB incompleto");
      return new Uint8Array(buffer);
    });
    this.blocks.set(begin, task);
    task.catch(() => {
      if (this.blocks.get(begin) === task) this.blocks.delete(begin);
    });
    while (this.blocks.size > (constrained ? 3 : 8))
      this.blocks.delete(this.blocks.keys().next().value!);
    return task;
  }
  override async readUint8Array(offset: number, length: number) {
    if (
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(length) ||
      offset < 0 ||
      length < 0 ||
      length > 32 * MiB ||
      offset + length > this.size
    )
      throw Error("Rango EPUB inválido");
    const result = new Uint8Array(length);
    for (let written = 0; written < length;) {
      const start = offset + written;
      const data = await this.getBlock(start - (start % block));
      const part = data.subarray(
        start % block,
        (start % block) + length - written,
      );
      result.set(part, written);
      written += part.length;
    }
    return result;
  }
}
export async function archive(id: number) {
  const info = await invoke<Descriptor>("book_range", {
    id,
    version: null,
    begin: 0,
    end: 0,
  });
  if (!info?.length || !info.version) throw Error("No se pudo abrir el EPUB");
  const blocks = new LibraryReader(id, info);
  const reader = new ZipReader(blocks, {
    useWebWorkers: false,
    checkSignature: true,
  });
  const entries = new Map<string, FileEntry>();
  let size = 0;
  for await (const entry of reader.getEntriesGenerator()) {
    if (entry.directory) continue;
    size += entry.uncompressedSize;
    if (
      size > 200 * MiB ||
      entry.uncompressedSize > 32 * MiB ||
      entries.size >= 50000
    )
      throw Error("EPUB demasiado grande al descomprimir");
    entries.set(entry.filename, entry);
  }
  const cache = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();
  let used = 0;
  function resource(path: string) {
    const entry = entries.get(path);
    if (!entry) return;
    const hit = cache.get(path);
    if (hit) {
      cache.delete(path);
      cache.set(path, hit);
      return hit;
    }
    const data = entry.getData(new Uint8ArrayWriter());
    cache.set(path, data);
    used += entry.uncompressedSize;
    data.catch(() => {
      if (cache.get(path) === data) {
        cache.delete(path);
        used -= entry.uncompressedSize;
      }
    });
    while (used > (constrained ? 2 : 8) * MiB || cache.size > 16) {
      const key = cache.keys().next().value!;
      used -= entries.get(key)!.uncompressedSize;
      cache.delete(key);
    }
    return data;
  }
  return {
    resource,
    trim() { blocks.trim(); cache.clear(); used = 0; },
    sizeOf: (path: string) => entries.get(path)?.uncompressedSize ?? 0,
  };
}
