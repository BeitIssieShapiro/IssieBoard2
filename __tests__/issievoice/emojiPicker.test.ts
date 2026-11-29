// The saved sentences' icon picker (rn-emoji-keyboard) called InteractionManager while drawing its emojis.
// RN 0.88 removed InteractionManager (reading it throws), so picking an icon crashed IssieVoice whenever
// patches/rn-emoji-keyboard+1.7.0.patch was not applied to node_modules. Metro bundles the package's
// `react-native` entry (src/), so that is what must be free of it.
import fs from 'fs';
import path from 'path';

const pkgDir = path.join(__dirname, '../../node_modules/rn-emoji-keyboard');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sourceFiles(p);
    return /\.(tsx?|jsx?)$/.test(e.name) ? [p] : [];
  });
}

describe('emoji picker (saved sentence icon)', () => {
  it('the app bundles its src/ entry', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
    expect(pkg['react-native']).toBe('src/index');
  });

  it('does not use the removed InteractionManager (the patch is applied)', () => {
    const offenders = sourceFiles(path.join(pkgDir, 'src'))
      // a call, or an import from react-native (the patched file still names it in a comment)
      .filter(f => /InteractionManager\s*\.|import\s*\{[^}]*\bInteractionManager\b/.test(fs.readFileSync(f, 'utf8')))
      .map(f => path.relative(pkgDir, f));
    expect(offenders).toEqual([]);
  });
});
