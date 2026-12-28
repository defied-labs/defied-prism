<script setup lang="ts">
/** What the behavior tests render, with apps/vue-demos' components: the CLI's Vue + CSS Modules output. */
import { nextTick, ref, watch } from "vue";

import { Button } from "../../../../apps/vue-demos/src/components/ui/button";
import { Calendar } from "../../../../apps/vue-demos/src/components/ui/calendar";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem } from "../../../../apps/vue-demos/src/components/ui/combobox";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "../../../../apps/vue-demos/src/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "../../../../apps/vue-demos/src/components/ui/drawer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../../apps/vue-demos/src/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "../../../../apps/vue-demos/src/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../../../../apps/vue-demos/src/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../../apps/vue-demos/src/components/ui/tooltip";

/** `place`: inline style of a box around the popup scenes, to put them somewhere awkward */
defineProps<{ name: string; place?: string }>();
const clicks = ref(0);
const text = ref("");
const open = ref(false);
const search = ref<HTMLInputElement>();
// The app moves focus itself once the dialog closes
watch(open, (isOpen) => {
  if (!isOpen) void nextTick(() => search.value?.focus());
});
const FRUITS = [
  { id: "a", name: "Apple" },
  { id: "b", name: "Banana" },
  { id: "c", name: "Cherry" },
];
const fruits = ref(FRUITS);
const fruit = ref<string | null>("a");
const submitted = ref("");
function submit(event: Event) {
  submitted.value = `sent:${new FormData(event.currentTarget as HTMLFormElement).get("fruit")}`;
}
const long = [...FRUITS, ...Array.from({ length: 40 }, (_, i) => ({ id: String(i), name: `Banana ${i}` }))];
// Text and value controlled; `texts` logs every text the Combobox reports
const fruitText = ref("Apple");
const texts = ref<string[]>([]);
const next = ref<HTMLInputElement>();
function report(text: string) {
  fruitText.value = text;
  texts.value.push(text);
}
function pickAndFocusNext(picked: string | null) {
  fruit.value = picked;
  next.value?.focus();
}
function create() {
  if (fruits.value.some((f) => f.name === fruitText.value)) return;
  fruits.value = [...fruits.value, { id: "new", name: fruitText.value }];
  fruit.value = "new";
}
// A server search: the pick is saved before the value changes
const save = (picked: string | null) => setTimeout(() => (fruit.value = picked), 50);
const vFocus = { mounted: (el: HTMLElement) => el.focus() };
</script>

