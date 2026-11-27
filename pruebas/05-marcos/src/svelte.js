import { mount, unmount } from 'svelte';
import Panel from './Panel.svelte';

export function montar(host) {
  const app = mount(Panel, { target: host });
  return { desmontar: () => unmount(app) };
}
