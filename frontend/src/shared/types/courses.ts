export type CourseLevel = "A0" | "A1" | "A2" | "B1" | "B2" | "C1";
export type CourseFocus =
  | "pronunciation"
  | "listening"
  | "vocabulary"
  | "grammar"
  | "speaking"
  | "writing";
export type StageState = "passed" | "current" | "next";

export interface CourseGoal {
  target_level: CourseLevel;
  title: string;
  summary: string;
  descriptor: string;
  hours_note: string;
}

export interface CourseUnit {
  id: number;
  order_idx: number;
  cefr_level: string;
  slug: string;
  title: string;
  grammar_topic: string;
}

export interface CoursePlanStep {
  when: string;
  minutes: number;
  title: string;
  detail: string;
  kind: string;
}

export interface StageCourse {
  provider_id: string;
  provider_name: string;
  module_title: string;
  url: string;
  when: string;
  why: string;
}

export interface CourseStage {
  level: CourseLevel;
  name: string;
  tagline: string;
  can_do: string[];
  hours: string;
  checkpoint: string[];
  units: CourseUnit[];
  courses: StageCourse[];
  plan: CoursePlanStep[];
  state: StageState;
}

export interface CourseModule {
  id: string;
  title: string;
  level: string;
  url: string;
  format: string;
  summary: string;
  core: boolean;
}

export interface CourseProvider {
  id: string;
  name: string;
  kind: string;
  url: string;
  tagline: string;
  description: string;
  levels: CourseLevel[];
  accent: string;
  price: string;
  best_for: string;
  note: string;
  modules: CourseModule[];
}

export interface CourseMethod {
  id: string;
  title: string;
  summary: string;
  body: string;
  app: string;
  source: string;
  source_url: string;
}

export interface CourseStrand {
  id: string;
  title: string;
  share: string;
  description: string;
  app: string;
}

export interface CourseVideo {
  id: string;
  youtube_id: string;
  title: string;
  channel: string;
  provider_id: string;
  provider_name: string;
  levels: CourseLevel[];
  focus: CourseFocus;
  duration: string;
  accent: string;
  description: string;
  task: string;
  embed_url: string;
  watch_url: string;
  watched: boolean;
}

export interface CourseRecommendation {
  video: CourseVideo;
  reason: string;
}

export interface CourseStats {
  units_total: number;
  lexicon_total: number;
  providers_total: number;
  videos_total: number;
  videos_watched: number;
}

export interface CourseSource {
  title: string;
  url: string;
  note: string;
}

export interface CourseOverview {
  version: string;
  verified_on: string;
  target_level: CourseLevel;
  current_level: CourseLevel;
  active_unit: CourseUnit | null;
  goal: CourseGoal;
  stages: CourseStage[];
  providers: CourseProvider[];
  videos: CourseVideo[];
  recommendations: CourseRecommendation[];
  methods: CourseMethod[];
  strands: CourseStrand[];
  stats: CourseStats;
  sources: CourseSource[];
}

export interface MarkWatchedResponse {
  video_id: string;
  watched: boolean;
  watched_count: number;
}
