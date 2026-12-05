export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

interface AvatarProps {
  name?: string;
  color?: string;
  size?: AvatarSize;
  className?: string;
}

export default function Avatar({
  name = "?",
  color = "#C85A3A",
  size = "md",
  className = "",
}: AvatarProps) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  const sizeMap: Record<AvatarSize, string> = {
    xs: "w-7 h-7 text-xs",
    sm: "w-8 h-8 text-xs",
    md: "w-10 h-10 text-sm",
    lg: "w-14 h-14 text-lg",
    xl: "w-20 h-20 text-2xl",
  };

  return (
    <div
      className={`${sizeMap[size]} rounded-full flex items-center justify-center font-semibold text-white shrink-0 shadow-xs select-none ${className}`}
      style={{ backgroundColor: color || "#C85A3A" }}
      title={name}
    >
      {initials || "?"}
    </div>
  );
}
