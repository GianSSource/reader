import { easing, sectionFrames, uiMotion } from "./uiMotion";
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
      const settings = uiMotion.sections;
      if (motion.matches || settings.effect === "none") return;
      const target = selector ? container.querySelector(selector) : container;
      if (!target) return;

      // La opacidad mantiene en su sitio las cabeceras fijas y las zonas de clic.
      const animation = target.animate(
        sectionFrames(settings),
        {
          id: "yachay-section",
          duration: 220 / settings.speed,
          easing,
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
