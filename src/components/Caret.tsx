// The app's signature: where the words land
export default function Caret({ blink = true }: { blink?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`ms-[3px] inline-block h-[1.05em] w-[2px] translate-y-[0.18em] rounded-full bg-amber ${blink ? 'animate-caret' : ''}`}
    />
  );
}
