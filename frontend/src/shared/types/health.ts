export interface HealthResponse {
  status: string;
  db: string;
  wal_enabled: boolean;
  foreign_keys_enabled: boolean;
}
