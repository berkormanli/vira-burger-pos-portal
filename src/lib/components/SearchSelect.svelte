<script>
  import { ChevronDown } from "lucide-svelte";

  /**
   * A select whose options can be filtered by typing (ARIA combobox +
   * listbox). `groups` is `[{ label, options: [{ value, label }] }]`;
   * `value` holds the chosen option's value, "" when nothing is chosen.
   */
  let {
    value = $bindable(""),
    groups = [],
    placeholder = "Seçin",
    ariaLabel = "",
    emptyText = "Sonuç yok",
  } = $props();

  const uidBase = `ss-${Math.random().toString(36).slice(2, 9)}`;
  const listId = `${uidBase}-list`;

  let input = $state();
  let open = $state(false);
  let query = $state("");
  let activeIndex = $state(-1);

  let allOptions = $derived(groups.flatMap((group) => group.options));
  let selectedLabel = $derived(
    allOptions.find((option) => option.value === value)?.label || "",
  );

  /** Turkish-aware folding: case and diacritics are ignored ("sogan" finds "Soğan"). */
  function fold(text) {
    return String(text || "")
      .toLocaleLowerCase("tr-TR")
      .replace(/[çğıöşüâîû]/g, (char) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" })[char])
      .normalize("NFD")
      .replace(/\p{M}/gu, "");
  }

  let filteredGroups = $derived.by(() => {
    const needle = fold(query.trim());
    return groups
      .map((group) => ({
        label: group.label,
        options: needle
          ? group.options.filter((option) => fold(option.label).includes(needle))
          : group.options,
      }))
      .filter((group) => group.options.length);
  });

  /** Options in display order, for keyboard navigation. */
  let flat = $derived(filteredGroups.flatMap((group) => group.options));

  function optionId(index) {
    return `${uidBase}-opt-${index}`;
  }

  function openList() {
    if (open) return;
    open = true;
    query = "";
    activeIndex = Math.max(0, flat.findIndex((option) => option.value === value));
  }

  function closeList() {
    open = false;
    query = "";
    activeIndex = -1;
  }

  function choose(option) {
    value = option.value;
    closeList();
  }

  function scrollActiveIntoView() {
    queueMicrotask(() => {
      document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: "nearest" });
    });
  }

  function onKeydown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openList();
        return;
      }
      if (!flat.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      activeIndex = (activeIndex + step + flat.length) % flat.length;
      scrollActiveIntoView();
    } else if (event.key === "Enter") {
      if (open && flat[activeIndex]) {
        event.preventDefault();
        choose(flat[activeIndex]);
      }
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        closeList();
      }
    } else if (event.key === "Tab") {
      closeList();
    }
  }

  function onInput(event) {
    query = event.currentTarget.value;
    open = true;
    activeIndex = flat.length ? 0 : -1;
  }
</script>

<div class="search-select" class:open>
  <input
    bind:this={input}
    class="input"
    type="text"
    role="combobox"
    autocomplete="off"
    spellcheck="false"
    aria-label={ariaLabel}
    aria-autocomplete="list"
    aria-expanded={open}
    aria-controls={listId}
    aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
    placeholder={open && selectedLabel ? selectedLabel : placeholder}
    value={open ? query : selectedLabel}
    onfocus={openList}
    onclick={openList}
    oninput={onInput}
    onkeydown={onKeydown}
    onblur={closeList}
  />
  <ChevronDown class="chevron" size={16} aria-hidden="true" />

  {#if open}
    <div class="list" id={listId} role="listbox" aria-label={ariaLabel}>
      {#each filteredGroups as group (group.label)}
        <div role="group" aria-label={group.label}>
          <div class="group-label" aria-hidden="true">{group.label}</div>
          {#each group.options as option (option.value)}
            {@const index = flat.indexOf(option)}
            <!-- Keyboard selection happens on the combobox input (aria-activedescendant). -->
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <div
              id={optionId(index)}
              class="option"
              class:active={index === activeIndex}
              class:selected={option.value === value}
              role="option"
              aria-selected={option.value === value}
              tabindex="-1"
              onpointerdown={(event) => event.preventDefault()}
              onpointermove={() => (activeIndex = index)}
              onclick={() => choose(option)}
            >
              {option.label}
            </div>
          {/each}
        </div>
      {:else}
        <div class="empty">{emptyText}</div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .search-select {
    position: relative;
    min-width: 0;
  }

  .input {
    padding-right: 34px;
    text-overflow: ellipsis;
    cursor: pointer;
  }

  .open .input { cursor: text; }

  .search-select :global(.chevron) {
    position: absolute;
    right: 10px;
    top: 50%;
    translate: 0 -50%;
    color: var(--fg-muted);
    pointer-events: none;
    transition: rotate 0.15s;
  }

  .open :global(.chevron) { rotate: 180deg; }

  .list {
    position: absolute;
    z-index: 30;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    min-width: 220px;
    max-height: 280px;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--popover);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-pop);
    padding: 4px;
  }

  .group-label {
    padding: 8px 10px 4px;
    font-size: var(--text-xs);
    font-weight: var(--weight-bold);
    color: var(--fg-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .option {
    padding: 8px 10px;
    min-height: 32px;
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .option.active { background: var(--accent-soft); color: var(--accent-strong); }
  .option.selected { font-weight: var(--weight-bold); }

  .empty {
    padding: 10px;
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }
</style>
