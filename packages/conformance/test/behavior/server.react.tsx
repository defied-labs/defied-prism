import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { Scene } from "./scenes";

export async function render(name: string, strict = false) {
  const scene = <Scene name={name} />;
  return { html: renderToString(strict ? <StrictMode>{scene}</StrictMode> : scene), body: "" };
}
