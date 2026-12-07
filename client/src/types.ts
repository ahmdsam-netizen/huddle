export type PostFormat = "in-person" | "virtual" | "either";
export type PostInteractionType = "learn" | "teach" | "debate" | "ask";
export type HuddleInterestPreference = "interesting" | "not_interesting";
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
  preferred_languages?: string[];
  work_experience: WorkItem[];
  education: EducationItem[];
  achievements: AchievementItem[];
  location: string;
  created_at: string;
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
  headline?: string;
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
  created_at: string;
}

export interface FeedPost extends Post {
  author: UserSummary;
  group_conversation_id: number | null;
  request_count: number;
  approved_count: number;
  pending_count?: number;
  my_interest?: HuddleInterestPreference | null;
  my_request: {
    id: number;
    status: RequestStatus;
    note: string;
    conversation_id: number | null;
  } | null;
}

export interface IncomingRequest {
  id: number;
  post_id: number;
  note: string;
  status: RequestStatus;
  created_at: string;
  conversation_id: number | null;
  date_status: KnowledgeDateStatus | null;
  date_scheduled_at: string | null;
  requester: {
    id: number;
    name: string;
    headline: string;
    bio: string;
    avatar_color: string;
    location: string;
    can_share: string[];
    want_to_learn: string[];
  };
}

export interface MyPost extends Post {
  group_conversation_id: number | null;
  date_status: KnowledgeDateStatus | null;
  date_scheduled_at: string | null;
  requests: IncomingRequest[];
}

export interface OutgoingRequest {
  id: number;
  post_id: number;
  note: string;
  status: RequestStatus;
  created_at: string;
  conversation_id: number | null;
  group_member_count: number;
  date_status: KnowledgeDateStatus | null;
  date_scheduled_at: string | null;
  post: {
    id: number;
    title: string;
    description: string;
    tags: string[];
    format: PostFormat;
    interaction_type?: PostInteractionType;
    location_or_link: string;
    availability: string;
    status: PostStatus;
  };
  host: UserSummary;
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

export interface DateVoteSummary {
  up_count: number;
  down_count: number;
  my_vote: "up" | "down" | null;
  voters: Array<{
    id: number;
    name: string;
    vote: "up" | "down";
  }>;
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
  created_at: string;
}

export interface KnowledgeDate {
  id: number;
  conversation_id: number;
  post_id: number;
  proposer_id: number;
  proposer_name?: string;
  scheduled_at: string;
  format: KnowledgeDateFormat;
  place_or_link: string;
  notes: string;
  status: KnowledgeDateStatus;
  created_at: string;
  updated_at: string;
  votes?: DateVoteSummary;
}

export interface ConversationSummary {
  id: number;
  post_id: number;
  role: MemberRole;
  created_at: string;
  post: {
    id: number;
    title: string;
    format: PostFormat;
    tags: string[];
    availability?: string;
  };
  members: GroupMember[];
  member_count: number;
  last_message: string;
  last_message_sender_name: string | null;
  last_message_type: MessageType;
  last_message_at: string;
  unseen_count: number;
  has_unseen: boolean;
  active_date: {
    id: number;
    status: KnowledgeDateStatus;
    scheduled_at: string;
    format: KnowledgeDateFormat;
    place_or_link: string;
  } | null;
}

export interface ConversationDetail {
  id: number;
  post_id: number;
  role: MemberRole;
  post: {
    id: number;
    title: string;
    description: string;
    format: PostFormat;
    tags: string[];
    location_or_link: string;
    availability: string;
    max_members?: number;
  };
  members: GroupMember[];
}

export interface KnowledgeDateSummary extends KnowledgeDate {
  post_title: string;
  members: GroupMember[];
}

export interface ProfileHostedPost extends Post {
  participant_count: number;
  date_status: KnowledgeDateStatus | null;
  conversation_id: number | null;
}

export interface ProfileParticipatedPost extends Post {
  participant_count: number;
  date_status: KnowledgeDateStatus | null;
  conversation_id: number;
  host: UserSummary;
}

export interface FeedbackItem {
  id: number;
  recipient_id: number;
  reviewer_id: number;
  post_id: number | null;
  post_title: string | null;
  rating: number;
  highlight_tag: string;
  comment: string;
  created_at: string;
  reviewer: {
    id: number;
    name: string;
    headline: string;
    avatar_color: string;
  };
}

export interface ProfileStats {
  confirmed_dates: number;
  total_posts: number;
  open_posts: number;
  participated_count: number;
  avg_rating: number | null;
  feedback_count: number;
}

export interface MarkedHuddleInterest {
  post_id: number;
  preference: HuddleInterestPreference;
  marked_at: string;
  post: {
    id: number;
    title: string;
    description: string;
    format: PostFormat;
    interaction_type: PostInteractionType;
    tags: string[];
    status: PostStatus;
    created_at: string;
    author: {
      id: number;
      name: string;
      avatar_color: string;
      headline: string;
    };
  };
}
