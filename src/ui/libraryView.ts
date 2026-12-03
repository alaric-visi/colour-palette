import type { LibraryStore } from "../library/db";
import { filterPalettes, newId, parseTags, suggestName, type SavedPalette } from "../library/model";
import type { Palette, PaletteState } from "../types";
import { getLocale, localise, t } from "../i18n";
import { h } from "./dom";
import { harmonyLabel } from "./harmonyPicker";
import { icon, ICONS } from "./icons";
import { createModal } from "./modal";
import type { ToastAction } from "./notification";

export interface LibraryDeps {
  readonly store: LibraryStore;
  /** The palette on screen, its state, and its shareable/canonical keys. */
  current(): { state: PaletteState; palette: Palette; search: string; key: string };
  onOpen(entry: SavedPalette): void;
  notify(message: string, action?: ToastAction): void;
  /** Called whenever the library changes (to update the Save button and count). */
  onChange(): void;
  /** Called after a new palette is saved (for usage statistics). */
  onSaved?(): void;
}

export interface Library {
  openDrawer(): void;
  /** Save the current palette (or edit it, if it's already saved). */
  openSave(): void;
  /** The saved entry matching the palette on screen, if any. */
  findByKey(key: string): SavedPalette | undefined;
  readonly count: number;
  readonly isOpen: boolean;
}

const dateFormat = (): Intl.DateTimeFormat => new Intl.DateTimeFormat(getLocale(), { day: "numeric", month: "short", year: "numeric" });

const wording = () => ({ join: (a: string, b: string) => t("save.nameJoin", { first: a, second: b }), untitled: t("save.untitled"), localise });

function thumb(colours: readonly string[], className: string): HTMLElement {
  const el = h("span", { className }, { "aria-hidden": "true" });
  for (const c of colours) {
    const s = document.createElement("span");
    s.style.backgroundColor = c;
    el.append(s);
  }
  return el;
}

