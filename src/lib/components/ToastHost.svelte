<script>
  import { CircleCheck, CircleAlert, TriangleAlert, Info } from "lucide-svelte";
  import { pos } from "../pos.svelte.js";

  const icons = {
    success: CircleCheck,
    error: CircleAlert,
    warning: TriangleAlert,
    info: Info,
  };

  let stackEl = $state();

  // Toasts live in the top layer as a manual popover, so they also show
  // above open dialogs (payment, receipt). Re-showing it moves it to the top
  // of the top layer whenever a new toast arrives.
  $effect(() => {
    const count = pos.toasts.length;
    if (!stackEl || typeof stackEl.showPopover !== "function") return;
    try {
      if (stackEl.matches(":popover-open")) stackEl.hidePopover();
      if (count) stackEl.showPopover();
    } catch {
      // Older browsers: the fixed stack below the dialogs still works.
    }
  });
</script>

<div class="toast-stack" popover="manual" bind:this={stackEl} aria-live="polite" aria-atomic="false">
  {#each pos.toasts as toast (toast.id)}
    {@const Icon = icons[toast.type] || Info}
    <div class="toast {toast.type}" role={toast.type === "error" ? "alert" : "status"}>
      <Icon />
      <span>{toast.message}</span>
    </div>
  {/each}
</div>

<style>
  .toast-stack[popover] {
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    overflow: visible;
    inset: var(--space-4) auto auto 50%;
    width: max-content;
  }

  .toast-stack[popover]:not(:popover-open) {
    display: none;
  }
</style>
