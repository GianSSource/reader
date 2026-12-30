<script module lang="ts">
  const listeners = new WeakMap<Element, (near: boolean) => void>();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting);
  }, { rootMargin: "640px 0px" });
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  let { id, lazy, children }: {
    id: number;
    lazy: boolean;
    children: Snippet<[boolean]>;
  } = $props();

  let near = $state(false), focused = $state(false);

  function watch(node: HTMLElement) {
    if (!lazy) return;
    const focus = () => focused = true;
    const blur = (event: FocusEvent) => focused = node.contains(event.relatedTarget as Node | null);
    listeners.set(node, value => near = value);
    observer.observe(node);
    node.addEventListener("focusin", focus);
    node.addEventListener("focusout", blur);
    return () => {
      observer.unobserve(node);
      listeners.delete(node);
      node.removeEventListener("focusin", focus);
      node.removeEventListener("focusout", blur);
    };
  }
</script>

<div class="card" data-book={id} {@attach watch}>
  {@render children(!lazy || near || focused)}
</div>
