import { createContext } from "react";

import type { Flow } from "./style";

/**
 * How the nearest Prism slot lays out its children on the web, for the
 * inline-box lowering (A5). Outside any slot the provider assumes block
 * flow: an app screen is the counterpart of a page's block content.
 */
export const LayoutContext = createContext<Flow>("block");
