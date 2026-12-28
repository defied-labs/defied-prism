"use client";

import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type MutableRefObject,
  type RefObject,
} from "react";
import {
  useAnchor,
  useCollection,
  useCollectionItem,
  useComposedRefs,
  useField,
  useFieldControlProps,
  useIsomorphicLayoutEffect,
  useMachine,
  usePresence,
  type Collection,
  type CollectionRecord,
} from "@defied/prism-react";
import { nextIndex, onDismiss, slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import {
  ComboboxEvents,
  createComboboxMachineDefinition,
  filterOptions,
  matchesQuery,
  type ComboboxEvent,
  type ComboboxOption,
} from "@defied/prism-core/components/combobox";
import { Input } from "./Input";
import { tailwindSlots } from "@defied/prism-core/tailwind";

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "relative flex flex-col gap-prism-1-5 font-prism-sans text-prism-fg",
    "variants": {}
  },
  "input": {
    "base": "",
    "variants": {}
  },
  "listbox": {
    "base": "absolute z-(--prism-z-dropdown) top-[100%] [left:0] [right:0] mt-prism-1 box-border rounded-prism-md border border-solid border-prism-border bg-prism-bg text-prism-fg shadow-prism-lg [animation:prism-roll-in_var(--prism-duration-normal)_var(--prism-easing-standard)] p-prism-1 [width:var(--prism-anchor-width,_auto)] [max-height:min(16rem,_var(--prism-available-height,_16rem))] overflow-y-auto [transform-origin:top] data-[state=closed]:pointer-events-none data-[state=closed]:[animation:prism-roll-out_var(--prism-duration-fast)_var(--prism-easing-exit)_forwards]",
    "variants": {}
  },
  "option": {
    "base": "flex items-center py-prism-1-5 px-prism-2 rounded-prism-sm text-prism-sm cursor-pointer select-none data-highlighted:bg-prism-muted aria-selected:font-prism-semibold aria-disabled:opacity-(--prism-opacity-disabled) aria-disabled:cursor-not-allowed",
    "variants": {}
  },
  "group": {
    "base": "",
    "variants": {}
  },
  "label": {
    "base": "py-prism-1-5 px-prism-2 text-prism-muted-fg text-prism-xs font-prism-semibold",
    "variants": {}
  },
  "empty": {
    "base": "absolute z-(--prism-z-dropdown) top-[100%] [left:0] [right:0] mt-prism-1 box-border rounded-prism-md border border-solid border-prism-border bg-prism-bg text-prism-muted-fg shadow-prism-lg [animation:prism-fade-in_var(--prism-duration-fast)_var(--prism-easing-standard)] [width:var(--prism-anchor-width,_auto)] p-prism-2 text-prism-sm",
    "variants": {}
  }
});

type Size = "sm" | "md" | "lg";

/** What a filter sees of each item. */
export interface ComboboxItemData {
  value: string;
  textValue: string;
  disabled: boolean;
}

/** Decides whether an item matches the typed query. */
export type ComboboxFilter = (item: ComboboxItemData, query: string) => boolean;

type ItemEntry = CollectionRecord<{
  id: string;
  value: string;
  textValue?: string;
  disabled?: boolean;
  groupId: string | null;
}> &
  ComboboxItemData;

type Labelling = { label?: string; labelledBy?: string };

/** A ref that always holds the latest `value`, for effects and handlers to read. */
function useLatest<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  useIsomorphicLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** An item's text, kept for when the item itself has unmounted. */
interface RememberedItem {
  value: string | null;
  text: string;
}

interface ComboboxContextValue {
  open: boolean;
  inputValue: string;
  highlighted: string | null;
  selected: string | null;
  /** Registered items that pass the filter, in DOM order. */
  visible: ItemEntry[];
  visibleValues: Set<string>;
  visibleGroups: Set<string>;
  showList: boolean;
  disabled: boolean | undefined;
  required: boolean | undefined;
  variants: { size: Size };
  listboxId: string;
  rootRef: RefObject<HTMLDivElement | null>;
  labelling: Labelling;
  setLabelling: (labelling: Labelling) => void;
  send: (event: ComboboxEvent) => void;
  type: (value: string) => void;
  choose: (item: ItemEntry | undefined) => void;
  /** Closes the list and drops typed text that wasn't chosen. */
  leave: () => void;
  /** The input holds typed text that isn't the selected item's. */
  unchosen: boolean;
  collection: Collection<ItemEntry>;
}

