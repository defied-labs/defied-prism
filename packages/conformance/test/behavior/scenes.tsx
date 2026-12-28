/** What the behavior tests render, with apps/web's components: the CLI's React + Tailwind output. */
import { StrictMode, useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";

import { Button } from "../../../../apps/web/src/components/ui/Button";
import { Calendar } from "../../../../apps/web/src/components/ui/Calendar";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem } from "../../../../apps/web/src/components/ui/Combobox";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "../../../../apps/web/src/components/ui/Dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "../../../../apps/web/src/components/ui/Drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../../../apps/web/src/components/ui/DropdownMenu";
import { Popover, PopoverContent, PopoverTrigger } from "../../../../apps/web/src/components/ui/Popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../../../../apps/web/src/components/ui/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../../apps/web/src/components/ui/Tooltip";

function DeleteButton() {
  const [clicks, setClicks] = useState(0);
  return (
    <>
      <Button onClick={() => setClicks(clicks + 1)}>Delete</Button>
      <output>{clicks}</output>
    </>
  );
}

function FormDialog() {
  const [text, setText] = useState("");
  return (
    <Dialog>
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent closeOnOutsideClick={!text} closeOnEscape={text !== "locked"}>
        <DialogTitle>Edit</DialogTitle>
        <input aria-label="First" />
        <input aria-label="Second" value={text} onChange={(event) => setText(event.target.value)} />
        <Fruit />
        <DialogClose>Done</DialogClose>
      </DialogContent>
    </Dialog>
  );
}

function FormDrawer() {
  const [text, setText] = useState("");
  return (
    <Drawer>
      <DrawerTrigger>Open</DrawerTrigger>
      <DrawerContent closeOnOutsideClick={!text} closeOnEscape={text !== "locked"}>
        <DrawerTitle>Edit</DrawerTitle>
        <input aria-label="First" />
        <input aria-label="Second" value={text} onChange={(event) => setText(event.target.value)} />
        <DrawerClose>Done</DrawerClose>
      </DrawerContent>
    </Drawer>
  );
}

/** Closes the outer dialog from the inner one, which is still open then */
function NestedDialogs() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent>
        <DialogTitle>Outer</DialogTitle>
        <Dialog>
          <DialogTrigger>More</DialogTrigger>
          <DialogContent>
            <DialogTitle>Inner</DialogTitle>
            <button type="button" onClick={() => setOpen(false)}>
              Close all
            </button>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

/** Only rendered while open, so StrictMode traps focus, releases it, and traps it again */
function MountedDialog() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent>
            <DialogTitle>Mounted</DialogTitle>
            <input aria-label="Name" />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/** The app moves focus itself once the dialog closes */
function DialogThenSearch() {
  const [open, setOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) search.current?.focus();
    wasOpen.current = open;
  }, [open]);
  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogTitle>Edit</DialogTitle>
          <input aria-label="Name" />
        </DialogContent>
      </Dialog>
      <input ref={search} aria-label="Search" />
    </>
  );
}

const FRUITS = [
  { id: "a", name: "Apple" },
  { id: "b", name: "Banana" },
  { id: "c", name: "Cherry" },
];

/**
 * A Combobox in a form, with the ways an app can drive it. `locked`: its value
 * is controlled and the app refuses changes.
 */
function FruitForm({ locked = false }: { locked?: boolean }) {
  const [value, setValue] = useState<string | null>("a");
  const [fruits, setFruits] = useState(FRUITS);
  const [submitted, setSubmitted] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(`sent:${new FormData(event.currentTarget).get("fruit")}`);
      }}
    >
      <Combobox name="fruit" value={value} onValueChange={locked ? undefined : setValue}>
        <ComboboxInput aria-label="Fruit" />
        <ComboboxContent>
          {fruits.map(({ id, name }) => (
            <ComboboxItem key={id} value={id}>
              {name}
            </ComboboxItem>
          ))}
        </ComboboxContent>
      </Combobox>
      <button type="button" onClick={() => setValue("d")}>
        Pick Date
      </button>
      <button type="button" onClick={() => setFruits([...FRUITS, { id: "d", name: "Date" }])}>
        Load Date
      </button>
      <button type="button" onClick={() => setFruits([])}>
        Unload
      </button>
      <button type="button" onClick={() => setValue(null)}>
        Reset
      </button>
      <button type="submit">Send</button>
      <output>{submitted}</output>
    </form>
  );
}

const fruitItems = (fruits: typeof FRUITS) =>
  fruits.map(({ id, name }) => (
    <ComboboxItem key={id} value={id}>
      {name}
    </ComboboxItem>
  ));

