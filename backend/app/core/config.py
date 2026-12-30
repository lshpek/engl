from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Bringl"
    app_env: str = "development"
    app_host: str = "127.0.0.1"
    app_port: int = 8001
    debug: bool = False
    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )

    database_url: str = "sqlite+aiosqlite:///./data/app.db"
    data_dir: Path = Field(default_factory=lambda: Path("data"))
    media_dir: Path = Field(default_factory=lambda: Path("data/media/audio"))

    # --- Unified AI Router (PlusVibeAPI / OpenAI-compatible) ---
    llm_primary_provider: str = "openai_compat"
    openai_compat_base_url: str = "https://plusvibeapi.ru/v1"
    openai_compat_api_key: str = ""

    # DeepSeek V4 Flash (free tier): dialogue, rewrites and batch content.
    # GPT-6 Luna: paid fallback; the most expensive model used anywhere.
    model_sparring: str = "deepseek-v4-flash-0731:free"
    model_sparring_fallback: str = "gpt-6-luna"
    model_leech: str = "deepseek-v4-flash-0731:free"
    model_batch_lexicon: str = "deepseek-v4-flash-0731:free"
    model_batch_units: str = "deepseek-v4-flash-0731:free"

    # DeepSeek's free tier otherwise spends the whole output budget on hidden
    # reasoning. Only models listed here receive this override; the GPT-6 Luna
    # fallback keeps the provider's default reasoning mode.
    ai_reasoning_effort: str = "none"
    ai_reasoning_effort_models: str = "deepseek-v4-flash-0731:free"

    ai_request_timeout_sec: float = 12.0
    ai_connect_timeout_sec: float = 4.0

    # --- Speech (STT / TTS) ---
    stt_provider: str = "openai_compat"
    stt_model: str = "whisper-large-v3-turbo"
    groq_api_key: str = ""
    groq_stt_base_url: str = "https://api.groq.com/openai/v1"

    tts_primary: str = "edge"
    tts_fallback_provider: str = "openai_compat"
    tts_fallback_model: str = "gpt-4o-mini-tts"
    tts_fallback_voice: str = "alloy"
    azure_tts_voice: str = "en-US-JennyNeural"
    ffmpeg_bin: str = "ffmpeg"

    # Optional legacy / push keys
    gemini_api_key: str = ""
    azure_speech_key: str = ""
    azure_speech_region: str = "westeurope"
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@bringl.local"
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    telegram_auth_max_age_sec: int = 86400
    require_telegram_auth: bool = False

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_cors_origins(cls, value: object) -> object:
        """Accept both JSON list and comma-separated CORS origins."""
        if isinstance(value, str) and not value.lstrip().startswith("["):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    def ensure_data_dir(self) -> None:
        """Ensure SQLite data directory and audio media directory exist."""
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.media_dir.mkdir(parents=True, exist_ok=True)
        raw = self.database_url.strip()
        for prefix in ("sqlite+aiosqlite:///", "sqlite:///"):
            if raw.startswith(prefix):
                path_part = raw[len(prefix) :].split("?", 1)[0]
                if path_part and path_part != ":memory:":
                    Path(path_part).parent.mkdir(parents=True, exist_ok=True)
                break


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