const ComboboxContext = createContext<ComboboxContextValue | null>(null);

function useComboboxContext(part: string): ComboboxContextValue {
  const context = useContext(ComboboxContext);
  if (!context) throw new Error(`<${part}> must be used within <Combobox>`);
  return context;
}

export interface ComboboxProps extends Omit<HTMLAttributes<HTMLDivElement>, "defaultValue" | "onChange"> {
  /** Selected item value (controlled). */
  value?: string | null;
  /** Initially selected item value (uncontrolled). */
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  /** Text in the input (controlled). */
  inputValue?: string;
  /**
   * Called as the user types, and with the selected item's text when one is
   * chosen or when focus leaves without choosing.
   */
  onInputValueChange?: (inputValue: string) => void;
  /**
   * Which items match the typed text. Defaults to a case- and
   * accent-insensitive "contains" on each item's text. Pass `false` to show
   * every item (e.g. results already filtered by a server).
   */
  filter?: ComboboxFilter | false;
  /** Submits the selected value with forms through a hidden input. */
  name?: string;
  disabled?: boolean;
  required?: boolean;
  size?: Size;
  /** Start with the list open. */
  defaultOpen?: boolean;
}

const defaultFilter: ComboboxFilter = (item, query) =>
  matchesQuery({ value: item.value, label: item.textValue }, query);

/**
 * An editable combobox with list autocomplete (WAI-ARIA APG). Focus stays in
 * `ComboboxInput`; the highlighted item is conveyed with
 * aria-activedescendant. `ComboboxContent` stays mounted (hidden while
 * closed) so items register and the input can show the selected item's text.
 */