/** Text and value controlled; `texts` logs every text the Combobox reports */
function ControlledFruit({ onPick = "nothing", creatable = false }: { onPick?: "nothing" | "focus next"; creatable?: boolean }) {
  const [value, setValue] = useState<string | null>("a");
  const [text, setText] = useState("Apple");
  const [texts, setTexts] = useState<string[]>([]);
  const [fruits, setFruits] = useState(FRUITS);
  const next = useRef<HTMLInputElement>(null);
  const report = (reported: string) => {
    setText(reported);
    setTexts((all) => [...all, reported]);
  };
  const create = () => {
    if (!creatable || fruits.some(({ name }) => name === text)) return;
    setFruits([...fruits, { id: "new", name: text }]);
    setValue("new");
  };
  return (
    <>
      <Combobox
        value={value}
        onValueChange={(picked) => {
          setValue(picked);
          if (onPick === "focus next") next.current?.focus();
        }}
        inputValue={text}
        onInputValueChange={report}
      >
        <ComboboxInput aria-label="Fruit" onBlur={create} />
        <ComboboxContent>{fruitItems(fruits)}</ComboboxContent>
      </Combobox>
      <input ref={next} aria-label="Next" />
      <output>{`${value}|${texts.join()}`}</output>
    </>
  );
}

/** A server search: results go while loading, and the pick is saved before `value` changes */
function SearchedFruit() {
  const [value, setValue] = useState<string | null>("a");
  const [fruits, setFruits] = useState(FRUITS);
  return (
    <>
      <Combobox
        value={value}
        onValueChange={(picked) => setTimeout(() => setValue(picked), 50)}
        onInputValueChange={() => setFruits([])}
        filter={false}
      >
        <ComboboxInput aria-label="Fruit" />
        <ComboboxContent>{fruitItems(fruits)}</ComboboxContent>
      </Combobox>
      <output>{value}</output>
    </>
  );
}

/** More items than fit, and a button inside the Combobox that clears it */
function LongFruit() {
  const [value, setValue] = useState<string | null>("a");
  const many = Array.from({ length: 40 }, (_, i) => ({ id: String(i), name: `Banana ${i}` }));
  return (
    <>
      <Combobox value={value} onValueChange={setValue}>
        <ComboboxInput aria-label="Fruit" />
        <button type="button" onClick={() => setValue(null)}>
          Clear
        </button>
        <ComboboxContent>{fruitItems([...FRUITS, ...many])}</ComboboxContent>
      </Combobox>
      <button type="button" onClick={() => setValue("c")}>
        Pick Cherry
      </button>
      <output>{value ?? "none"}</output>
    </>
  );
}

const Fruit = () => (
  <Select>
    <SelectTrigger aria-label="Fruit" />
    <SelectContent>
      <SelectItem value="a">Apple</SelectItem>
      <SelectItem value="b">Banana</SelectItem>
      <SelectItem value="c">Cherry</SelectItem>
    </SelectContent>
  </Select>
);