<template>
  <template v-if="name === 'button'">
    <Button @click="clicks++">Delete</Button><output>{{ clicks }}</output>
  </template>
  <Dialog v-else-if="name === 'dialog'">
    <DialogTrigger>Open</DialogTrigger>
    <DialogContent :close-on-outside-click="!text" :close-on-escape="text !== 'locked'">
      <DialogTitle>Edit</DialogTitle>
      <input aria-label="First" />
      <input v-model="text" aria-label="Second" />
      <Select>
        <SelectTrigger aria-label="Fruit" />
        <SelectContent>
          <SelectItem value="a">Apple</SelectItem>
          <SelectItem value="b">Banana</SelectItem>
          <SelectItem value="c">Cherry</SelectItem>
        </SelectContent>
      </Select>
      <DialogClose>Done</DialogClose>
    </DialogContent>
  </Dialog>
  <Drawer v-else-if="name === 'drawer'">
    <DrawerTrigger>Open</DrawerTrigger>
    <DrawerContent :close-on-outside-click="!text" :close-on-escape="text !== 'locked'">
      <DrawerTitle>Edit</DrawerTitle>
      <input aria-label="First" />
      <input v-model="text" aria-label="Second" />
      <DrawerClose>Done</DrawerClose>
    </DrawerContent>
  </Drawer>
  <Dialog v-else-if="name === 'dialog-open'" default-open>
    <DialogContent><DialogTitle>Welcome</DialogTitle><input aria-label="Name" /></DialogContent>
  </Dialog>
  <Drawer v-else-if="name === 'drawer-open'" default-open>
    <DrawerContent><DrawerTitle>Welcome</DrawerTitle><input aria-label="Name" /></DrawerContent>
  </Drawer>
  <Dialog v-else-if="name === 'dialog-autofocus'">
    <DialogTrigger>Open</DialogTrigger>
    <DialogContent>
      <DialogTitle>Edit</DialogTitle><input aria-label="First" /><input v-focus aria-label="Second" />
    </DialogContent>
  </Dialog>
  <Drawer v-else-if="name === 'drawer-autofocus'">
    <DrawerTrigger>Open</DrawerTrigger>
    <DrawerContent>
      <DrawerTitle>Edit</DrawerTitle><input aria-label="First" /><input v-focus aria-label="Second" />
    </DrawerContent>
  </Drawer>
  <!-- "locked": the value is controlled and the app refuses changes -->
  <form v-else-if="name === 'combobox-form' || name === 'combobox-locked'" @submit.prevent="submit">
    <Combobox name="fruit" :model-value="fruit" @update:model-value="name === 'combobox-form' && (fruit = $event)">
      <ComboboxInput aria-label="Fruit" />
      <ComboboxContent><ComboboxItem v-for="f in fruits" :key="f.id" :value="f.id">{{ f.name }}</ComboboxItem></ComboboxContent>
    </Combobox>
    <button type="button" @click="fruit = 'd'">Pick Date</button>
    <button type="button" @click="fruits = [...FRUITS, { id: 'd', name: 'Date' }]">Load Date</button>
    <button type="button" @click="fruits = []">Unload</button>
    <button type="button" @click="fruit = null">Reset</button>
    <button type="submit">Send</button>
    <output>{{ submitted }}</output>
  </form>
  <template v-else-if="name === 'combobox-focus-next'">
    <Combobox :model-value="fruit" :input-value="fruitText" @update:model-value="pickAndFocusNext" @update:input-value="report">
      <ComboboxInput aria-label="Fruit" />
      <ComboboxContent><ComboboxItem v-for="f in fruits" :key="f.id" :value="f.id">{{ f.name }}</ComboboxItem></ComboboxContent>
    </Combobox>
    <input ref="next" aria-label="Next" /><output>{{ `${fruit}|${texts.join()}` }}</output>
  </template>
  <template v-else-if="name === 'combobox-create'">
    <Combobox v-model="fruit" :input-value="fruitText" @update:input-value="report">
      <ComboboxInput aria-label="Fruit" @blur="create" />
      <ComboboxContent><ComboboxItem v-for="f in fruits" :key="f.id" :value="f.id">{{ f.name }}</ComboboxItem></ComboboxContent>
    </Combobox>
    <input aria-label="Next" /><output>{{ `${fruit}|${texts.join()}` }}</output>
  </template>
  <template v-else-if="name === 'combobox-search'">
    <Combobox :model-value="fruit" :filter="false" @update:model-value="save" @update:input-value="fruits = []">
      <ComboboxInput aria-label="Fruit" />
      <ComboboxContent><ComboboxItem v-for="f in fruits" :key="f.id" :value="f.id">{{ f.name }}</ComboboxItem></ComboboxContent>
    </Combobox>
    <output>{{ fruit }}</output>
  </template>
  <template v-else-if="name === 'combobox-long'">
    <Combobox v-model="fruit">
      <ComboboxInput aria-label="Fruit" />
      <button type="button" @click="fruit = null">Clear</button>
      <ComboboxContent><ComboboxItem v-for="f in long" :key="f.id" :value="f.id">{{ f.name }}</ComboboxItem></ComboboxContent>
    </Combobox>
    <button type="button" @click="fruit = 'c'">Pick Cherry</button><output>{{ fruit ?? "none" }}</output>
  </template>
  <Dialog v-else-if="name === 'dialog-nested'" v-model:open="open">
    <DialogTrigger>Open</DialogTrigger>
    <DialogContent>
      <DialogTitle>Outer</DialogTitle>
      <Dialog>
        <DialogTrigger>More</DialogTrigger>
        <DialogContent><DialogTitle>Inner</DialogTitle><button type="button" @click="open = false">Close all</button></DialogContent>
      </Dialog>
    </DialogContent>
  </Dialog>
  <template v-else-if="name === 'dialog-mounted'">
    <button type="button" @click="open = true">Open</button>
    <Dialog v-if="open" v-model:open="open">
      <DialogContent><DialogTitle>Mounted</DialogTitle><input aria-label="Name" /></DialogContent>
    </Dialog>
  </template>
  <template v-else-if="name === 'dialog-then-search'">
    <Dialog v-model:open="open">
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent><DialogTitle>Edit</DialogTitle><input aria-label="Name" /></DialogContent>
    </Dialog>
    <input ref="search" aria-label="Search" />
  </template>
  <Calendar v-else-if="name === 'calendar'" />
  <Calendar v-else-if="name === 'calendar-value'" default-value="2026-03-10" />
  <div v-else data-testid="place" :style="place">
    <Select v-if="name === 'select'">
      <SelectTrigger aria-label="Fruit" />
      <SelectContent>
        <SelectItem value="a">Apple</SelectItem>
        <SelectItem value="b">Banana</SelectItem>
        <SelectItem value="c">Cherry</SelectItem>
      </SelectContent>
    </Select>
    <DropdownMenu v-else-if="name === 'menu'">
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>One</DropdownMenuItem>
        <DropdownMenuItem>Two</DropdownMenuItem>
        <DropdownMenuItem>Three</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Combobox v-else-if="name === 'combobox'">
      <ComboboxInput aria-label="Fruit" />
      <ComboboxContent>
        <ComboboxItem value="a">Apple</ComboboxItem>
        <ComboboxItem value="b">Banana</ComboboxItem>
        <ComboboxItem value="c">Cherry</ComboboxItem>
      </ComboboxContent>
    </Combobox>
    <Popover v-else-if="name === 'popover'">
      <PopoverTrigger>Info</PopoverTrigger>
      <PopoverContent><button type="button">Inside</button></PopoverContent>
    </Popover>
    <Tooltip v-else-if="name === 'tooltip'" :open-delay="0">
      <TooltipTrigger>Help</TooltipTrigger>
      <TooltipContent side="bottom">Explains it</TooltipContent>
    </Tooltip>
    <Popover v-else-if="name === 'popover-dialog'">
      <PopoverTrigger>Info</PopoverTrigger>
      <PopoverContent>
        <div style="height: 150px">
          <Dialog>
            <DialogTrigger>Delete</DialogTrigger>
            <DialogContent><DialogTitle>Sure?</DialogTitle><DialogClose>Yes</DialogClose></DialogContent>
          </Dialog>
        </div>
      </PopoverContent>
    </Popover>
    <Popover v-else-if="name === 'popover-arrow'">
      <PopoverTrigger>Info</PopoverTrigger>
      <PopoverContent>
        <span data-testid="arrow" style="position: absolute; top: -8px; left: 20px; width: 10px; height: 8px" />
        <div style="height: 60px">Text</div>
      </PopoverContent>
    </Popover>
    <Popover v-else-if="name === 'popover-right'">
      <PopoverTrigger>Info</PopoverTrigger>
      <PopoverContent side="right"><div style="width: 220px">Text</div></PopoverContent>
    </Popover>
    <Tooltip v-else-if="name === 'tooltip-right'" :open-delay="0">
      <TooltipTrigger>Help</TooltipTrigger>
      <TooltipContent side="right">A longer explanation of what this does</TooltipContent>
    </Tooltip>
    <DropdownMenu v-else-if="name === 'menu-styled'">
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent style="margin-top: 20px"><DropdownMenuItem>One</DropdownMenuItem></DropdownMenuContent>
    </DropdownMenu>
    <Select v-else-if="name === 'select-long'" default-value="8">
      <SelectTrigger aria-label="Number" />
      <SelectContent>
        <SelectItem v-for="i in 30" :key="i" :value="String(i)">Option {{ i }}</SelectItem>
      </SelectContent>
    </Select>
    <Combobox v-else-if="name === 'combobox-empty'">
      <ComboboxInput aria-label="Fruit" />
      <ComboboxContent><ComboboxItem value="a">Apple</ComboboxItem></ComboboxContent>
      <ComboboxEmpty>No results</ComboboxEmpty>
    </Combobox>
  </div>
</template>
