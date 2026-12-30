export interface PushPublicKeyResponse {
  vapid_public_key: string;
  configured: boolean;
  subscribed: boolean;
}

export interface PushStatusResponse {
  subscribed: boolean;
}

export interface MiniModeResponse {
  is_mini_mode: boolean;
  due_limit: number;
  streak_days: number;
}

export interface FluencyCompleteRequest {
  unit_id: number | null;
  rounds_completed: number;
  duration_sec: number;
}

export interface FluencyCompleteResponse {
  completed: boolean;
  minutes_spent_today: number;
  streak_days: number;
}