export const Combobox = forwardRef<HTMLDivElement, ComboboxProps>(
  (
    {
      value: valueProp,
      defaultValue = null,
      onValueChange,
      inputValue: inputValueProp,
      onInputValueChange,
      filter = defaultFilter,
      name,
      disabled: disabledProp,
      required: requiredProp,
      size = "md",
      defaultOpen = false,
      className,
      children,
      onBlur,
      ...props
    },
    ref,
  ) => {
    const { state, send } = useMachine(() =>
      createComboboxMachineDefinition({
        selected: defaultValue,
        inputValue: inputValueProp ?? "",
        open: defaultOpen,
      }),
    );
    const { highlighted } = state.data;
    const selected = valueProp !== undefined ? valueProp : state.data.selected;
    const open = state.status === "open";
    const [labelling, setLabelling] = useState<Labelling>({});
    const { disabled, required } = useFieldControlProps({
      disabled: disabledProp,
      required: requiredProp,
    });

    const collection = useCollection<ItemEntry>();
    const { items } = collection;

    // The selected item's text, or undefined until that item exists. It is
    // remembered, as the item may unmount (a server search that no longer
    // returns it), even before a controlled value catches up with the pick.
    const [lastSelected, setLastSelected] = useState<RememberedItem | null>(null);
    const [lastChosen, setLastChosen] = useState<RememberedItem | null>(null);
    const selectedItem = items.find((item) => item.value === selected);
    if (
      selectedItem &&
      (lastSelected?.value !== selectedItem.value || lastSelected.text !== selectedItem.textValue)
    ) {
      setLastSelected({ value: selectedItem.value, text: selectedItem.textValue });
    }
    const knownText =
      selected === null
        ? ""
        : (selectedItem?.textValue ??
          [lastSelected, lastChosen].find((item) => item?.value === selected)?.text);
    const selectedText = knownText ?? "";

    // The input shows the selection, except between typing and choosing or leaving
    const [typing, setTyping] = useState(false);
    const typedText = state.data.inputValue;
    const [seen, setSeen] = useState({ value: valueProp, typedText });
    if (seen.value !== valueProp || seen.typedText !== typedText) {
      setSeen({ value: valueProp, typedText });
      // The app set a value (a clear button): show it. Not when it did so in
      // response to typing, which would wipe what the user just typed.
      if (seen.value !== valueProp && seen.typedText === typedText) setTyping(false);
    }
    const inputValue = inputValueProp ?? (typing ? typedText : selectedText);

    const visible = useMemo(() => {
      if (filter === false) return items;
      const byValue = new Map(items.map((item) => [item.value, item]));
      return filterOptions(
        items.map((item) => ({ value: item.value, label: item.textValue, disabled: item.disabled })),
        // The selection's own text isn't a query: show every item
        { inputValue: inputValue === selectedText ? "" : inputValue, selected },
        (option: ComboboxOption, query) => {
          const item = byValue.get(option.value);
          return item ? filter(item, query) : false;
        },
      ).flatMap((option) => {
        const item = byValue.get(option.value);
        return item ? [item] : [];
      });
    }, [items, inputValue, selected, selectedText, filter]);
    const visibleValues = useMemo(() => new Set(visible.map((item) => item.value)), [visible]);
    const visibleGroups = useMemo(
      () => new Set(visible.flatMap((item) => (item.groupId ? [item.groupId] : []))),
      [visible],
    );

    const rootRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, rootRef);
    const listboxId = `${useId()}-listbox`;
    const variants = { size };

    // Escape and outside clicks close the list (without closing an outer dialog)
    useEffect(() => {
      if (!open) return;
      return onDismiss({
        inside: () => [rootRef.current],
        onDismiss: () => send(ComboboxEvents.close()),
      });
    }, [open, send]);

    // Keep the highlighted item in view
    useEffect(() => {
      if (!highlighted) return;
      items.find((item) => item.value === highlighted)?.node?.scrollIntoView?.({ block: "nearest" });
    }, [highlighted, items]);

    const type = (next: string) => {
      setTyping(true);
      send(ComboboxEvents.input(next));
      onInputValueChange?.(next);
      if (next === "" && selected !== null && selected !== undefined) onValueChange?.(null);
    };

    const choose = (item: ItemEntry | undefined) => {
      if (!item || item.disabled) return;
      setTyping(false);
      setLastChosen({ value: item.value, text: item.textValue });
      send(ComboboxEvents.select({ value: item.value, label: item.textValue }));
      if (item.textValue !== inputValue) onInputValueChange?.(item.textValue);
      if (item.value !== selected) onValueChange?.(item.value);
    };

    // Text that was typed but not chosen isn't the value: put the selection's
    // back, so the input never shows one thing and submits another
    const [timesLeft, setTimesLeft] = useState(0);
    const leave = () => {
      send(ComboboxEvents.close());
      if (!typing) return;
      setTyping(false);
      setTimesLeft((times) => times + 1);
    };

    // Reported once the app has reacted to the same event (it may turn the
    // typed text into an item on blur), and once the selection's text is known
    const latest = useLatest({ typing, text: inputValueProp ?? typedText, onInputValueChange });
    const timesReported = useRef(0);
    useEffect(() => {
      if (timesReported.current === timesLeft || knownText === undefined) return;
      timesReported.current = timesLeft;
      const { typing, text, onInputValueChange } = latest.current;
      if (!typing && text !== knownText) onInputValueChange?.(knownText);
    }, [timesLeft, knownText, latest]);

    const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
      onBlur?.(event);
      if (rootRef.current?.contains(event.relatedTarget as Node | null)) return;
      // Still the active element: the user switched windows and will be back
      if (event.target === event.target.ownerDocument.activeElement) send(ComboboxEvents.close());
      else leave();
    };

    const context: ComboboxContextValue = {
      open,
      inputValue,
      highlighted,
      selected,
      visible,
      visibleValues,
      visibleGroups,
      showList: open && visible.length > 0,
      disabled,
      required,
      variants,
      listboxId,
      rootRef,
      labelling,
      setLabelling,
      send,
      type,
      choose,
      leave,
      unchosen: typing && inputValue !== selectedText,
      collection,
    };

    return (
      <ComboboxContext.Provider value={context}>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: notices focus leaving; nothing to interact with */}
        <div
          {...props}
          ref={composedRef}
          onBlur={handleBlur}
          data-slot="combobox"
          data-state={open ? "open" : "closed"}
          {...variantData(variants)}
          className={slotClass(slots, "root", variants, className)}
        >
          {children}
          {name && <input type="hidden" name={name} value={selected ?? ""} disabled={disabled} />}
        </div>
      </ComboboxContext.Provider>
    );
  },
);
Combobox.displayName = "Combobox";

