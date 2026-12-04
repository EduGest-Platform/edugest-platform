import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import type { Schemas } from "../../shared/api/client"
import { DocumentAnswer, historyFrom } from "../views/api/ApiAssistant"

const answer: Schemas["AskOut"] = {
  status: "answered",
  mode: "extractive",
  retrieval: "keyword",
  answer: "<script>unsafe</script>",
  citations: [
    {
      source_key: "synthetic",
      title: "Guía sintética",
      version: "v1",
      valid_from: "2026-01-01",
      valid_until: null,
      excerpt: "<img src=x onerror=alert(1)>",
    },
  ],
  as_of: "2026-11-24",
  scope_cohorts: ["COH-IA"],
  source_kind: "documents",
  record: null,
}
describe("documental API answers", () => {
  it("shows source version, validity and actual retrieval method as text", () => {
    const html = renderToStaticMarkup(<DocumentAnswer result={answer} />)
    expect(html).toContain("Guía sintética")
    expect(html).toContain("v1")
    expect(html).toContain("2026-01-01")
    expect(html).toContain("por palabras")
    expect(html).toContain("2026-11-24")
    expect(html).toContain("&lt;script&gt;")
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("<img")
  })
  it("shows the server's abstention as text, without citations", () => {
    const html = renderToStaticMarkup(
      <DocumentAnswer result={{ ...answer, status: "no_source", citations: [], answer: "No consta en los documentos de tu ámbito. <b>Pregunta</b>" }} />,
    )
    expect(html).toContain("No consta")
    expect(html).toContain("&lt;b&gt;Pregunta&lt;/b&gt;")
    expect(html).not.toContain("Guía sintética")
    expect(html).toContain("Modo básico, sin IA")
  })
  it("says when the AI wrote the answer and which model", () => {
    const html = renderToStaticMarkup(
      <DocumentAnswer result={{ ...answer, mode: "generated", model: "gemini-test", answer: "En el aula 2 [synthetic]." }} />,
    )
    expect(html).toContain("Redactado con IA a partir de tus documentos")
    expect(html).toContain("gemini-test")
    expect(html).toContain("Guía sintética")
  })
  it("says when the AI was unavailable and the literal text is shown", () => {
    const html = renderToStaticMarkup(<DocumentAnswer result={{ ...answer, fallback: "http_429" }} />)
    expect(html).toContain("la IA no está disponible ahora mismo")
    expect(html).toContain("texto literal del documento")
  })
  it("shows small talk without citations or warnings", () => {
    const html = renderToStaticMarkup(
      <DocumentAnswer result={{ ...answer, source_kind: "conversation", mode: "template", retrieval: null, citations: [], answer: "¡Hola!", fallback: "llm_disabled" }} />,
    )
    expect(html).toContain("¡Hola!")
    expect(html).not.toContain("No la uses como evidencia documental")
    expect(html).toContain("Modo básico, sin IA")
  })
  it("never says the AI answered when the literal text is shown", () => {
    const html = renderToStaticMarkup(<DocumentAnswer result={{ ...answer, model: "gemini-test", fallback: "rejected_uncited_answer" }} />)
    expect(html).not.toContain("Respondido con IA")
    expect(html).toContain("la IA no está disponible ahora mismo")
  })
  it("does not claim documents behind an AI answer that found none", () => {
    const html = renderToStaticMarkup(
      <DocumentAnswer result={{ ...answer, status: "no_source", mode: "generated", model: "gemini-test", citations: [], answer: "No consta en los documentos." }} />,
    )
    expect(html).toContain("no consta en tus documentos")
    expect(html).not.toContain("a partir de tus documentos")
  })
  it("labels an instant greeting as automatic when the AI is on", () => {
    const html = renderToStaticMarkup(
      <DocumentAnswer result={{ ...answer, source_kind: "conversation", mode: "template", retrieval: null, citations: [], answer: "¡Hola!", fallback: null }} />,
    )
    expect(html).toContain("Respuesta automática, sin IA")
  })
  it("sends only the last three exchanges as history", () => {
    const turns = [1, 2, 3, 4].map(n => ({ question: `q${n}`, result: { ...answer, answer: `a${n}` } }))
    expect(historyFrom(turns)).toEqual([
      { role: "user", text: "q2" }, { role: "assistant", text: "a2" },
      { role: "user", text: "q3" }, { role: "assistant", text: "a3" },
      { role: "user", text: "q4" }, { role: "assistant", text: "a4" },
    ])
  })
  it("warns when an answered result has no citation", () => {
    const html = renderToStaticMarkup(
      <DocumentAnswer result={{ ...answer, citations: [] }} />,
    )
    expect(html).toContain("No la uses como evidencia documental")
  })
  it("shows records answers with tool, source and time instead of citations", () => {
    const html = renderToStaticMarkup(
      <DocumentAnswer
        result={{
          ...answer,
          mode: "template",
          retrieval: null,
          citations: [],
          source_kind: "records",
          answer: "Asistencia en COH-IA hasta hoy (en días): asistidos 1",
          record: {
            tool: "get_attendance_summary",
            source: "attendance_session, attendance_record",
            rule: "Día completo = 1",
            generated_at: "2026-11-24T10:00:00Z",
            aggregate_only: false,
          },
        }}
      />,
    )
    expect(html).toContain("asistidos 1")
    expect(html).toContain("get_attendance_summary")
    expect(html).toContain("2026-11-24T10:00:00Z")
    expect(html).not.toContain("No la uses como evidencia documental")
  })
  it("keeps the server text when records have no data", () => {
    const html = renderToStaticMarkup(
      <DocumentAnswer
        result={{
          ...answer,
          status: "no_source",
          mode: "template",
          retrieval: null,
          citations: [],
          source_kind: "records",
          record: null,
          answer: "No hay registros de asistencia en COH-DATA para ese periodo.",
        }}
      />,
    )
    expect(html).toContain("No hay registros")
    expect(html).not.toContain("No consta")
  })
})
