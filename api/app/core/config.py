import re
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class EmailNotificationPolicy(BaseModel):
    topics: dict[str, str] = Field(min_length=1)
    sender_daily_limit: int = Field(gt=0)
    enrollment_daily_limit: int = Field(gt=0)
    max_advance_minutes: int = Field(ge=0, le=525600)
    past_tolerance_seconds: int = Field(ge=0, le=86400)

    @model_validator(mode="after")
    def validate_topics(self) -> "EmailNotificationPolicy":
        for code, label in self.topics.items():
            if not re.fullmatch(r"[a-z0-9_]{1,40}", code):
                raise ValueError("Invalid notification topic code")
            if not label.strip() or len(label) > 120 or any(ord(char) < 32 for char in label):
                raise ValueError("Invalid notification topic label")
        return self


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
    # KAN-79: teacher, competency tree and one activity for the cohort the demo admits into. Ignored in production.
    demo_chain: bool = False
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
    # Institutional email is opt-in; SMTP is the initial transport.
    email_enabled: bool = False
    email_delivery_enabled: bool = False
    email_notification_policy: EmailNotificationPolicy | None = None
    email_smtp_host: str | None = None
    email_smtp_port: int = Field(default=587, ge=1, le=65535)
    email_smtp_security: Literal["starttls", "tls"] = "starttls"
    email_smtp_username: SecretStr | None = None
    email_smtp_password: SecretStr | None = None
    email_from_address: str | None = None
    email_timeout_seconds: int = Field(default=15, ge=1, le=60)

    # Assistant answers written by an LLM from the retrieved passages only (KAN-63). Off by default, so tests and CI
    # never call the network; without it, or when the provider fails, the assistant answers extractively as before.
    llm_enabled: bool = False
    llm_model: str = Field(default="gemini-3.5-flash-lite", pattern=r"^[a-z0-9][a-z0-9.\-]{1,62}$")
    llm_timeout_seconds: float = Field(default=12.0, gt=0, le=60)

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
    def require_email_configuration(self) -> "Settings":
        if self.email_delivery_enabled:
            if not self.email_enabled or self.environment != "local" or self.email_smtp_host not in {"localhost", "127.0.0.1", "::1"}:
                raise ValueError("Email delivery is limited to a local SMTP test sink")
            if not self.email_from_address or not self.email_from_address.strip():
                raise ValueError("Email requires a sender address")
            if any(c in self.email_from_address for c in "\r\n"):
                raise ValueError("Invalid email sender address")
            if not all(value and value.get_secret_value().strip()
                       for value in (self.email_smtp_username, self.email_smtp_password)):
                raise ValueError("Email requires SMTP credentials")
        return self

    # Demo only: demo staff accounts may continue as another synthetic account. Ignored in production.
    demo_role_switch: bool = False
    # KAN-49: provisional password of demo learner accounts created from a dossier. Empty = the feature is off.
    demo_learner_password: str = ""

    @model_validator(mode="after")
    def keep_learner_password_apart(self) -> "Settings":
        # Staff accounts share demo_password: handing that one to a learner would hand them administration.
        if self.demo_learner_password:
            if len(self.demo_learner_password) < 12 or self.demo_learner_password == self.demo_password:
                raise ValueError("GISTAR_DEMO_LEARNER_PASSWORD needs 12+ characters and must differ from GISTAR_DEMO_PASSWORD")
            published_default = type(self).model_fields["demo_password"].default
            if self.environment != "local" and (len(self.demo_learner_password) < 20
                                                or self.demo_learner_password == published_default):
                raise ValueError("GISTAR_DEMO_LEARNER_PASSWORD must be a unique value of at least 20 characters outside local development")
        return self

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
