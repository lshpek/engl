export type GoalType = 'mass' | 'strength' | 'recomp' | 'cut';
export type GenderType = 'male' | 'female';
export type SetStatus = 'W' | 'normal' | 'F' | 'drop';
export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'legs' | 'abs' | 'cardio';

export interface BodyWeightEntry {
  date: string;
  weight: number;
  phase?: string;
}

export interface BodyMeasurementsEntry {
  date: string;
  chest?: number;
  waist?: number;
  biceps?: number;
  thigh?: number;
  shoulders?: number;
  forearm?: number;
  calf?: number;
  neck?: number;
  hips?: number;
}

export interface ProgressPhotoEntry {
  id: string;
  date: string;
  weight: number;
  note: string;
  dataUri: string;
}

export interface FoodCatalogItem {
  id: string;
  name: string;
  category: 'protein' | 'carbs' | 'fats' | 'dairy' | 'shake' | 'vegetables' | 'fruit' | 'other';
  kcalPer100g: number;
  proteinPer100g: number;
  fatsPer100g: number;
  carbsPer100g: number;
  sugarPer100g?: number;
  fiberPer100g?: number;
  saltPer100g?: number;
  fatPercent?: number;
  brand?: string;
  notes?: string;
  createdAt?: string;
  defaultGrams?: number;
  /** Preset single-piece portions (e.g. egg size categories); grams refer to edible weight. */
  portionOptions?: { id: string; label: string; grams: number; hint?: string }[];
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';


export interface LoggedFoodEntry {
  id: string;
  date: string;
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  fats: number;
  carbs: number;
  meal?: MealType;
  foodId?: string;
  kcalPer100g?: number;
  proteinPer100g?: number;
  fatsPer100g?: number;
  carbsPer100g?: number;
  sugarPer100g?: number;
  fiberPer100g?: number;
  saltPer100g?: number;
  sugar?: number;
  fiber?: number;
  salt?: number;
}

export interface UserPreferences {
  showWarmupBuilder: boolean;
  showProgressionHints: boolean;
  showPlateauWarnings: boolean;
  showRirSelector: boolean;
  autoStartRestTimer: boolean;
  soundEnabled: boolean;
  workoutRemindersEnabled?: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  gender: GenderType;
  age: number;
  weight: number;
  height: number;
  goal: GoalType;
  weightHistory: BodyWeightEntry[];
  measurementsHistory?: BodyMeasurementsEntry[];
  progressPhotos?: ProgressPhotoEntry[];
  foodLogs?: LoggedFoodEntry[];
  customFoods?: FoodCatalogItem[];
  pinnedExerciseNotes?: Record<string, string>;
  preferences?: UserPreferences;
  cardioEnabled?: boolean;
  createdAt: string;
}

export interface ExerciseTemplate {
  id: string;
  name: string;
  muscleGroup?: MuscleGroup;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  supersetGroup?: string;
  notes?: string;
  isCardio?: boolean;
  defaultWeight?: string;
  defaultReps?: string;
  baselineReps?: string;
  weightLabel?: string;
  usesBodyweight?: boolean;
}

export interface WorkoutDayTemplate {
  id: string;
  title: string;
  subtitle?: string;
  exercises: ExerciseTemplate[];
}

export interface ProgramTemplate {
  id: string;
  name: string;
  description: string;
  isDefault?: boolean;
  days: WorkoutDayTemplate[];
}

export interface PerformedSet {
  id: string;
  setNumber: number;
  status: SetStatus;
  weight: string;
  reps: string;
  rir?: number;
  completed: boolean;
  prevWeight?: string;
  prevReps?: string;
  setDurationSeconds?: number;
  actualRestSeconds?: number;
}

export interface PerformedExercise {
  exerciseId: string;
  name: string;
  muscleGroup?: MuscleGroup;
  targetReps: string;
  restSeconds: number;
  supersetGroup?: string;
  note?: string;
  isCardio?: boolean;
  exerciseCompleted?: boolean;
  usesBodyweight?: boolean;
  bodyWeightAtSession?: number;
  weightLabel?: string;
  sets: PerformedSet[];
}

export interface WorkoutSessionLog {
  id: string;
  profileId: string;
  programId: string;
  dayId: string;
  dayTitle: string;
  startedAt: string;
  finishedAt: string;
  durationSeconds: number;
  totalVolume: number;
  exercises: PerformedExercise[];
}

export interface ActiveWorkoutDraft {
  profileId: string;
  programId: string;
  dayId: string;
  dayTitle: string;
  startedAt: string;
  elapsedSeconds: number;
  exercises: PerformedExercise[];
}

export interface GoogleAccountSession {
  email: string;
  displayName: string;
  googleId: string;
  authType?: 'google' | 'local';
  signedInAt: string;
}

export interface AppDatabase {
  googleAccount: GoogleAccountSession | null;
  activeProfileId: string | null;
  profiles: UserProfile[];
  programs: ProgramTemplate[];
  sessions: WorkoutSessionLog[];
  activeDraft?: ActiveWorkoutDraft | null;
  personalizationVersion?: number;
}
