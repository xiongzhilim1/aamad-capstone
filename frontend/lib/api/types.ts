import type { components } from "./schema";

/** Schema types by their OpenAPI name: `S["PersonCard"]`. Generated from backend/openapi.json. */
export type S = components["schemas"];

export type Stage = S["Stage"];
export type Visibility = S["Visibility"];
export type ProfileField = S["ProfileField"];
export type PersonCard = S["PersonCard"];
export type CircleCard = S["CircleCard"];
export type CircleDetail = S["CircleDetail"];
export type EventCard = S["EventCard"];
export type EventDetail = S["EventDetail"];
export type OwnProfile = S["OwnProfile"];
export type Vocabulary = S["Vocabulary"];
export type Connection = S["Connection"];
export type CatchUp = S["CatchUp"];
export type JournalPage = S["JournalPage"];
export type JournalNote = S["JournalNote"];
export type JournalItem = S["JournalItem"];
export type PastConnection = S["PastConnection"];
export type SessionState = S["SessionState"];
export type CurrentUser = S["CurrentUser"];
export type AiFallback = S["AiFallback"];
export type SuggestionItem = S["SuggestionItem"];
export type TagValue = S["Interest"] | S["Challenge"];
