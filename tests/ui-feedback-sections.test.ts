import { describe, expect, it } from 'vitest'
import { feedbackSections } from '../src/ui/feedback/sections.ts'

describe('feedbackSections', () => {
  it('shows nothing but the verdict for a right answer', () => {
    for (const interaction of ['type', 'choice', 'truefalse'] as const) {
      expect(feedbackSections('goed', interaction, 'translate')).toEqual({ diff: 'none', explanation: false })
    }
    expect(feedbackSections('goed', 'type', 'gap')).toEqual({ diff: 'none', explanation: false })
  })

  it('keeps the explanation for bijna and fout', () => {
    for (const verdict of ['bijna', 'fout'] as const) {
      expect(feedbackSections(verdict, 'type', 'translate').explanation).toBe(true)
      expect(feedbackSections(verdict, 'choice', 'translate').explanation).toBe(true)
    }
  })

  it('does not repeat an answer the options already show', () => {
    expect(feedbackSections('fout', 'choice', 'translate').diff).toBe('none')
    expect(feedbackSections('fout', 'truefalse', 'question').diff).toBe('none')
    expect(feedbackSections('fout', 'choice', 'gap').diff).toBe('none')
  })

  it('compares typed answers, but not where the gap shows both answers', () => {
    expect(feedbackSections('bijna', 'type', 'conjugate').diff).toBe('both')
    expect(feedbackSections('fout', 'type', 'translate').diff).toBe('both')
    expect(feedbackSections('fout', 'type', 'gap').diff).toBe('none')
    expect(feedbackSections('bijna', 'type', 'gap').diff).toBe('none')
  })

  it('compares what was typed in a listen step as a typed answer', () => {
    expect(feedbackSections('fout', 'listen', 'translate')).toEqual({ diff: 'both', explanation: true })
    expect(feedbackSections('goed', 'listen', 'conjugate')).toEqual({ diff: 'none', explanation: false })
  })

  it('compares a sentence built from tiles with the right one', () => {
    expect(feedbackSections('fout', 'tiles', 'conjugate')).toEqual({ diff: 'both', explanation: true })
    expect(feedbackSections('goed', 'tiles', 'translate').diff).toBe('none')
  })
})
