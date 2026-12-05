import { describe, expect, it } from 'vitest';
import { MENTOR_IDS, mentorIdFor } from './mentor';

describe('mentorIdFor', () => {
  it('falls back to the common mentor without a profile or faction', () => {
    expect(mentorIdFor(null)).toBe('mentor_common');
    expect(mentorIdFor(undefined)).toBe('mentor_common');
    expect(mentorIdFor({})).toBe('mentor_common');
    expect(mentorIdFor({ faction: null })).toBe('mentor_common');
    expect(mentorIdFor({ faction: undefined })).toBe('mentor_common');
  });
  it('maps the saved faction to its mentor', () => {
    expect(mentorIdFor({ faction: 'marine' })).toBe('mentor_marine');
    expect(mentorIdFor({ faction: 'pirate' })).toBe('mentor_pirate');
  });
  it('lists every mentor id', () => {
    expect([...MENTOR_IDS]).toEqual(['mentor_common', 'mentor_marine', 'mentor_pirate']);
  });
});
