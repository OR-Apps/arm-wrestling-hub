// Public profile identifiers deliberately differ from account IDs and event participant IDs.
export const socialPlatforms = [
  "facebook",
  "instagram",
  "youtube",
  "tiktok",
  "x",
  "twitch",
  "threads",
  "snapchat",
  "linkedin",
  "website",
] as const;
export type SocialPlatform = (typeof socialPlatforms)[number];
export const socialLabels: Record<SocialPlatform, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
  x: "X",
  twitch: "Twitch",
  threads: "Threads",
  snapchat: "Snapchat",
  linkedin: "LinkedIn",
  website: "Website",
};
export type PullerProfile = {
  id: string;
  display_name: string;
  nickname: string;
  state: string;
  country: string;
  bio: string;
  socials: Partial<Record<SocialPlatform, string>>;
  listed: boolean;
  accepts_challenges: boolean;
  revision: number;
  has_photo: boolean;
};
export type PullerTournament = {
  id: string;
  name: string;
  starts_at: string;
  time_zone: string;
  status: string;
  divisions: {
    name: string;
    arm: string;
    status: string;
    place: string | null;
  }[];
};
export type Challenge = {
  id: string;
  arm: string;
  message?: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
  revision: number;
  created_at: string;
  updated_at: string;
  challenger_id: string;
  recipient_id: string;
  challenger: PullerProfile | null;
  recipient: PullerProfile | null;
};
export type Affiliation = {
  id: string;
  profile_id: string;
  organization_id: string;
  status: string;
  revision: number;
  name: string;
  slug: string;
  puller_name: string;
  can_manage: boolean;
  own: boolean;
};
export type ProfileActivity = {
  tournaments: PullerTournament[];
  challenges: Challenge[];
  promoters: { name: string; slug: string }[];
};