const Menu = () => (
  <DropdownMenu>
    <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuItem>One</DropdownMenuItem>
      <DropdownMenuItem>Two</DropdownMenuItem>
      <DropdownMenuItem>Three</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

const popups: Record<string, () => ReactNode> = {
  select: Fruit,
  menu: Menu,
  combobox: () => (
    <Combobox>
      <ComboboxInput aria-label="Fruit" />
      <ComboboxContent>
        <ComboboxItem value="a">Apple</ComboboxItem>
        <ComboboxItem value="b">Banana</ComboboxItem>
        <ComboboxItem value="c">Cherry</ComboboxItem>
      </ComboboxContent>
    </Combobox>
  ),
  popover: () => (
    <Popover>
      <PopoverTrigger>Info</PopoverTrigger>
      <PopoverContent>
        <button type="button">Inside</button>
      </PopoverContent>
    </Popover>
  ),
  tooltip: () => (
    <Tooltip openDelay={0}>
      <TooltipTrigger>Help</TooltipTrigger>
      <TooltipContent side="bottom">Explains it</TooltipContent>
    </Tooltip>
  ),
};

const awkwardPopups: Record<string, () => ReactNode> = {
  "popover-dialog": () => (
    <Popover>
      <PopoverTrigger>Info</PopoverTrigger>
      <PopoverContent>
        <div style={{ height: 150 }}>
          <Dialog>
            <DialogTrigger>Delete</DialogTrigger>
            <DialogContent>
              <DialogTitle>Sure?</DialogTitle>
              <DialogClose>Yes</DialogClose>
            </DialogContent>
          </Dialog>
        </div>
      </PopoverContent>
    </Popover>
  ),
  "popover-arrow": () => (
    <Popover>
      <PopoverTrigger>Info</PopoverTrigger>
      <PopoverContent>
        <span data-testid="arrow" style={{ position: "absolute", top: -8, left: 20, width: 10, height: 8 }} />
        <div style={{ height: 60 }}>Text</div>
      </PopoverContent>
    </Popover>
  ),
  "popover-right": () => (
    <Popover>
      <PopoverTrigger>Info</PopoverTrigger>
      <PopoverContent side="right">
        <div style={{ width: 220 }}>Text</div>
      </PopoverContent>
    </Popover>
  ),
  "tooltip-right": () => (
    <Tooltip openDelay={0}>
      <TooltipTrigger>Help</TooltipTrigger>
      <TooltipContent side="right">A longer explanation of what this does</TooltipContent>
    </Tooltip>
  ),
  "menu-styled": () => (
    <DropdownMenu>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent style={{ marginTop: 20 }}>
        <DropdownMenuItem>One</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
  "select-long": () => (
    <Select defaultValue="8">
      <SelectTrigger aria-label="Number" />
      <SelectContent>
        {Array.from({ length: 30 }, (_, i) => (
          <SelectItem key={i} value={String(i + 1)}>{`Option ${i + 1}`}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
  "combobox-empty": () => (
    <Combobox>
      <ComboboxInput aria-label="Fruit" />
      <ComboboxContent>
        <ComboboxItem value="a">Apple</ComboboxItem>
      </ComboboxContent>
      <ComboboxEmpty>No results</ComboboxEmpty>
    </Combobox>
  ),
};

const scenes: Record<string, () => ReactNode> = {
  button: () => <DeleteButton />,
  dialog: () => <FormDialog />,
  drawer: () => <FormDrawer />,
  "dialog-open": () => (
    <Dialog defaultOpen>
      <DialogContent>
        <DialogTitle>Welcome</DialogTitle>
        <input aria-label="Name" />
      </DialogContent>
    </Dialog>
  ),
  "drawer-open": () => (
    <Drawer defaultOpen>
      <DrawerContent>
        <DrawerTitle>Welcome</DrawerTitle>
        <input aria-label="Name" />
      </DrawerContent>
    </Drawer>
  ),
  "dialog-autofocus": () => (
    <Dialog>
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent>
        <DialogTitle>Edit</DialogTitle>
        <input aria-label="First" />
        {/* biome-ignore lint/a11y/noAutofocus: what is tested */}
        <input aria-label="Second" autoFocus />
      </DialogContent>
    </Dialog>
  ),
  "drawer-autofocus": () => (
    <Drawer>
      <DrawerTrigger>Open</DrawerTrigger>
      <DrawerContent>
        <DrawerTitle>Edit</DrawerTitle>
        <input aria-label="First" />
        {/* biome-ignore lint/a11y/noAutofocus: what is tested */}
        <input aria-label="Second" autoFocus />
      </DrawerContent>
    </Drawer>
  ),
  "combobox-form": () => <FruitForm />,
  "combobox-locked": () => <FruitForm locked />,
  "combobox-focus-next": () => <ControlledFruit onPick="focus next" />,
  "combobox-create": () => <ControlledFruit creatable />,
  "combobox-search": () => <SearchedFruit />,
  "combobox-long": () => <LongFruit />,
  "dialog-nested": () => <NestedDialogs />,
  "dialog-mounted": () => <MountedDialog />,
  "dialog-then-search": () => <DialogThenSearch />,
  calendar: () => <Calendar />,
  "calendar-value": () => <Calendar defaultValue="2026-03-10" />,
};

/** `place`: inline style of a box around the popup scenes, to put them somewhere awkward */
export function Scene({ name, place }: { name: string; place?: string }) {
  const Popup = popups[name] ?? awkwardPopups[name];
  if (!Popup) return scenes[name]!();
  return (
    <div data-testid="place" ref={(el) => el?.setAttribute("style", place ?? "")}>
      <Popup />
    </div>
  );
}

export function mount(root: Element, name: string, options: { strict?: boolean; hydrate?: boolean; place?: string }) {
  const scene = <Scene name={name} place={options.place} />;
  const app = options.strict ? <StrictMode>{scene}</StrictMode> : scene;
  // Recoverable errors (a hydration mismatch) go to console.error, as in an app
  if (options.hydrate) hydrateRoot(root, app);
  else createRoot(root).render(app);
}