export interface ComboboxInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "value" | "defaultValue" | "size" | "role" | "type" | "disabled" | "required" | "aria-invalid"
  > {
  "aria-invalid"?: boolean | "true" | "false";
}

export const ComboboxInput = forwardRef<HTMLInputElement, ComboboxInputProps>(
  (
    {
      id: idProp,
      className,
      onChange,
      onKeyDown,
      onBlur,
      onFocus,
      onClick,
      "aria-describedby": describedByProp,
      "aria-invalid": invalidProp,
      ...props
    },
    ref,
  ) => {
    const ctx = useComboboxContext("ComboboxInput");
    const { open, visible, highlighted, selected, showList, send, variants } = ctx;
    const generatedId = useId();
    const control = useFieldControlProps({
      id: idProp,
      disabled: ctx.disabled,
      required: ctx.required,
      "aria-describedby": describedByProp,
      "aria-invalid": invalidProp,
    });

    // The listbox is named like the input
    const label = props["aria-label"];
    const labelledBy = props["aria-labelledby"];
    const { setLabelling } = ctx;
    useEffect(() => {
      setLabelling({ label, labelledBy });
    }, [label, labelledBy, setLabelling]);

    const enabled = visible.filter((item) => !item.disabled);
    const highlightedItem = visible.find((item) => item.value === highlighted);

    const move = (key: string) => {
      const current = highlightedItem ? visible.indexOf(highlightedItem) : -1;
      // Nothing highlighted yet (opened on focus): start at the selection or an end
      const start =
        key === "ArrowDown"
          ? (enabled.find((item) => item.value === selected) ?? enabled[0])
          : enabled[enabled.length - 1];
      const next =
        current === -1
          ? (start ? visible.indexOf(start) : -1)
          : nextIndex(key, current, visible.length, {
              orientation: "vertical",
              isDisabled: (i) => visible[i]?.disabled ?? true,
            });
      const nextItem = next === null ? undefined : visible[next];
      if (nextItem) send(ComboboxEvents.highlight(nextItem.value));
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(event);
      // Keys pressed while composing (Japanese, Chinese, Korean) are the input method's
      if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return;
      switch (event.key) {
        case "ArrowDown":
        case "ArrowUp": {
          event.preventDefault();
          if (!open) {
            const initial = event.altKey
              ? null
              : event.key === "ArrowDown"
                ? (enabled.find((item) => item.value === selected) ?? enabled[0])?.value
                : enabled[enabled.length - 1]?.value;
            send(ComboboxEvents.open(initial ?? null));
          } else if (!event.altKey) {
            move(event.key);
          }
          break;
        }
        case "Enter": {
          if (open && highlightedItem) {
            event.preventDefault();
            ctx.choose(highlightedItem);
          } else if (ctx.unchosen) {
            // Would submit the selection while the input shows something else
            event.preventDefault();
            ctx.leave();
          }
          break;
        }
      }
    };

    // Show every option as soon as the input is focused or clicked
    const openList = () => {
      if (!open && !control.disabled) send(ComboboxEvents.open(null));
    };

    // Input merges the Field itself: hand it the caller's describedby/invalid
    // (not the merged ones) so Field ids are added once; required stays off
    // the element (conveyed with aria-required, like the APG combobox).
    return (
      <Input
        {...props}
        ref={ref}
        id={control.id ?? `${generatedId}-input`}
        type="text"
        role="combobox"
        autoComplete="off"
        size={variants.size}
        fullWidth
        disabled={control.disabled}
        required={false}
        aria-required={control.required || undefined}
        aria-describedby={describedByProp}
        aria-invalid={invalidProp}
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={showList ? ctx.listboxId : undefined}
        aria-activedescendant={showList && highlightedItem ? highlightedItem.id : undefined}
        data-state={open ? "open" : "closed"}
        data-slot="combobox-input"
        className={slotClass(slots, "input", variants, className)}
        value={ctx.inputValue}
        onChange={(event) => {
          onChange?.(event);
          ctx.type(event.target.value);
        }}
        onKeyDown={handleKeyDown}
        onFocus={(event) => {
          onFocus?.(event);
          if (!event.defaultPrevented) openList();
        }}
        onClick={(event: MouseEvent<HTMLInputElement>) => {
          onClick?.(event);
          if (!event.defaultPrevented) openList();
        }}
        onBlur={onBlur}
      />
    );
  },
);
ComboboxInput.displayName = "ComboboxInput";

