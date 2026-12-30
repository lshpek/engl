from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    db: str
    wal_enabled: bool
    foreign_keys_enabled: bool