export async function createLibrary(deps: LibraryDeps): Promise<Library> {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const drawer = createModal($("libraryOverlay"), $("libraryClose"));
  const saveModal = createModal($("saveOverlay"), $("saveClose"));
  const list = $<HTMLUListElement>("libraryList");
  const empty = $<HTMLParagraphElement>("libraryEmpty");
  const search = $<HTMLInputElement>("librarySearch");
  const favToggle = $<HTMLButtonElement>("libraryFavourites");
  const form = $<HTMLFormElement>("saveForm");
  const nameInput = $<HTMLInputElement>("saveName");
  const tagsInput = $<HTMLInputElement>("saveTags");
  const favInput = $<HTMLInputElement>("saveFavourite");
  const saveTitle = $<HTMLHeadingElement>("saveTitle");
  const saveSubmit = $<HTMLButtonElement>("saveSubmit");
  const saveThumb = $<HTMLDivElement>("saveThumb");

  if (deps.store.kind === "memory") {
    $("libraryStorageNote").hidden = false;
    $("saveStorageNote").hidden = false;
  }

  let items: SavedPalette[] = await deps.store.list().catch(() => []);
  let favouritesOnly = false;
  /** The entry being edited, or null when saving a new palette. */
  let editing: SavedPalette | null = null;
  /** Most recent deletion, offered as an inline Undo inside the drawer. */
  let lastDeleted: SavedPalette | null = null;

  async function put(entry: SavedPalette): Promise<void> {
    items = [...items.filter((p) => p.id !== entry.id), entry];
    renderList();
    deps.onChange();
    try {
      await deps.store.put(entry);
    } catch {
      deps.notify(t("save.failed"));
    }
  }

  async function remove(entry: SavedPalette): Promise<void> {
    items = items.filter((p) => p.id !== entry.id);
    lastDeleted = entry;
    renderList();
    deps.onChange();
    await deps.store.remove(entry.id).catch(() => undefined);
  }

  function deletedRow(entry: SavedPalette): HTMLElement {
    const undo = h("button", { className: "link-btn", textContent: t("library.undo") }, { type: "button", "aria-label": t("library.undo.aria", { name: entry.name }) });
    undo.addEventListener("click", () => {
      lastDeleted = null;
      void put(entry).then(() => list.querySelector<HTMLElement>(".lib-open")?.focus());
    });
    return h("li", { className: "lib-deleted" }, {}, [h("span", { textContent: t("library.deleted", { name: entry.name }) }, { role: "status" }), undo]);
  }

  function renderList(): void {
    const visible = filterPalettes(items, search.value, favouritesOnly);
    list.replaceChildren(
      ...(lastDeleted ? [deletedRow(lastDeleted)] : []),
      ...visible.map((p) => {
        const meta = t("library.meta", { harmony: harmonyLabel(p.harmony), date: dateFormat().format(p.updatedAt) });
        const open = h("button", { className: "lib-open" }, { type: "button" }, [
          thumb(p.colours, "lib-thumb"),
          h("span", { className: "lib-text" }, {}, [
            h("span", { className: "lib-name" }, {}, [h("span", { className: "visually-hidden", textContent: t("library.open") }), document.createTextNode(p.name)]),
            h("span", { className: "lib-meta", textContent: meta }),
            ...(p.tags.length ? [h("span", { className: "lib-tags" }, {}, p.tags.map((t) => h("span", { className: "lib-tag", textContent: t })))] : []),
          ]),
        ]);
        open.addEventListener("click", () => {
          drawer.close();
          deps.onOpen(p);
        });

        const fav = h("button", { className: "icon-btn lib-fav" }, { type: "button", "aria-pressed": String(p.favourite), "aria-label": t("library.favourite", { name: p.name }), title: t(p.favourite ? "library.favourite.remove" : "library.favourite.add") }, [
          icon(p.favourite ? ICONS.starFilled : ICONS.star),
        ]);
        fav.addEventListener("click", () => void put({ ...p, favourite: !p.favourite, updatedAt: p.updatedAt }));

        const edit = h("button", { className: "icon-btn" }, { type: "button", "aria-label": t("library.edit", { name: p.name }), title: t("library.edit.title") }, [icon(ICONS.edit)]);
        edit.addEventListener("click", () => {
          drawer.close();
          openSaveFor(p);
        });

        const del = h("button", { className: "icon-btn" }, { type: "button", "aria-label": t("library.delete", { name: p.name }), title: t("library.delete.title") }, [icon(ICONS.trash)]);
        del.addEventListener("click", () => {
          // Focus the Undo that replaces the item, so keyboard users can reverse it at once.
          void remove(p).then(() => list.querySelector<HTMLElement>(".lib-deleted .link-btn")?.focus());
        });

        return h("li", { className: "lib-item" }, {}, [open, h("span", { className: "lib-actions" }, {}, [fav, edit, del])]);
      }),
    );

    empty.hidden = visible.length > 0 || lastDeleted !== null;
    if (items.length === 0) empty.textContent = t("library.empty");
    else if (favouritesOnly && !search.value) empty.textContent = t("library.empty.favourites");
    else empty.textContent = t("library.empty.search", { query: search.value });
  }

  function openSaveFor(entry: SavedPalette | null): void {
    editing = entry;
    const { palette } = deps.current();
    nameInput.value = entry?.name ?? suggestName(palette, wording());
    tagsInput.value = entry?.tags.join(", ") ?? "";
    favInput.checked = entry?.favourite ?? false;
    saveTitle.textContent = t(entry ? "save.title.edit" : "save.title");
    saveSubmit.textContent = t(entry ? "save.submit.edit" : "save.submit");
    saveThumb.replaceChildren(thumb(entry?.colours ?? palette.map((c) => c.hex), "save-thumb-strip"));
    saveModal.open(nameInput);
    nameInput.select();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = nameInput.value.trim() || t("save.untitled");
    const now = Date.now();
    let entry: SavedPalette;
    if (editing) {
      entry = { ...editing, name, tags: parseTags(tagsInput.value), favourite: favInput.checked, updatedAt: now };
    } else {
      const { state, palette, search: s, key } = deps.current();
      entry = {
        id: newId(),
        name,
        tags: parseTags(tagsInput.value),
        favourite: favInput.checked,
        search: s,
        key,
        colours: palette.map((c) => c.hex),
        harmony: state.harmony,
        createdAt: now,
        updatedAt: now,
      };
    }
    const wasEditing = editing !== null;
    if (!wasEditing) deps.onSaved?.();
    saveModal.close();
    void put(entry);
    deps.notify(t(wasEditing ? "save.updated" : "save.saved", { name: entry.name }), wasEditing ? undefined : { label: t("save.openLibrary"), onClick: () => openDrawer() });
  });
  $("saveCancel").addEventListener("click", () => saveModal.close());

  search.addEventListener("input", renderList);
  favToggle.addEventListener("click", () => {
    favouritesOnly = !favouritesOnly;
    favToggle.setAttribute("aria-pressed", String(favouritesOnly));
    renderList();
  });

  function openDrawer(): void {
    lastDeleted = null;
    renderList();
    drawer.open(search);
  }

  renderList();

  return {
    openDrawer,
    openSave() {
      openSaveFor(items.find((p) => p.key === deps.current().key) ?? null);
    },
    findByKey: (key) => items.find((p) => p.key === key),
    get count() {
      return items.length;
    },
    get isOpen() {
      return drawer.isOpen || saveModal.isOpen;
    },
  };
}
