import { Capacitor, registerPlugin } from '@capacitor/core';
import type { KansoAudioPlugin } from './definitions';
import { KansoAudioWeb } from './web';

const nativePlugin = Capacitor.isPluginAvailable('KansoAudio')
  ? registerPlugin<KansoAudioPlugin>('KansoAudio')
  : null;

const KansoAudio: KansoAudioPlugin = nativePlugin ?? new KansoAudioWeb();

export * from './definitions';
export { KansoAudio };
