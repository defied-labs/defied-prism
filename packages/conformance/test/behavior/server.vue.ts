import { createSSRApp } from "vue";
import { renderToString, type SSRContext } from "vue/server-renderer";
import Scenes from "./Scenes.vue";

/** Teleported content is returned apart, for the page's <body>, as Nuxt places it */
export async function render(name: string) {
  const context: SSRContext = {};
  const html = await renderToString(createSSRApp(Scenes, { name }), context);
  return { html, body: context.teleports?.body ?? "" };
}
