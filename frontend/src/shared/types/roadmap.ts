export type RoadmapLevel = "A0" | "A1" | "A2" | "B1" | "B2";
export type StrandId = "input" | "output" | "form" | "fluency";

export interface FreeAnchor {
  provider: string;
  title: string;
  url: string;
  role: string;
}

export interface StrandAllocation {
  id: StrandId;
  label: string;
  share_pct: number;
  minutes_per_day: number;
  app_activity: string;
}

export interface RoadmapPhase {
  level: RoadmapLevel;
  title: string;
  day_start: number;
  day_end: number;
  days_count: number;
  daily_minutes: number;
  estimated_hours: number;
  grammar_syllabus: string[];
  free_anchors: FreeAnchor[];
  milestone_ru: string;
}

export interface DailyTemplateBlock {
  order: number;
  minutes: number;
  strand: StrandId;
  title: string;
  detail: string;
}

export interface RoadmapWeek {
  week: number;
  day_start: number;
  day_end: number;
  level: RoadmapLevel;
  focus_strand: string;
  goal_ru: string;
}

export interface Roadmap365 {
  version: string;
  total_days: number;
  estimated_hours_range: string;
  daily_minutes_range: string;
  strands: StrandAllocation[];
  daily_template: DailyTemplateBlock[];
  phases: RoadmapPhase[];
  weeks?: RoadmapWeek[];
}
