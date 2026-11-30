from pydantic import BaseModel, Field


class LearnerAccountOut(BaseModel):
    """What staff need to write the welcome message. Demo environments only."""

    email: str
    display_name: str
    cohort_id: str
    provisional_password: str = Field(
        description="Contraseña provisional de demostración, distinta de la del personal. La plataforma no la envía.")
    created: bool = Field(description="Falso si la cuenta ya existía y seguía con la contraseña provisional")
