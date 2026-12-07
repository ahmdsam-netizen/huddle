export type PostFormat = "in-person" | "virtual" | "either";
export type PostInteractionType = "learn" | "teach" | "debate" | "ask";
export type PostStatus = "open" | "matched" | "closed";
export type RequestStatus = "pending" | "approved" | "passed";
export type MemberRole = "host" | "member";
export type MessageType = "text" | "date_proposal" | "system";
export type KnowledgeDateFormat = "in-person" | "virtual";
export type KnowledgeDateStatus = "proposed" | "confirmed" | "declined" | "cancelled";

export interface WorkItem {
  id: string;
  role: string;
  organization: string;
  period: string;
  description?: string;
}

export interface EducationItem {
  id: string;
  degree: string;
  institution: string;
  period: string;
  details?: string;
}

export type AchievementKind = "Achievement" | "Award" | "Certification" | "Project" | "Talk";

export interface AchievementItem {
  id: string;
  kind: AchievementKind;
  title: string;
  context?: string;
  year?: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  avatar_color: string;
  headline: string;
  bio: string;
  can_share: string[];
  want_to_learn: string[];
  preferred_languages: string[];
  work_experience: WorkItem[];
  education: EducationItem[];
  achievements: AchievementItem[];
  location: string;
  created_at: Date | string;
}

export interface UserSummary {
  id: number;
  name: string;
  headline: string;
  avatar_color: string;
  location?: string;
}

export interface GroupMember {
  id: number;
  name: string;
  headline: string;
  avatar_color: string;
  role: MemberRole;
}

export interface Post {
  id: number;
  author_id: number;
  title: string;
  description: string;
  tags: string[];
  format: PostFormat;
  interaction_type: PostInteractionType;
  location_or_link: string;
  availability: string;
  max_members: number;
  status: PostStatus;
  created_at: Date | string;
}

export interface DateProposalMetadata {
  date_id?: number;
  scheduled_at?: string;
  format?: KnowledgeDateFormat;
  place_or_link?: string;
  notes?: string;
  status?: KnowledgeDateStatus;
  proposer_name?: string;
  event?: string;
  joined_user_id?: number;
  joined_user_name?: string;
}

export interface Message {
  id: number;
  conversation_id: number;
  sender_id: number | null;
  sender: {
    id: number;
    name: string;
    avatar_color: string;
  } | null;
  content: string;
  type: MessageType;
  metadata: DateProposalMetadata;
  created_at: Date | string;
}

export interface KnowledgeDate {
  id: number;
  conversation_id: number;
  post_id: number;
  proposer_id: number;
  scheduled_at: string;
  format: KnowledgeDateFormat;
  place_or_link: string;
  notes: string;
  status: KnowledgeDateStatus;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface HuddleFeedback {
  id: number;
  recipient_id: number;
  reviewer_id: number;
  post_id: number | null;
  post_title: string | null;
  rating: number;
  highlight_tag: string;
  comment: string;
  created_at: Date | string;
  reviewer: {
    id: number;
    name: string;
    headline: string;
    avatar_color: string;
  };
}

declare global {
  namespace Express {
    interface Request {
      user?: User | null;
    }
  }
}