export type ComboboxContentProps = HTMLAttributes<HTMLDivElement>;

/**
 * The listbox. Always mounted (hidden while closed or empty) so items can
 * register; stays visible with data-state="closed" while it rolls up.
 */
export const ComboboxContent = forwardRef<HTMLDivElement, ComboboxContentProps>(
  ({ className, children, onMouseDown, ...props }, ref) => {
    const { showList, listboxId, labelling, variants } = useComboboxContext("ComboboxContent");
    const nodeRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, nodeRef);
    const { present, state } = usePresence(showList, nodeRef);
    useAnchor(present, nodeRef, { root: "combobox" });
    const field = useField();
    const labelledBy =
      labelling.labelledBy ?? (field && !labelling.label ? field.labelId : undefined);
    return (
      <div
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : labelling.label}
        {...props}
        ref={composedRef}
        id={listboxId}
        role="listbox"
        // Browsers make a scrolling list a tab stop; focus stays in the input
        tabIndex={-1}
        onMouseDown={(event) => {
          onMouseDown?.(event);
          event.preventDefault();
        }}
        hidden={!present}
        data-state={state}
        data-slot="combobox-listbox"
        {...variantData(variants)}
        className={slotClass(slots, "listbox", variants, className)}
      >
        {children}
      </div>
    );
  },
);
ComboboxContent.displayName = "ComboboxContent";

export interface ComboboxItemProps extends Omit<HTMLAttributes<HTMLDivElement>, "role"> {
  value: string;
  disabled?: boolean;
  /** Text for filtering and the input; defaults to the item's text content. */
  textValue?: string;
}

const GroupContext = createContext<{
  id: string;
  labelId: string;
  setHasLabel: (has: boolean) => void;
} | null>(null);

export const ComboboxItem = forwardRef<HTMLDivElement, ComboboxItemProps>(
  (
    { value, disabled = false, textValue, id: idProp, className, children, onClick, onPointerMove, onMouseDown, ...props },
    ref,
  ) => {
    const ctx = useComboboxContext("ComboboxItem");
    const groupId = useContext(GroupContext)?.id ?? null;
    const generatedId = useId();
    const id = idProp ?? generatedId;
    const nodeRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, nodeRef);
    const { variants } = ctx;
    useCollectionItem(ctx.collection, { id, value, disabled, textValue, groupId }, nodeRef);

    const isHighlighted = ctx.highlighted === value;
    return (
      // biome-ignore lint/a11y/useKeyWithClickEvents: APG combobox: the input handles the keyboard (aria-activedescendant)
      // biome-ignore lint/a11y/useFocusableInteractive: options are never focused; focus stays in the input
      <div
        {...props}
        ref={composedRef}
        id={id}
        role="option"
        hidden={!ctx.visibleValues.has(value)}
        aria-selected={ctx.selected === value}
        aria-disabled={disabled || undefined}
        data-highlighted={isHighlighted ? "" : undefined}
        data-slot="combobox-option"
        {...variantData(variants)}
        className={slotClass(slots, "option", variants, className)}
        // Keep focus in the input while clicking an item
        onMouseDown={(event) => {
          onMouseDown?.(event);
          event.preventDefault();
        }}
        onPointerMove={(event) => {
          onPointerMove?.(event);
          if (!event.defaultPrevented && !disabled && !isHighlighted) {
            ctx.send(ComboboxEvents.highlight(value));
          }
        }}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented || disabled) return;
          ctx.choose(ctx.visible.find((item) => item.value === value));
        }}
      >
        {children}
      </div>
    );
  },
);
ComboboxItem.displayName = "ComboboxItem";

