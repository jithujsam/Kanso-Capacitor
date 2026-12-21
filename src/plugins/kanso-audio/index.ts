import { registerPlugin } from '@capacitor/core';
import type { KansoAudioPlugin } from './definitions';

const KansoAudio = registerPlugin<KansoAudioPlugin>('KansoAudio', {
  web: () => import('./web').then((m) => new m.KansoAudioWeb()),
});

export * from './definitions';
export { KansoAudio };
