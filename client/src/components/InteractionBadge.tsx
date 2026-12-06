import { BookOpen, HelpCircle, Lightbulb, Scale, type LucideIcon } from "lucide-react";
import type { PostInteractionType } from "../types";

export interface InteractionMeta {
  value: PostInteractionType;
  label: string;
  shortHint: string;
  titlePlaceholder: string;
  descriptionLabel: string;
  descriptionPlaceholder: string;
  feedPrompt: string;
  icon: LucideIcon;
  badgeClassName: string;
}

export const INTERACTION_OPTIONS: InteractionMeta[] = [
  {
    value: "learn",
    label: "To Learn",
    shortHint: "Explore a topic alongside curious peers",
    titlePlaceholder: "e.g. Learning Rust Lifetimes & Ownership Together",
    descriptionLabel: "What do you want to learn?",
    descriptionPlaceholder:
      "Share what you're curious to understand, where you're starting from, and who you'd enjoy learning alongside...",
    feedPrompt: "Curious to learn together? Send a quick note to join.",
    icon: BookOpen,
    badgeClassName:
      "bg-[#EFF2FA] text-[#3B4E7A] border-[#D3DCF0] dark:bg-[#1E2538] dark:text-[#A3B8E8] dark:border-[#2F3B59]",
  },
  {
    value: "teach",
    label: "To Teach",
    shortHint: "Walk others through a skill or playbook",
    titlePlaceholder: "e.g. Walkthrough: Designing Resilient Rate Limiters",
    descriptionLabel: "What will you share or teach?",
    descriptionPlaceholder:
      "Outline what you'll walk through, who will get the most out of it, and what folks can bring to try...",
    feedPrompt: "Want in on this walkthrough? Send a quick note to join.",
    icon: Lightbulb,
    badgeClassName:
      "bg-[#FEF6E6] text-[#9A6715] border-[#F5DFAF] dark:bg-[#332714] dark:text-[#F0C06D] dark:border-[#523E1E]",
  },
  {
    value: "debate",
    label: "To Debate",
    shortHint: "Compare viewpoints & stress-test ideas",
    titlePlaceholder: "e.g. Monoliths vs. Microservices for Small Product Teams",
    descriptionLabel: "What are we debating?",
    descriptionPlaceholder:
      "Frame the core tension, your current perspective, and the counter-arguments you want challenged over a thoughtful discussion...",
    feedPrompt: "Have a take to bring to the table? Send a quick note to join.",
    icon: Scale,
    badgeClassName:
      "bg-[#F7EEF4] text-[#7A3E63] border-[#E8D0DF] dark:bg-[#321E2B] dark:text-[#E2A8CB] dark:border-[#4F3044]",
  },
  {
    value: "ask",
    label: "To Ask",
    shortHint: "Bring a question or challenge to unpack",
    titlePlaceholder: "e.g. How Do You Structure Evals for Multi-Step AI Agents?",
    descriptionLabel: "What question are you bringing?",
    descriptionPlaceholder:
      "Share the problem you're wrestling with, what you've already tried, and the kind of feedback you're looking for...",
    feedPrompt: "Got insights or a fresh angle? Send a quick note to join.",
    icon: HelpCircle,
    badgeClassName:
      "bg-[#EEF5F7] text-[#2B5C6B] border-[#CBE0E6] dark:bg-[#192D33] dark:text-[#86C5D6] dark:border-[#294750]",
  },
];

export const INTERACTION_META: Record<PostInteractionType, InteractionMeta> =
  INTERACTION_OPTIONS.reduce(
    (acc, item) => {
      acc[item.value] = item;
      return acc;
    },
    {} as Record<PostInteractionType, InteractionMeta>
  );

export default function InteractionBadge({
  type = "learn",
}: {
  type?: PostInteractionType;
}) {
  const meta = INTERACTION_META[type] || INTERACTION_META.learn;
  const Icon = meta.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap shrink-0 ${meta.badgeClassName}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      {meta.label}
    </span>
  );
}
