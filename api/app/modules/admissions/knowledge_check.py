"""Short knowledge check for the course an applicant chooses (KAN-42).

The result gives the selection team one more input about the starting level. It never excludes anyone, never
changes the stage and never ranks applications: a person always decides (EU AI Act guardrail of the project).

The questions below are a STARTER EXAMPLE written for the demo. The teaching team replaces them; a new set gets a
new `bank_id`, so results stored with an earlier set keep their meaning. Correct answers never leave the server.
"""

from dataclasses import dataclass

from app.core.errors import UserFacingError

DONT_KNOW = "no_lo_se"
DONT_KNOW_TEXT = "Todavía no lo sé"


@dataclass(frozen=True)
class Question:
    id: str
    text: str
    options: tuple[tuple[str, str], ...]  # (option id, text); the "don't know" option is added for every question
    answer: str


@dataclass(frozen=True)
class Bank:
    id: str
    title: str
    questions: tuple[Question, ...]


BANKS: dict[str, Bank] = {
    "P-IA": Bank(
        id="P-IA-ejemplo-v1",
        title="Programación e inteligencia artificial",
        questions=(
            Question("ia1", '¿Qué muestra este código Python?  print(len("hola"))',
                     (("a", "hola"), ("b", "4"), ("c", "5"), ("d", "Un error")), "b"),
            Question("ia2", "En programación, ¿qué es una variable?",
                     (("a", "Un nombre que guarda un valor"), ("b", "Un tipo de ordenador"), ("c", "Un error del programa")), "a"),
            Question("ia3", "¿Qué instrucción repite un bloque mientras se cumple una condición?",
                     (("a", "if"), ("b", "while"), ("c", "print"), ("d", "import")), "b"),
            Question("ia4", "En inteligencia artificial, ¿qué significa «entrenar un modelo»?",
                     (("a", "Escribir a mano todas sus respuestas"), ("b", "Ajustarlo a partir de ejemplos (datos)"), ("c", "Instalarlo en un servidor")), "b"),
            Question("ia5", "¿Para qué sirve Git?",
                     (("a", "Para diseñar páginas web"), ("b", "Para guardar y gestionar versiones del código"), ("c", "Para entrenar modelos de IA")), "b"),
        ),
    ),
    "P-DATA": Bank(
        id="P-DATA-ejemplo-v1",
        title="Datos y automatización",
        questions=(
            Question("da1", "En una hoja de cálculo, A1 = 2, A2 = 3 y A3 = 5. ¿Qué devuelve =SUMA(A1:A3)?",
                     (("a", "5"), ("b", "10"), ("c", "235"), ("d", "Un error")), "b"),
            Question("da2", "¿Qué es un archivo CSV?",
                     (("a", "Una imagen comprimida"), ("b", "Un texto con valores separados por comas"), ("c", "Un programa ejecutable")), "b"),
            Question("da3", "En SQL, ¿qué instrucción sirve para leer datos de una tabla?",
                     (("a", "SELECT"), ("b", "DELETE"), ("c", "DROP"), ("d", "INSERT")), "a"),
            Question("da4", "¿Cuál es la media de 2, 4 y 9?",
                     (("a", "4"), ("b", "5"), ("c", "9"), ("d", "15")), "b"),
            Question("da5", "¿Qué significa automatizar un proceso?",
                     (("a", "Hacerlo siempre a mano"), ("b", "Que una herramienta haga sola las tareas repetitivas"), ("c", "Borrar los datos antiguos")), "b"),
        ),
    ),
}


def bank_for(program_id: str) -> Bank | None:
    return BANKS.get(program_id)


def level_for(correct: int, total: int) -> str:
    """Bands for 5 questions: 0–2 inicial, 3–4 intermedio, 5 avanzado. Orientative only."""
    if correct == total:
        return "avanzado"
    if correct * 5 >= total * 3:
        return "intermedio"
    return "inicial"


def score(bank: Bank, answers: dict[str, str]) -> tuple[int, int, str]:
    """Checks that every question has exactly one known option, then counts the correct ones.

    Raises 422 with a plain message instead of guessing, so a half-sent test is never stored as a low level.
    """
    expected = {q.id for q in bank.questions}
    if set(answers) != expected:
        raise UserFacingError(422, "knowledge_check_incomplete", "Responde todas las preguntas de la prueba de nivel. Si no sabes una, elige «Todavía no lo sé».")
    for q in bank.questions:
        if answers[q.id] not in {option_id for option_id, _ in q.options} | {DONT_KNOW}:
            raise UserFacingError(422, "knowledge_check_invalid_option", "Una respuesta de la prueba de nivel no es válida. Vuelve a cargar la prueba.")
    correct = sum(1 for q in bank.questions if answers[q.id] == q.answer)
    total = len(bank.questions)
    return correct, total, level_for(correct, total)
