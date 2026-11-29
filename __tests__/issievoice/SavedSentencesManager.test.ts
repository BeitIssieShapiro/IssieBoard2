// Saved sentences: the caption and icon set from the saved sentences screen.
let mockStored: Record<string, string> = {};
jest.mock('../../src/native/KeyboardPreferences', () => ({
  __esModule: true,
  default: {
    getProfile: jest.fn(async (key: string) => mockStored[key] ?? null),
    setProfile: jest.fn(async (json: string, key: string) => { mockStored[key] = json; }),
  },
}));

import SavedSentencesManager from '../../apps/issievoice/src/services/SavedSentencesManager';
import KeyboardPreferences from '../../src/native/KeyboardPreferences';

beforeEach(() => {
  mockStored = {};
  jest.clearAllMocks();
  // ids are Date.now(): give each save its own millisecond, as a person's taps would
  let now = 1_700_000_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now++);
});

afterEach(() => jest.restoreAllMocks());

async function saveOne(text = 'שלום') {
  const s = await SavedSentencesManager.saveSentence(text);
  if (!s) throw new Error('not saved');
  return s;
}

describe('SavedSentencesManager: caption and icon', () => {
  it('sets an emoji icon and a caption, keeping the sentence', async () => {
    const s = await saveOne();
    await SavedSentencesManager.updateSentence(s.id, { caption: 'Hi', icon: '😀' });
    const [saved] = await SavedSentencesManager.getSavedSentences();
    expect(saved).toEqual({ ...s, caption: 'Hi', icon: '😀' });
  });

  it('keeps multi-code-point emojis whole', async () => {
    const s = await saveOne();
    for (const icon of ['👍🏽', '👨‍👩‍👧', '🇮🇱', '❤️']) {
      await SavedSentencesManager.updateSentence(s.id, { icon });
      expect((await SavedSentencesManager.getSavedSentences())[0].icon).toBe(icon);
    }
  });

  it('removes the icon when it is cleared', async () => {
    const s = await saveOne();
    await SavedSentencesManager.updateSentence(s.id, { icon: '😀' });
    // the screen saves an empty icon as undefined
    await SavedSentencesManager.updateSentence(s.id, { icon: undefined });
    const [saved] = await SavedSentencesManager.getSavedSentences();
    expect(saved.icon).toBeUndefined();
    expect(saved.text).toBe('שלום');
  });

  it('changes only the sentence edited', async () => {
    const a = await saveOne('one');
    const b = await saveOne('two');
    await SavedSentencesManager.updateSentence(a.id, { icon: '⭐' });
    const all = await SavedSentencesManager.getSavedSentences();
    expect(all.find(s => s.id === a.id)?.icon).toBe('⭐');
    expect(all.find(s => s.id === b.id)?.icon).toBeUndefined();
  });

  it('does nothing for a sentence that no longer exists', async () => {
    await saveOne();
    (KeyboardPreferences.setProfile as jest.Mock).mockClear();
    await SavedSentencesManager.updateSentence('missing', { icon: '😀' });
    expect(KeyboardPreferences.setProfile).not.toHaveBeenCalled();
  });
});
