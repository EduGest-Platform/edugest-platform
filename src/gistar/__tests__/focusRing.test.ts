import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const css = readFileSync("src/index.css", "utf8").replace(/\r\n/g, "\n")

describe("focus ring", () => {
  it("keeps the ring for everything people can Tab to", () => {
    expect(css).toMatch(/:focus-visible \{\s*outline: 3px solid/)
  })

  it("draws no box around headings focused by code when a screen opens", () => {
    const heading = ':is(h1, h2, h3, h4, h5, h6)[tabindex="-1"]'
    expect(css).toContain(
      `${heading}:focus,\n  ${heading}:focus-visible {\n    outline: none;`,
    )
  })
})
