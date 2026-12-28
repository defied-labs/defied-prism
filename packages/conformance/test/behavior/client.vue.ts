import { createApp, createSSRApp } from "vue";
import Scenes from "./Scenes.vue";

Object.assign(window, {
  mount(root: Element, name: string, options: { hydrate?: boolean; place?: string }) {
    (options.hydrate ? createSSRApp : createApp)(Scenes, { name, place: options.place }).mount(root);
  },
});
