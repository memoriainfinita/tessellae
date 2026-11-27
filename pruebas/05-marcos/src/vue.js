import { createApp } from 'vue';
import Panel from './Panel.vue';

export function montar(host) {
  const app = createApp(Panel);
  app.mount(host);
  return { desmontar: () => app.unmount() };
}
