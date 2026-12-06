import { Coffee, Globe, Sparkles, type LucideIcon } from "lucide-react";
import type { PostFormat } from "../types";

const FORMAT_META: Record<
  PostFormat,
  { label: string; icon: LucideIcon; className: string }
> = {
  virtual: {
    label: "Virtual",
    icon: Globe,
    className:
      "bg-[#EBF3F1] text-[#2F5D50] border-[#CFE3DD] dark:bg-[#1B2E29] dark:text-[#82C9B4] dark:border-[#2C4A42]",
  },
  "in-person": {
    label: "In-Person",
    icon: Coffee,
    className:
      "bg-[#FDF1EC] text-[#B34B2D] border-[#F6D6C9] dark:bg-[#3A231C] dark:text-[#F2A88F] dark:border-[#5C3529]",
  },
  either: {
    label: "Virtual or Coffee",
    icon: Sparkles,
    className:
      "bg-[#F5F1EA] text-[#5B5246] border-[#E4DDD0] dark:bg-[#26221E] dark:text-[#D4CBC0] dark:border-[#3A332C]",
  },
};

export default function FormatBadge({ format = "either" }: { format?: PostFormat }) {
  const meta = FORMAT_META[format] || FORMAT_META.either;
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap shrink-0 ${meta.className}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      {meta.label}
    </span>
  );
}
