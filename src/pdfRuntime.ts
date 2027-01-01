import { GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = worker;
export { getDocument, TextLayer } from "pdfjs-dist";
import { invoke } from "@tauri-apps/api/core";
import { PDFDataRangeTransport, getDocument as loadDocument } from "pdfjs-dist";
import { constrained, MiB } from "./performance";
const block = 256 * 1024;
type Descriptor = { length: number; version: string };
export async function openPdf(
  id: number,
  onFailure?: (message: string) => void,
) {
  // Below 24 MiB PDF.js must convert ordinary 6 MP scans to BMP and rescale
  // them before rendering. Under pressure, limit concurrency before resolution.
  const canvasMaxAreaInBytes = (constrained ? 24 : 32) * MiB;
  const source = await invoke<Descriptor>("book_range", {
    id,
    begin: 0,
    end: 0,
    version: null,
  });
  // Small files cost less in a single transfer.
  if (!source || source.length <= block) {
    const task = loadDocument({
      canvasMaxAreaInBytes,
      data: new Uint8Array(await invoke<ArrayBuffer>("read_book", { id })),
    });
    try {
      return await task.promise;
    } catch (e) {
      await task.destroy().catch(() => {});
      throw e;
    }
  }
  let stopped = false,
    opened = false;
  let rejectRead: (e: Error) => void;
  const failed = new Promise<never>((_, reject) => {
    rejectRead = reject;
  });
  class Reader extends PDFDataRangeTransport {
    override abort() {
      stopped = true;
    }
    override requestDataRange(begin: number, end: number) {
      void this.read(begin, end).catch((e) => {
        if (stopped) return;
        stopped = true;
        const failure = new Error(
          "No se pudo leer un bloque del PDF. " + String(e),
        );
        rejectRead(failure);
        if (opened) onFailure?.(failure.message);
        void task.destroy().catch(() => {});
      });
    }
    async read(begin: number, end: number) {
      // Single-block IPC buffers can be transferred directly to PDF.js.
      const data = end - begin > block ? new Uint8Array(end - begin) : undefined;
      for (let offset = begin; offset < end && !stopped; offset += block) {
        const limit = Math.min(end, offset + block);
        const bytes = await invoke<ArrayBuffer>("book_range", {
          id,
          version: source.version,
          begin: offset,
          end: limit,
        });
        if (bytes.byteLength !== limit - offset)
          throw Error("Bloque incompleto");
        if (!data) {
          if (!stopped) this.onDataRange(begin, new Uint8Array(bytes));
          return;
        }
        data.set(new Uint8Array(bytes), offset - begin);
      }
      if (!stopped && data) this.onDataRange(begin, data);
    }
  }
  const task = loadDocument({
    canvasMaxAreaInBytes,
    range: new Reader(source.length, null, true),
    rangeChunkSize: block,
    disableStream: true,
    disableAutoFetch: true,
  });
  try {
    const doc = await Promise.race([task.promise, failed]);
    opened = true;
    return doc;
  } catch (e) {
    if (!stopped) await task.destroy().catch(() => {});
    throw e;
  }
}
