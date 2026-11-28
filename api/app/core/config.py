from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Runtime configuration. Every value can be overridden with a GISTAR_* environment variable."""

    # hide_input_in_errors: a rejected secret must not be echoed in startup errors or logs.
    model_config = SettingsConfigDict(
        env_prefix="GISTAR_", env_file=".env", extra="ignore", hide_input_in_errors=True
    )

    environment: Literal["local", "staging", "production"] = "production"
    database_url: str = "postgresql+psycopg://gistar:gistar@localhost:5432/gistar"
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:8443", "http://localhost:3000"]
    session_ttl_hours: int = Field(default=8, ge=1, le=24)
    # Login brute-force protection: failed attempts per account inside the window before 429 (4x that per client).
    login_max_failures: int = Field(default=5, ge=1, le=100)
    login_window_minutes: int = Field(default=15, ge=1, le=1440)
    # Proxies in front of the API that append to X-Forwarded-For (Render: 1). 0 = use the TCP peer, ignore the header.
    trusted_proxy_hops: int = Field(default=0, ge=0, le=5)
    # Synthetic demo accounts only. Never reuse for real people.
    demo_password: str = "gistar-demo-2026"
    # scrypt cost; tests lower it to keep the suite fast.
    scrypt_n: int = 2**14
    # Single source of synthetic data, shared with the web prototype.
    seed_path: str = str(REPO_ROOT / "src" / "gistar" / "seed.json")
    # Synthetic course documents for the RAG knowledge ingest (KAN-130): corpus.json plus one Markdown file per document.
    corpus_path: str = str(REPO_ROOT / "evals" / "rag" / "corpus")
    # RAG embeddings (KAN-130 part B). Off by default, so tests and CI never call the network.
    rag_embed: bool = False
    # Optional anonymous GitHub lookup. The learner must explicitly request it.
    portfolio_github_lookup: bool = False
    # Read from GEMINI_API_KEY (no GISTAR_ prefix), the name used across the project. Never printed or logged.
    gemini_api_key: SecretStr | None = Field(default=None, validation_alias="GEMINI_API_KEY")
    # Zoom integration is opt-in; credentials remain server-side.
    zoom_enabled: bool = False
    zoom_account_id: SecretStr | None = None
    zoom_client_id: SecretStr | None = None
    zoom_client_secret: SecretStr | None = None
    zoom_webhook_secret: SecretStr | None = None
    # Provisioning is separately opt-in; never accept arbitrary hosts from HTTP clients.
    zoom_provisioning_enabled: bool = False
    zoom_host_id: str | None = None
    zoom_institutional_profile_id: str | None = None
    # Aggregates for coordination are suppressed below these sizes.
    min_group_size: int = 5
    min_cell_size: int = 3

    @model_validator(mode="after")
    def require_deployment_secrets(self) -> "Settings":
        if self.environment != "local":
            if self.demo_password == "gistar-demo-2026" or len(self.demo_password) < 20:
                raise ValueError("GISTAR_DEMO_PASSWORD must be a unique value of at least 20 characters outside local development")
            if self.database_url == "postgresql+psycopg://gistar:gistar@localhost:5432/gistar":
                raise ValueError("GISTAR_DATABASE_URL must be configured outside local development")
        if self.zoom_enabled and not all(
            value and value.get_secret_value().strip()
            for value in (self.zoom_account_id, self.zoom_client_id,
                          self.zoom_client_secret, self.zoom_webhook_secret)
        ):
            raise ValueError("Zoom credentials must be configured when Zoom is enabled")
        if self.zoom_provisioning_enabled and (
            not self.zoom_enabled or not self.zoom_host_id
            or not self.zoom_host_id.strip() or self.zoom_host_id.strip().lower() == "me" or "@" in self.zoom_host_id
        ):
            raise ValueError("Zoom provisioning requires an explicit configured host")
        for value in (self.zoom_host_id, self.zoom_institutional_profile_id):
            if value is not None and (
                not value.strip() or len(value) > 255
                or any(ord(char) < 32 or ord(char) == 127 for char in value)
            ):
                raise ValueError("Invalid Zoom institutional configuration")
        return self


settings = Settings()
