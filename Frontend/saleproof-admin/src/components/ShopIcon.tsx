type Props = { name: string; icon?: string; size?: "md" | "lg" };

// Shows the shop's own icon, or the first letter of its name when it has none.
export default function ShopIcon({ name, icon, size = "md" }: Props) {
  const cls = "pop-avatar" + (icon ? " shop-icon-img" : "") + (size === "lg" ? " shop-icon-lg" : "");
  if (icon) {
    return (
      <span className={cls}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={icon} alt={name + " icon"} width={size === "lg" ? 56 : 38} height={size === "lg" ? 56 : 38} />
      </span>
    );
  }
  return (
    <span className={cls} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}