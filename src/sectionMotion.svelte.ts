// Solo se animan los cambios de navegación. El primer montaje no necesita fundido.
export function revealOnChange(readRoute: () => void, selector?: string) {
  return (container: HTMLElement) => {
    let mounted = false;
    $effect(() => {
      readRoute();
      if (!mounted) {
        mounted = true;
        return;
      }
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      if (motion.matches) return;
      const target = selector ? container.querySelector(selector) : container;
      if (!target) return;

      // La opacidad mantiene en su sitio las cabeceras fijas y las zonas de clic.
      const animation = target.animate(
        [{ opacity: 0.24 }, { opacity: 1 }],
        {
          id: "yachay-section",
          duration: 220,
          easing: "cubic-bezier(0.22, 0.75, 0.25, 1)",
        },
      );
      const cancel = () => animation.cancel();
      motion.addEventListener("change", cancel);
      return () => {
        motion.removeEventListener("change", cancel);
        cancel();
      };
    });
  };
}
