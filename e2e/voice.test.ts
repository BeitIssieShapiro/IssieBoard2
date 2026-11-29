// IssieVoice: typing on the embedded native keyboard (English and Hebrew), speaking, saving sentences,
// the saved sentences list (insert, favorite, delete), favorites on the main screen, and the settings
// screen with its keyboard editor. Run with a voice.* configuration (see .detoxrc.js).
import { by, element, waitFor } from 'detox';
import { expectLabel, launch, readLabel, tapDialogButton, shot, sleep, tapId, tapIdWhenFree, tapKey, typeKeys } from './helpers';

const voice = (what: string, check: (s: Record<string, string>) => boolean, timeout?: number) =>
  expectLabel('voice-state', what, check, timeout);
const browse = (what: string, check: (s: Record<string, string>) => boolean, timeout?: number) =>
  expectLabel('browse-state', what, check, timeout);

async function backToMain() {
  await tapIdWhenFree('browse-back-btn'); // (a notification can cover it)
  await waitFor(element(by.id('voice-state'))).toExist().withTimeout(5000);
}

describe('IssieVoice', () => {
  beforeAll(async () => {
    await launch();
    await voice('the main screen', () => true, 20000);
    // On RN 0.88.1 iPad a UIDimmingView (PopoverDismissRegion) may appear during startup.
    // The popover bubble sits at screen center, so tap the DimmingView's exposed top-left
    // corner (element-local {825, 1185} ≡ screen {5, 5} for frame -820 -1180; 2460 3540).
    try {
      await waitFor(element(by.id('PopoverDismissRegion')).atIndex(0)).toExist().withTimeout(8000);
      await element(by.id('PopoverDismissRegion')).atIndex(0).tap({ x: 825, y: 1185 });
      await sleep(500);
      for (let i = 0; i < 10; i++) {
        try {
          await waitFor(element(by.id('PopoverDismissRegion')).atIndex(0)).toExist().withTimeout(2000);
          await element(by.id('PopoverDismissRegion')).atIndex(0).tap({ x: 825, y: 1185 });
          await sleep(500);
        } catch { break; }
      }
    } catch { /* no popover */ }
    // The keyboard language is kept outside the app (it survives a reinstall): start in English.
    for (let i = 0; i < 3 && (await readLabel('voice-state')).lang !== 'en'; i++) {
      await tapKey('En');
      await sleep(500);
    }
    // So are the saved sentences: start with none (a sentence left over would already be a favorite)
    await tapId('voice-browse-btn');
    if ((await readLabel('browse-state')).saved !== '0') {
      await tapId('browse-clear-all-btn');
      await tapDialogButton(/^(Delete|מחק)$/i);
      await browse('no saved sentences', s => s.saved === '0');
    }
    await backToMain();
  });

  it('starts empty, with the keyboard', async () => {
    await voice('no text', s => s.text === '' && s.speaking === '0');
    await waitFor(element(by.text(/^q$/i)).atIndex(0)).toExist().withTimeout(5000);
    await shot('voice-start');
  });

  it('types in English, and deletes a letter', async () => {
    await voice('English', s => s.lang === 'en');
    await typeKeys('hi');
    // (iOS capitalizes the first letter)
    await voice('"hi"', s => s.text.toLowerCase() === 'hi');
    await tapKey('⌫');
    await voice('"h"', s => s.text.toLowerCase() === 'h');
    await tapId('voice-clear-btn');
    await voice('no text', s => s.text === '');
  });

  it('switches to Hebrew with the language key, and types', async () => {
    await tapKey('עב');
    await voice('Hebrew', s => s.lang === 'he');
    await typeKeys('של');
    await voice('"של"', s => s.text === 'של');
  });

  it('speaks the text', async () => {
    const before = Number((await readLabel('voice-state')).spoken);
    await tapId('voice-speak-btn');
    // (Detox waits for the app to be idle after the tap: a short text has been spoken by then)
    await voice('spoken once, and done', s => Number(s.spoken) === before + 1 && s.speaking === '0', 15000);
  });

  it('saves the text, and lists it in the saved sentences', async () => {
    await tapId('voice-save-btn');
    await tapId('voice-browse-btn');
    await browse('one saved sentence', s => s.saved === '1' && s.shown === '1');
    await waitFor(element(by.text('של'))).toExist().withTimeout(3000);
    await shot('voice-browse');
  });

  it('makes it a favorite, which shows on the main screen and speaks', async () => {
    // (favorites are kept outside the app, like the language: earlier runs may have left some)
    const favoritesBefore = Number((await readLabel('browse-state')).favorites);
    await tapId('sentence-favorite-0');
    // "Set caption and icon?": not now
    await tapDialogButton(/^(No|לא)$/i);
    await browse('one more favorite', s => Number(s.favorites) === favoritesBefore + 1);
    await backToMain();
    const before = Number((await readLabel('voice-state')).spoken);
    await tapId('favorite-של');
    await voice('the favorite spoken', s => Number(s.spoken) === before + 1 && s.speaking === '0', 15000);
  });

  // The icon comes from rn-emoji-keyboard, which needs patches/rn-emoji-keyboard+1.7.0.patch on RN 0.88
  // (it called the removed InteractionManager while drawing the emojis: the app crashed here).
  it('sets an icon and a caption for a saved sentence', async () => {
    await tapId('voice-browse-btn');
    await tapId('sentence-edit-0');
    await browse('the caption and icon editor', s => s.editing === '1');
    await tapId('edit-icon-btn');
    await browse('the emoji picker open', s => s.picker === '1');
    // the emojis are drawn after the picker opens (requestIdleCallback): wait for one, then pick it
    await waitFor(element(by.text('😀')).atIndex(0)).toBeVisible().withTimeout(10000);
    await shot('voice-emoji-picker');
    await element(by.text('😀')).atIndex(0).tap();
    await browse('the emoji picked', s => s.picker === '0' && s.editIcon === '😀');
    await element(by.id('edit-caption-input')).typeText('Hi');
    await tapId('edit-save-btn');
    await browse('saved with the icon', s => s.editing === '0' && s.icons === '😀');
    await waitFor(element(by.text('Hi'))).toExist().withTimeout(3000);
    await shot('voice-browse-icon');
    // the favorite on the main screen shows the icon and the caption
    await backToMain();
    await waitFor(element(by.text('😀'))).toExist().withTimeout(5000);
    await waitFor(element(by.text('Hi'))).toExist().withTimeout(5000);
  });

  it('edits it again: the editor starts with the icon, and cancel keeps it', async () => {
    await tapId('voice-browse-btn');
    await tapId('sentence-edit-0');
    await browse('the editor opens with the saved icon', s => s.editing === '1' && s.editIcon === '😀');
    await tapId('edit-cancel-btn');
    await browse('cancel keeps the icon', s => s.editing === '0' && s.icons === '😀');
    await backToMain();
  });

  it('inserts a saved sentence into the text', async () => {
    await tapId('voice-clear-btn');
    await voice('no text', s => s.text === '');
    await tapId('voice-browse-btn');
    await tapId('sentence-insert-0');
    await voice('the sentence inserted', s => s.text.trim() === 'של');
  });

  it('deletes a saved sentence', async () => {
    await tapId('voice-browse-btn');
    await tapId('sentence-delete-0');
    await tapDialogButton(/^(Delete|מחק)$/i);
    await browse('no saved sentences', s => s.saved === '0');
    await backToMain();
  });

  it('opens the settings: the tabs, and the keyboard editor in each language', async () => {
    await tapId('voice-menu-btn');
    await waitFor(element(by.id('settings-back-btn')).atIndex(0)).toExist().withTimeout(8000);
    for (const tab of ['keys-groups', 'features', 'advanced', 'general']) {
      await element(by.id(`settings-tab-${tab}`)).atIndex(0).tap();
      await sleep(500);
    }
    // the editor's preview keyboard follows the language picked
    for (const [lang, letter] of [['he', 'ש'], ['ar', 'ض'], ['en', 'q']] as const) {
      await element(by.id(`editor-lang-${lang}`)).atIndex(0).tap();
      await waitFor(element(by.text(new RegExp(`^${letter}$`, 'i'))).atIndex(0)).toExist().withTimeout(8000);
    }
    await shot('voice-settings');
    for (const tab of ['voice', 'language']) {
      await element(by.id(`settings-tab-${tab}`)).atIndex(0).tap();
      await sleep(800);
    }
    await element(by.id('settings-back-btn')).atIndex(0).tap();
    await voice('the main screen', () => true);
  });
});
