import { suggest, type Passage } from "./similarity";
self.onmessage = (e: MessageEvent<Passage[]>) =>
  self.postMessage(suggest(e.data));
