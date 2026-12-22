// SPDX-License-Identifier: GPL-3.0-or-later
/** 10. Any framework: one dock, each panel made with a different one, all sharing one session. */
import { build } from '@tessellae/core';
import type { DomPanelType } from '@tessellae/dom';
import { standard, type Example } from '../../example.ts';
import { studio } from './studio.ts';

type Create = NonNullable<DomPanelType['create']>;

/** The code of each framework comes the first time its panel is shown. */
const later =
  (load: () => Promise<{ create: Create }>): Create =>
  async (ctx) =>
    (await load()).create(ctx);

const types: DomPanelType[] = [
  { id: 'transport', name: 'Transport', single: true, create: later(() => import('./react.tsx')) },
  { id: 'metronome', name: 'Metronome', single: true, create: later(() => import('./vue.ts')) },
  { id: 'mixer', name: 'Mixer', single: true, size: { min: 180 }, create: later(() => import('./svelte.ts')) },
  { id: 'sequencer', name: 'Sequencer', single: true, create: later(() => import('./solid.tsx')) },
  { id: 'tracks', name: 'Tracks', single: true, create: later(() => import('./angular.ts')) },
  { id: 'notes', name: 'Session notes', single: true, create: later(() => import('./preact.tsx')) },
];

export const frameworks: Example = {
  id: 'frameworks',
  name: 'Any framework',
  blurb: 'React, Preact, Vue, Svelte, Solid and Angular panels in one dock, sharing one session.',
  tries: [
    'Press Play and change the tempo in Transport, made with React: the Metronome, made with Vue, and the Sequencer, made with Solid, follow.',
    'Mute a track in Tracks, made with Angular, and watch the Mixer, made with Svelte. Then move any panel anywhere: it keeps working.',
  ],
  guide: { page: '../guias/README.md', label: 'Panels made with several frameworks' },
  thumb: '<rect x="4" y="4" width="30" height="67"/><rect x="38" y="4" width="38" height="24" class="lit"/><rect x="80" y="4" width="36" height="24"/><rect x="38" y="32" width="78" height="39"/><rect class="bar" x="44" y="40" width="66" height="3"/><rect class="bar" x="44" y="48" width="66" height="3"/><rect class="bar" x="44" y="56" width="66" height="3"/>',
  start(stage, tools) {
    studio.reset();
    const started = standard('frameworks', stage, tools, {
      types,
      layouts: [
        {
          id: 'studio',
          name: 'Studio',
          version: 1,
          main: build.split(
            'inline',
            [1, build.tabs(['tracks'], { id: 'side' })],
            [3, build.split('block', [1, build.split('inline', [1, build.tabs(['transport'], { id: 'transport' })], [1, build.tabs(['metronome'], { id: 'metronome' })])], [1, build.tabs(['sequencer'], { id: 'sequencer' })])],
            [1.4, build.split('block', [1, build.tabs(['mixer'], { id: 'mixer' })], [1, build.tabs(['notes'], { id: 'notes' })])],
          ),
        },
      ],
    });
    return {
      ...started,
      dispose() {
        started.dispose();
        studio.stop();
      },
    };
  },
};