export type ComboboxGroupProps = Omit<HTMLAttributes<HTMLDivElement>, "role">;

/** A labelled group of items, hidden when none of them match. */
export const ComboboxGroup = forwardRef<HTMLDivElement, ComboboxGroupProps>(
  ({ className, children, ...props }, ref) => {
    const { variants, visibleGroups } = useComboboxContext("ComboboxGroup");
    const id = useId();
    const labelId = `${id}-label`;
    const [hasLabel, setHasLabel] = useState(false);
    const group = useMemo(() => ({ id, labelId, setHasLabel }), [id, labelId]);
    return (
      <GroupContext.Provider value={group}>
        {/* biome-ignore lint/a11y/useSemanticElements: an option group inside a listbox; <fieldset> groups form controls, not options */}
        <div
          aria-labelledby={hasLabel ? labelId : undefined}
          {...props}
          ref={ref}
          role="group"
          hidden={!visibleGroups.has(id)}
          data-slot="combobox-group"
          {...variantData(variants)}
          className={slotClass(slots, "group", variants, className)}
        >
          {children}
        </div>
      </GroupContext.Provider>
    );
  },
);
ComboboxGroup.displayName = "ComboboxGroup";

export type ComboboxLabelProps = HTMLAttributes<HTMLDivElement>;

/** A group's heading; names the surrounding `ComboboxGroup`. */
export const ComboboxLabel = forwardRef<HTMLDivElement, ComboboxLabelProps>(
  ({ className, ...props }, ref) => {
    const { variants } = useComboboxContext("ComboboxLabel");
    const group = useContext(GroupContext);
    const setHasLabel = group?.setHasLabel;
    useIsomorphicLayoutEffect(() => {
      if (!setHasLabel) return;
      setHasLabel(true);
      return () => setHasLabel(false);
    }, [setHasLabel]);
    return (
      <div
        id={group?.labelId}
        {...props}
        ref={ref}
        role="presentation"
        data-slot="combobox-label"
        {...variantData(variants)}
        className={slotClass(slots, "label", variants, className)}
      />
    );
  },
);
ComboboxLabel.displayName = "ComboboxLabel";

export type ComboboxEmptyProps = Omit<HTMLAttributes<HTMLDivElement>, "role">;

/**
 * Announced when the list is open and nothing matches. Place it next to
 * `ComboboxContent`, not inside it (a listbox may only contain options).
 */
export const ComboboxEmpty = forwardRef<HTMLDivElement, ComboboxEmptyProps>(
  ({ className, children = "No results", ...props }, ref) => {
    const { open, visible, variants } = useComboboxContext("ComboboxEmpty");
    const nodeRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, nodeRef);
    const present = open && visible.length === 0;
    useAnchor(present, nodeRef, { root: "combobox" });
    if (!present) return null;
    return (
      <div
        {...props}
        ref={composedRef}
        role="status"
        data-slot="combobox-empty"
        {...variantData(variants)}
        className={slotClass(slots, "empty", variants, className)}
      >
        {children}
      </div>
    );
  },
);
ComboboxEmpty.displayName = "ComboboxEmpty";
