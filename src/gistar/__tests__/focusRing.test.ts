import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/index.css', 'utf8')

describe('focus ring', () => {
  it('keeps the ring for everything people can Tab to', () => {
    expect(css).toMatch(/:focus-visible \{\s*outline: 3px solid/)
  })

  it('draws no box around headings focused by code when a screen opens', () => {
    expect(css).toMatch(/\[tabindex="-1"\]:focus,\s*\[tabindex="-1"\]:focus-visible \{\s*outline: none;/)
  })
})
