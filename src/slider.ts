export function rangeFill(value: number) {
  return (input: HTMLInputElement) => {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const fraction = max > min ? (value - min) / (max - min) : 0;
    input.style.setProperty(
      "--fraction",
      String(Math.min(1, Math.max(0, fraction))),
    );
  };
}
