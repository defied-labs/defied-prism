/**
 * Text inheritance (ADR §9.4, spike A6). RN text inherits only inside
 * <Text>, so every string a Prism component renders goes through PrismText,
 * which reads the nearest slot's resolved text. A raw <Text> takes the OS
 * default color instead, which on Windows follows the system theme.
 */
import { Children, cloneElement, createContext, Fragment, isValidElement, useContext, type ReactElement, type ReactNode } from "react";
import { Text, type TextProps, type TextStyle } from "react-native";
import type { InheritedText } from "@defied/prism-core/styles";

export const TextContext = createContext<InheritedText | null>(null);

export function textStyle(t: InheritedText): TextStyle {
  return {
    fontSize: t.fontSize,
    // RN line height is absolute; CSS's unitless ratio multiplies the font size
    lineHeight: t.fontSize * t.lineHeight,
    color: t.color,
    fontWeight: t.fontWeight as TextStyle["fontWeight"],
    letterSpacing: t.letterSpacing,
    ...(t.fontFamily ? { fontFamily: t.fontFamily } : {}),
    ...(t.fontStyle ? { fontStyle: t.fontStyle } : {}),
    ...(t.textAlign ? { textAlign: t.textAlign } : {}),
    ...(t.textTransform ? { textTransform: t.textTransform } : {}),
    ...(t.textDecorationLine ? { textDecorationLine: t.textDecorationLine } : {}),
  };
}

export function useInheritedText(): InheritedText {
  const t = useContext(TextContext);
  if (!t) throw new Error("[prism] Prism text needs a <PrismProvider> above it.");
  return t;
}

export type PrismTextProps = Omit<TextProps, "style">;

/** Text styled like CSS-inherited text from the nearest Prism slot. */
export function PrismText(props: PrismTextProps) {
  return <Text {...props} style={textStyle(useInheritedText())} />;
}

/**
 * Strings and numbers can't sit in a View on RN: wrap them (A6), also
 * inside fragments, which Children.map doesn't enter. react-native-web
 * tolerates a bare string; a device throws.
 */
export function wrapStrings(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child === "string" || typeof child === "number") return <PrismText>{child}</PrismText>;
    if (isValidElement(child) && child.type === Fragment) {
      const fragment = child as ReactElement<{ children?: ReactNode }>;
      return cloneElement(fragment, undefined, wrapStrings(fragment.props.children));
    }
    return child;
  });
}
