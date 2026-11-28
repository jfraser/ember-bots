import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import OnboardingUpdates from '../src/components/OnboardingUpdates';
import UpdateCheckSummary from '../src/components/UpdateCheckSummary';

for (const consent of [undefined, 'declined', 'allowed'] as const) {
  test(`onboarding shows ${consent ?? 'no preselected choice'} without writing consent`, () => {
    const html = renderToStaticMarkup(<OnboardingUpdates consent={consent} onChoose={() => { throw new Error('Rendered a choice without user input'); }} />);
    expect(html).toMatch(/GitHub.*day.*app is open/);
    expect(html).toMatch(/won’t download or install.*unless you choose/);
    expect(html).toMatch(/change your choice.*Settings/i);
    const radios = html.match(/<input[^>]+>/g) ?? [];
    expect(radios).toHaveLength(2);
    expect(radios.filter(tag => tag.includes('checked=""')).map(tag => /value="(\w+)"/.exec(tag)?.[1])).toEqual(consent ? [consent] : []);
  });
}

test('UpdateCheckSummary distinguishes loading from an unavailable desktop status without fabricating support', () => {
  const loading = renderToStaticMarkup(<UpdateCheckSummary snapshot={null} />);
  expect(loading).toContain('Ember');
  expect(loading).toMatch(/reading.*update status/i);
  expect(loading).not.toContain('version unavailable');

  const unavailable = renderToStaticMarkup(<UpdateCheckSummary snapshot={undefined} />);
  expect(unavailable).toContain('Ember');
  expect(unavailable).toMatch(/Restart Ember|Releases/);
  expect(unavailable).not.toContain('!');
  expect(unavailable).not.toContain('version unavailable');
});
