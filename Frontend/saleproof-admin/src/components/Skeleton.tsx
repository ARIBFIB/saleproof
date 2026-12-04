type Props = { width?: number | string; height?: number | string; radius?: number };

export default function Skeleton({ width = "100%", height = 16, radius = 6 }: Props) {
  return (
    <span
      aria-hidden="true"
      className="sp-skeleton"
      style={{ width, height, borderRadius: radius }}
    />
  );
}