import type { OwnProfile, S } from "./api/types";

/** PUT /me/profile replaces the profile, so every save sends the whole thing. */
export function toProfileUpdate(profile: OwnProfile, patch: Partial<S["ProfileUpdate"]> = {}): S["ProfileUpdate"] {
  return {
    display_name: profile.display_name,
    stage: profile.stage,
    looking_for: profile.looking_for,
    interests: profile.interests,
    challenges: profile.challenges,
    industry: profile.industry,
    summary: profile.summary,
    area: profile.area,
    meeting_mode: profile.meeting_mode,
    time_windows: profile.time_windows,
    faith_context: profile.faith_context,
    faith_matching_opt_in: profile.faith_matching_opt_in,
    contact: profile.contact,
    visibility: profile.visibility,
    ...patch,
  };
}

export const overLimit = (text: string | null | undefined, max: number) =>
  (text?.length ?? 0) > max ? `Keep it under ${max.toLocaleString("en")} characters: ${text!.length.toLocaleString("en")} now.` : undefined;
