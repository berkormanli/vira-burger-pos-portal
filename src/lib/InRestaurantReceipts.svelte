<script>
    import {
        ChefHat,
        Plus,
        Minus,
        Trash2,
        ClipboardList,
        Clock3,
        StickyNote,
        CircleAlert,
        CheckCircle2,
    } from "lucide-svelte";
    import { onMount } from "svelte";

    const RECEIPT_STORAGE_KEY = "vira_inhouse_receipts_v1";
    const MENU_STORAGE_KEY = "vira_inhouse_menu_v1";

    const KITCHEN_STATUS_FLOW = [
        { key: "pending", label: "Bekliyor", className: "badge-warning" },
        { key: "preparing", label: "Hazırlanıyor", className: "badge-info" },
        { key: "ready", label: "Hazır", className: "badge-success" },
        { key: "served", label: "Servis Edildi", className: "badge-served" },
    ];

    const DEFAULT_MENU_CATALOG = [
        {
            id: "burgers",
            label: "Burgerler",
            items: [
                {
                    id: "classic-burger",
                    name: "Classic Burger",
                    price: 285,
                    ingredients: [
                        "Brioche ekmek",
                        "Et köfte",
                        "Cheddar",
                        "Turşu",
                        "Domates",
                        "Marul",
                        "Özel sos",
                    ],
                },
                {
                    id: "smash-burger",
                    name: "Smash Burger",
                    price: 305,
                    ingredients: [
                        "Patates ekmeği",
                        "Çift smash köfte",
                        "Cheddar",
                        "Karamelize soğan",
                        "Turşu",
                        "Burger sos",
                    ],
                },
                {
                    id: "chicken-burger",
                    name: "Chicken Burger",
                    price: 265,
                    ingredients: [
                        "Susamlı ekmek",
                        "Çıtır tavuk",
                        "Göbek marul",
                        "Domates",
                        "Mayonez",
                    ],
                },
            ],
        },
        {
            id: "sides",
            label: "Yan Ürünler",
            items: [
                {
                    id: "fries",
                    name: "Parmak Patates",
                    price: 95,
                    ingredients: ["Patates", "Tuz", "Servis sosu"],
                },
                {
                    id: "onion-rings",
                    name: "Soğan Halkası",
                    price: 110,
                    ingredients: ["Soğan halkası", "Pane harcı", "Aioli sos"],
                },
                {
                    id: "nuggets",
                    name: "Tavuk Nugget",
                    price: 125,
                    ingredients: ["Nugget", "Barbekü sos"],
                },
            ],
        },
        {
            id: "drinks",
            label: "İçecekler",
            items: [
                {
                    id: "cola",
                    name: "Kola",
                    price: 55,
                    ingredients: ["330ml kutu içecek"],
                },
                {
                    id: "ayran",
                    name: "Ayran",
                    price: 45,
                    ingredients: ["300ml ayran"],
                },
                {
                    id: "water",
                    name: "Su",
                    price: 25,
                    ingredients: ["500ml su"],
                },
            ],
        },
    ];

    function cloneMenuCatalog(catalog) {
        return (catalog || []).map((category) => ({
            id: category.id,
            label: category.label,
            items: (category.items || []).map((item) => ({
                id: item.id,
                name: item.name,
                price: item.price,
                ingredients: [...(item.ingredients || [])],
            })),
        }));
    }

    function normalizeId(value) {
        return String(value || "")
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, "")
            .replace(/\s+/g, "-")
            .replace(/-+/g, "-")
            .replace(/^-|-$/g, "");
    }

    function ensureUniqueId(baseId, usedIds) {
        let candidate = baseId || "item";

        if (!usedIds.includes(candidate)) {
            return candidate;
        }

        let index = 2;
        while (usedIds.includes(`${candidate}-${index}`)) {
            index += 1;
        }

        return `${candidate}-${index}`;
    }

    function sanitizeIngredientList(rawValue) {
        return String(rawValue || "")
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean);
    }

    function sanitizeMenuCatalog(rawCatalog) {
        if (!Array.isArray(rawCatalog)) {
            return cloneMenuCatalog(DEFAULT_MENU_CATALOG);
        }

        const usedCategoryIds = [];

        const sanitizedCategories = rawCatalog
            .map((rawCategory, categoryIndex) => {
                if (!rawCategory || typeof rawCategory !== "object") {
                    return null;
                }

                const label = String(rawCategory.label || "").trim();
                if (!label) {
                    return null;
                }

                const categoryId = ensureUniqueId(
                    normalizeId(rawCategory.id || label || `kategori-${categoryIndex + 1}`),
                    usedCategoryIds,
                );
                usedCategoryIds.push(categoryId);

                const usedItemIds = [];
                const items = Array.isArray(rawCategory.items)
                    ? rawCategory.items
                          .map((rawItem, itemIndex) => {
                              if (!rawItem || typeof rawItem !== "object") {
                                  return null;
                              }

                              const name = String(rawItem.name || "").trim();
                              if (!name) {
                                  return null;
                              }

                              const itemId = ensureUniqueId(
                                  normalizeId(
                                      rawItem.id || name || `urun-${itemIndex + 1}`,
                                  ),
                                  usedItemIds,
                              );
                              usedItemIds.push(itemId);

                              const numericPrice = Number(rawItem.price);
                              const ingredients = Array.isArray(rawItem.ingredients)
                                  ? rawItem.ingredients
                                        .map((ingredient) =>
                                            String(ingredient || "").trim(),
                                        )
                                        .filter(Boolean)
                                  : [];

                              return {
                                  id: itemId,
                                  name,
                                  price:
                                      Number.isFinite(numericPrice) &&
                                      numericPrice >= 0
                                          ? numericPrice
                                          : 0,
                                  ingredients,
                              };
                          })
                          .filter(Boolean)
                    : [];

                return {
                    id: categoryId,
                    label,
                    items,
                };
            })
            .filter(Boolean);

        if (!sanitizedCategories.length) {
            return cloneMenuCatalog(DEFAULT_MENU_CATALOG);
        }

        return sanitizedCategories;
    }

    function toLineId() {
        if (typeof crypto !== "undefined" && crypto.randomUUID) {
            return crypto.randomUUID();
        }
        return `line-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    }

    let menuCatalog = $state(cloneMenuCatalog(DEFAULT_MENU_CATALOG));
    let selectedCategoryId = $state(DEFAULT_MENU_CATALOG[0].id);
    let isMenuEditMode = $state(false);
    let newCategoryLabel = $state("");
    let newItemName = $state("");
    let newItemPrice = $state("");
    let newItemIngredients = $state("");
    let categoryError = $state("");
    let itemError = $state("");

    let tableNumber = $state("");
    let guestName = $state("");
    let receiptNote = $state("");
    let draftItems = $state([]);
    let kitchenReceipts = $state([]);
    let draftError = $state("");

    let activeCategory = $derived(
        menuCatalog.find((category) => category.id === selectedCategoryId) ||
            menuCatalog[0] ||
            null,
    );
    let activeCategoryItems = $derived(activeCategory?.items || []);
    let draftItemCount = $derived(
        draftItems.reduce((sum, item) => sum + item.quantity, 0),
    );
    let draftTotal = $derived(
        draftItems.reduce((sum, item) => sum + item.quantity * item.price, 0),
    );

    function formatCurrency(amount) {
        return new Intl.NumberFormat("tr-TR", {
            style: "currency",
            currency: "TRY",
        }).format(amount || 0);
    }

    function formatDateTime(value) {
        if (!value) return "-";
        return new Date(value).toLocaleString("tr-TR", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
        });
    }

    function getElapsedLabel(value) {
        if (!value) return "-";

        const minutes = Math.max(
            0,
            Math.floor((Date.now() - new Date(value).getTime()) / 60000),
        );

        if (minutes < 1) return "Az önce";
        if (minutes < 60) return `${minutes} dk önce`;
        const hours = Math.floor(minutes / 60);
        return `${hours} sa önce`;
    }

    function getStatusMeta(statusKey) {
        return (
            KITCHEN_STATUS_FLOW.find((status) => status.key === statusKey) ||
            KITCHEN_STATUS_FLOW[0]
        );
    }

    function getNextStatus(statusKey) {
        const currentIndex = KITCHEN_STATUS_FLOW.findIndex(
            (status) => status.key === statusKey,
        );

        if (
            currentIndex < 0 ||
            currentIndex >= KITCHEN_STATUS_FLOW.length - 1
        ) {
            return null;
        }

        return KITCHEN_STATUS_FLOW[currentIndex + 1];
    }

    function persistKitchenReceipts(nextReceipts) {
        kitchenReceipts = nextReceipts;

        if (typeof window === "undefined") {
            return;
        }

        localStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(nextReceipts));
    }

    function persistMenuCatalog(nextCatalog) {
        const sanitizedCatalog = sanitizeMenuCatalog(nextCatalog);
        menuCatalog = sanitizedCatalog;

        if (!sanitizedCatalog.some((entry) => entry.id === selectedCategoryId)) {
            selectedCategoryId = sanitizedCatalog[0]?.id || "";
        }

        if (typeof window !== "undefined") {
            localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(sanitizedCatalog));
        }
    }

    function sanitizeReceipt(rawReceipt) {
        if (!rawReceipt || typeof rawReceipt !== "object") {
            return null;
        }

        const safeItems = Array.isArray(rawReceipt.items)
            ? rawReceipt.items
                  .filter((item) => item && item.name)
                  .map((item) => ({
                      lineId: item.lineId || toLineId(),
                      productId: item.productId || "",
                      name: item.name,
                      price: Number(item.price) || 0,
                      quantity: Math.max(1, Number(item.quantity) || 1),
                      ingredients: Array.isArray(item.ingredients)
                          ? item.ingredients
                          : [],
                      removedIngredients: Array.isArray(item.removedIngredients)
                          ? item.removedIngredients
                          : [],
                      note: item.note || "",
                  }))
            : [];

        if (!safeItems.length) {
            return null;
        }

        return {
            id: rawReceipt.id || `SALON-${Date.now().toString().slice(-6)}`,
            table: rawReceipt.table || "-",
            guestName: rawReceipt.guestName || "",
            note: rawReceipt.note || "",
            createdAt: rawReceipt.createdAt || new Date().toISOString(),
            status: getStatusMeta(rawReceipt.status).key,
            items: safeItems,
            total: Number(rawReceipt.total) || 0,
        };
    }

    function loadKitchenReceipts() {
        if (typeof window === "undefined") {
            return [];
        }

        try {
            const rawValue = localStorage.getItem(RECEIPT_STORAGE_KEY);
            if (!rawValue) {
                return [];
            }

            const parsed = JSON.parse(rawValue);
            if (!Array.isArray(parsed)) {
                return [];
            }

            return parsed
                .map((receipt) => sanitizeReceipt(receipt))
                .filter(Boolean);
        } catch {
            return [];
        }
    }

    function loadMenuCatalog() {
        if (typeof window === "undefined") {
            return cloneMenuCatalog(DEFAULT_MENU_CATALOG);
        }

        try {
            const rawValue = localStorage.getItem(MENU_STORAGE_KEY);
            if (!rawValue) {
                return cloneMenuCatalog(DEFAULT_MENU_CATALOG);
            }

            const parsed = JSON.parse(rawValue);
            return sanitizeMenuCatalog(parsed);
        } catch {
            return cloneMenuCatalog(DEFAULT_MENU_CATALOG);
        }
    }

    function toggleMenuEditMode() {
        isMenuEditMode = !isMenuEditMode;
        categoryError = "";
        itemError = "";
    }

    function updateActiveCategoryLabel(nextValue) {
        if (!activeCategory) {
            return;
        }

        const label = String(nextValue || "").trim();
        if (!label) {
            categoryError = "Kategori adı boş olamaz.";
            return;
        }

        categoryError = "";
        persistMenuCatalog(
            menuCatalog.map((category) =>
                category.id === activeCategory.id
                    ? { ...category, label }
                    : category,
            ),
        );
    }

    function addMenuCategory() {
        const label = newCategoryLabel.trim();
        if (!label) {
            categoryError = "Yeni kategori adı gerekli.";
            return;
        }

        const usedIds = menuCatalog.map((category) => category.id);
        const nextId = ensureUniqueId(normalizeId(label) || "kategori", usedIds);

        persistMenuCatalog([
            ...menuCatalog,
            {
                id: nextId,
                label,
                items: [],
            },
        ]);

        selectedCategoryId = nextId;
        newCategoryLabel = "";
        categoryError = "";
    }

    function removeActiveCategory() {
        if (!activeCategory) {
            return;
        }

        if (menuCatalog.length <= 1) {
            categoryError = "En az bir kategori kalmalı.";
            return;
        }

        if (!confirm(`'${activeCategory.label}' kategorisini silmek istiyor musunuz?`)) {
            return;
        }

        persistMenuCatalog(
            menuCatalog.filter((category) => category.id !== activeCategory.id),
        );
        categoryError = "";
    }

    function addMenuProduct() {
        if (!activeCategory) {
            return;
        }

        const name = newItemName.trim();
        const numericPrice = Number(newItemPrice);

        if (!name) {
            itemError = "Ürün adı gerekli.";
            return;
        }

        if (!Number.isFinite(numericPrice) || numericPrice < 0) {
            itemError = "Geçerli bir fiyat girin.";
            return;
        }

        const usedIds = activeCategory.items.map((item) => item.id);
        const itemId = ensureUniqueId(normalizeId(name) || "urun", usedIds);
        const ingredients = sanitizeIngredientList(newItemIngredients);

        persistMenuCatalog(
            menuCatalog.map((category) =>
                category.id === activeCategory.id
                    ? {
                          ...category,
                          items: [
                              ...category.items,
                              {
                                  id: itemId,
                                  name,
                                  price: numericPrice,
                                  ingredients,
                              },
                          ],
                      }
                    : category,
            ),
        );

        newItemName = "";
        newItemPrice = "";
        newItemIngredients = "";
        itemError = "";
    }

    function updateMenuProductName(categoryId, itemId, nextValue) {
        const name = String(nextValue || "").trim();

        if (!name) {
            itemError = "Ürün adı boş olamaz.";
            return;
        }

        itemError = "";
        persistMenuCatalog(
            menuCatalog.map((category) =>
                category.id === categoryId
                    ? {
                          ...category,
                          items: category.items.map((item) =>
                              item.id === itemId ? { ...item, name } : item,
                          ),
                      }
                    : category,
            ),
        );
    }

    function updateMenuProductPrice(categoryId, itemId, nextValue) {
        const numericPrice = Number(nextValue);

        if (!Number.isFinite(numericPrice) || numericPrice < 0) {
            itemError = "Fiyat 0 veya daha büyük olmalı.";
            return;
        }

        itemError = "";
        persistMenuCatalog(
            menuCatalog.map((category) =>
                category.id === categoryId
                    ? {
                          ...category,
                          items: category.items.map((item) =>
                              item.id === itemId
                                  ? { ...item, price: numericPrice }
                                  : item,
                          ),
                      }
                    : category,
            ),
        );
    }

    function updateMenuProductIngredients(categoryId, itemId, rawIngredients) {
        const ingredients = sanitizeIngredientList(rawIngredients);

        persistMenuCatalog(
            menuCatalog.map((category) =>
                category.id === categoryId
                    ? {
                          ...category,
                          items: category.items.map((item) =>
                              item.id === itemId
                                  ? { ...item, ingredients }
                                  : item,
                          ),
                      }
                    : category,
            ),
        );
    }

    function removeMenuProduct(categoryId, itemId) {
        if (!confirm("Ürünü menüden silmek istiyor musunuz?")) {
            return;
        }

        persistMenuCatalog(
            menuCatalog.map((category) =>
                category.id === categoryId
                    ? {
                          ...category,
                          items: category.items.filter((item) => item.id !== itemId),
                      }
                    : category,
            ),
        );

        draftItems = draftItems.filter((item) => item.productId !== itemId);
    }

    function addMenuItem(menuItem) {
        draftError = "";
        draftItems = [
            ...draftItems,
            {
                lineId: toLineId(),
                productId: menuItem.id,
                name: menuItem.name,
                price: menuItem.price,
                quantity: 1,
                ingredients: [...(menuItem.ingredients || [])],
                removedIngredients: [],
                note: "",
            },
        ];
    }

    function updateQuantity(lineId, delta) {
        draftItems = draftItems.flatMap((item) => {
            if (item.lineId !== lineId) {
                return [item];
            }

            const nextQuantity = item.quantity + delta;
            if (nextQuantity <= 0) {
                return [];
            }

            return [
                {
                    ...item,
                    quantity: nextQuantity,
                },
            ];
        });
    }

    function removeDraftItem(lineId) {
        draftItems = draftItems.filter((item) => item.lineId !== lineId);
    }

    function toggleIngredient(lineId, ingredient) {
        draftItems = draftItems.map((item) => {
            if (item.lineId !== lineId) {
                return item;
            }

            const isRemoved = item.removedIngredients.includes(ingredient);
            const removedIngredients = isRemoved
                ? item.removedIngredients.filter((entry) => entry !== ingredient)
                : [...item.removedIngredients, ingredient];

            return {
                ...item,
                removedIngredients,
            };
        });
    }

    function updateItemNote(lineId, noteValue) {
        draftItems = draftItems.map((item) =>
            item.lineId === lineId ? { ...item, note: noteValue } : item,
        );
    }

    function clearDraft() {
        tableNumber = "";
        guestName = "";
        receiptNote = "";
        draftItems = [];
        draftError = "";
    }

    function createReceipt() {
        const normalizedTable = tableNumber.trim();

        if (!normalizedTable) {
            draftError = "Lütfen masa numarası girin.";
            return;
        }

        if (!draftItems.length) {
            draftError = "En az bir ürün seçin.";
            return;
        }

        const createdAt = new Date().toISOString();
        const receipt = {
            id: `SALON-${Date.now().toString().slice(-6)}`,
            table: normalizedTable,
            guestName: guestName.trim(),
            note: receiptNote.trim(),
            createdAt,
            status: "pending",
            items: draftItems.map((item) => ({
                lineId: item.lineId,
                productId: item.productId,
                name: item.name,
                price: item.price,
                quantity: item.quantity,
                ingredients: [...item.ingredients],
                removedIngredients: [...item.removedIngredients],
                note: item.note.trim(),
            })),
            total: draftTotal,
        };

        persistKitchenReceipts([receipt, ...kitchenReceipts]);
        clearDraft();
    }

    function updateReceiptStatus(receiptId, statusKey) {
        const status = getStatusMeta(statusKey).key;
        persistKitchenReceipts(
            kitchenReceipts.map((receipt) =>
                receipt.id === receiptId ? { ...receipt, status } : receipt,
            ),
        );
    }

    function progressReceipt(receipt) {
        const nextStatus = getNextStatus(receipt.status);
        if (!nextStatus) {
            return;
        }

        updateReceiptStatus(receipt.id, nextStatus.key);
    }

    function archiveReceipt(receiptId) {
        persistKitchenReceipts(
            kitchenReceipts.filter((receipt) => receipt.id !== receiptId),
        );
    }

    onMount(() => {
        menuCatalog = loadMenuCatalog();
        if (!menuCatalog.some((category) => category.id === selectedCategoryId)) {
            selectedCategoryId = menuCatalog[0]?.id || "";
        }

        kitchenReceipts = loadKitchenReceipts();
    });
</script>

<section class="inhouse-receipts">
    <header class="page-header">
        <div>
            <h2><ChefHat size={24} /> Salon Adisyon Oluştur</h2>
            <p>
                Masadan sipariş al, ürünleri özelleştir, mutfak için fiş oluştur
                ve durumu tek ekrandan takip et.
            </p>
        </div>
    </header>

    <div class="create-grid">
        <article class="menu-panel card">
            <div class="panel-title-row">
                <h3>Menü</h3>
                <div class="menu-title-actions">
                    <span>{activeCategoryItems.length} ürün</span>
                    <button
                        class="btn btn-secondary menu-edit-toggle"
                        onclick={toggleMenuEditMode}
                    >
                        {isMenuEditMode ? "Düzenlemeyi Bitir" : "Menüyü Düzenle"}
                    </button>
                </div>
            </div>

            <div class="category-tabs">
                {#each menuCatalog as category (category.id)}
                    <button
                        class="category-tab"
                        class:active={selectedCategoryId === category.id}
                        onclick={() => (selectedCategoryId = category.id)}
                    >
                        {category.label}
                    </button>
                {/each}
            </div>

            {#if isMenuEditMode}
                <div class="menu-editor">
                    <label class="field compact-field">
                        <span>Aktif kategori adı</span>
                        <input
                            type="text"
                            value={activeCategory?.label || ""}
                            onchange={(event) =>
                                updateActiveCategoryLabel(
                                    event.currentTarget.value,
                                )}
                        />
                    </label>

                    <div class="category-inline-actions">
                        <label class="field compact-field grow">
                            <span>Yeni kategori</span>
                            <input
                                type="text"
                                bind:value={newCategoryLabel}
                                placeholder="Örn: Tatlılar"
                            />
                        </label>
                        <button
                            class="btn btn-secondary compact-btn"
                            onclick={addMenuCategory}
                        >
                            <Plus size={14} />
                            Kategori Ekle
                        </button>
                        <button
                            class="btn btn-secondary compact-btn danger-btn"
                            onclick={removeActiveCategory}
                            disabled={menuCatalog.length <= 1}
                        >
                            <Trash2 size={14} />
                            Sil
                        </button>
                    </div>

                    {#if categoryError}
                        <p class="menu-error">
                            <CircleAlert size={14} />
                            {categoryError}
                        </p>
                    {/if}
                </div>
            {/if}

            <div class="menu-list">
                {#each activeCategoryItems as item (item.id)}
                    <div class="menu-item">
                        {#if isMenuEditMode}
                            <div class="menu-item-edit">
                                <div class="menu-edit-grid">
                                    <label class="field compact-field">
                                        <span>Ürün adı</span>
                                        <input
                                            type="text"
                                            value={item.name}
                                            onchange={(event) =>
                                                updateMenuProductName(
                                                    activeCategory.id,
                                                    item.id,
                                                    event.currentTarget.value,
                                                )}
                                        />
                                    </label>

                                    <label class="field compact-field">
                                        <span>Fiyat (TRY)</span>
                                        <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={item.price}
                                            onchange={(event) =>
                                                updateMenuProductPrice(
                                                    activeCategory.id,
                                                    item.id,
                                                    event.currentTarget.value,
                                                )}
                                        />
                                    </label>
                                </div>

                                <label class="field compact-field">
                                    <span>Malzemeler (virgülle ayır)</span>
                                    <textarea
                                        rows="2"
                                        value={item.ingredients.join(", ")}
                                        onchange={(event) =>
                                            updateMenuProductIngredients(
                                                activeCategory.id,
                                                item.id,
                                                event.currentTarget.value,
                                            )}
                                    ></textarea>
                                </label>

                                <button
                                    class="btn btn-secondary delete-menu-item-btn"
                                    onclick={() =>
                                        removeMenuProduct(
                                            activeCategory.id,
                                            item.id,
                                        )}
                                >
                                    <Trash2 size={14} />
                                    Ürünü Sil
                                </button>
                            </div>
                        {:else}
                            <div class="menu-item-top">
                                <div>
                                    <h4>{item.name}</h4>
                                    <p class="item-ingredients">
                                        {item.ingredients.join(", ")}
                                    </p>
                                </div>
                                <span class="menu-item-price">
                                    {formatCurrency(item.price)}
                                </span>
                            </div>
                            <button
                                class="btn btn-primary add-btn"
                                onclick={() => addMenuItem(item)}
                            >
                                <Plus size={16} />
                                Ekle
                            </button>
                        {/if}
                    </div>
                {:else}
                    <div class="empty-draft">
                        Bu kategoride ürün yok.
                    </div>
                {/each}
            </div>

            {#if isMenuEditMode}
                <div class="menu-add-form">
                    <h4>Yeni Ürün Ekle</h4>

                    <div class="menu-edit-grid">
                        <label class="field compact-field">
                            <span>Ürün adı</span>
                            <input
                                type="text"
                                bind:value={newItemName}
                                placeholder="Örn: Trüf Burger"
                            />
                        </label>

                        <label class="field compact-field">
                            <span>Fiyat (TRY)</span>
                            <input
                                type="number"
                                min="0"
                                step="1"
                                bind:value={newItemPrice}
                                placeholder="Örn: 320"
                            />
                        </label>
                    </div>

                    <label class="field compact-field">
                        <span>Malzemeler (virgülle ayır)</span>
                        <textarea
                            rows="2"
                            bind:value={newItemIngredients}
                            placeholder="Örn: Et, cheddar, soğan"
                        ></textarea>
                    </label>

                    {#if itemError}
                        <p class="menu-error">
                            <CircleAlert size={14} />
                            {itemError}
                        </p>
                    {/if}

                    <button class="btn btn-primary" onclick={addMenuProduct}>
                        <Plus size={14} />
                        Ürünü Menüye Ekle
                    </button>
                </div>
            {/if}
        </article>

        <article class="builder-panel card">
            <div class="panel-title-row">
                <h3>Yeni Adisyon</h3>
                <span>{draftItemCount} ürün</span>
            </div>

            <div class="builder-fields">
                <label class="field">
                    <span>Masa No</span>
                    <input
                        type="text"
                        bind:value={tableNumber}
                        placeholder="Örn: 12"
                    />
                </label>

                <label class="field">
                    <span>Müşteri Adı (opsiyonel)</span>
                    <input
                        type="text"
                        bind:value={guestName}
                        placeholder="Örn: Ahmet"
                    />
                </label>
            </div>

            <label class="field field-note">
                <span>Adisyon Notu</span>
                <textarea
                    rows="2"
                    bind:value={receiptNote}
                    placeholder="Örn: Önce çorba, sonra burger."
                ></textarea>
            </label>

            <div class="draft-items">
                {#each draftItems as item (item.lineId)}
                    <div class="draft-item">
                        <div class="draft-item-header">
                            <div>
                                <strong>{item.name}</strong>
                                <span class="line-total">
                                    {formatCurrency(item.price * item.quantity)}
                                </span>
                            </div>
                            <div class="line-controls">
                                <button
                                    class="btn btn-secondary qty-btn"
                                    onclick={() => updateQuantity(item.lineId, -1)}
                                >
                                    <Minus size={14} />
                                </button>
                                <span>{item.quantity}</span>
                                <button
                                    class="btn btn-secondary qty-btn"
                                    onclick={() => updateQuantity(item.lineId, 1)}
                                >
                                    <Plus size={14} />
                                </button>
                                <button
                                    class="btn btn-secondary remove-line-btn"
                                    onclick={() => removeDraftItem(item.lineId)}
                                    title="Satırı kaldır"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </div>

                        <div class="ingredient-actions">
                            <p>Malzemeyi kaldırmak için tıkla:</p>
                            <div class="ingredient-pills">
                                {#each item.ingredients as ingredient (`${item.lineId}-${ingredient}`)}
                                    {@const isRemoved = item.removedIngredients.includes(
                                        ingredient,
                                    )}
                                    <button
                                        class="ingredient-pill"
                                        class:removed={isRemoved}
                                        onclick={() =>
                                            toggleIngredient(
                                                item.lineId,
                                                ingredient,
                                            )}
                                    >
                                        {ingredient}
                                    </button>
                                {/each}
                            </div>
                        </div>

                        <label class="item-note">
                            <span><StickyNote size={14} /> Ürün Notu</span>
                            <textarea
                                rows="2"
                                value={item.note}
                                placeholder="Örn: İyi pişsin, acı sos ayrı olsun."
                                oninput={(event) =>
                                    updateItemNote(
                                        item.lineId,
                                        event.currentTarget.value,
                                    )}
                            ></textarea>
                        </label>
                    </div>
                {:else}
                    <div class="empty-draft">
                        Menüden ürün ekleyerek adisyon oluşturmaya başla.
                    </div>
                {/each}
            </div>

            {#if draftError}
                <p class="draft-error">
                    <CircleAlert size={16} />
                    {draftError}
                </p>
            {/if}

            <div class="builder-footer">
                <div class="total-box">
                    <span>Toplam</span>
                    <strong>{formatCurrency(draftTotal)}</strong>
                </div>
                <button class="btn btn-primary" onclick={createReceipt}>
                    Adisyon Fişi Oluştur
                </button>
            </div>
        </article>
    </div>

    <section class="kitchen-board">
        <div class="panel-title-row">
            <h3><ClipboardList size={20} /> Mutfak Takip</h3>
            <span>{kitchenReceipts.length} aktif adisyon</span>
        </div>

        <div class="receipt-grid">
            {#each kitchenReceipts as receipt (receipt.id)}
                {@const statusMeta = getStatusMeta(receipt.status)}
                {@const nextStatus = getNextStatus(receipt.status)}
                <article class="receipt-card card">
                    <div class="receipt-card-head">
                        <div>
                            <strong>{receipt.id}</strong>
                            <p>
                                Masa {receipt.table}
                                {#if receipt.guestName}
                                    - {receipt.guestName}
                                {/if}
                            </p>
                        </div>
                        <span class="badge {statusMeta.className}">
                            {statusMeta.label}
                        </span>
                    </div>

                    <div class="receipt-card-meta">
                        <span><Clock3 size={14} /> {getElapsedLabel(receipt.createdAt)}</span>
                        <span>{formatDateTime(receipt.createdAt)}</span>
                    </div>

                    <div class="receipt-lines">
                        {#each receipt.items as item (item.lineId)}
                            <div class="receipt-line">
                                <div>
                                    <p class="receipt-line-title">
                                        {item.quantity}x {item.name}
                                    </p>
                                    {#if item.removedIngredients.length}
                                        <p class="receipt-line-removed">
                                            Çıkar: {item.removedIngredients.join(", ")}
                                        </p>
                                    {/if}
                                    {#if item.note}
                                        <p class="receipt-line-note">
                                            Not: {item.note}
                                        </p>
                                    {/if}
                                </div>
                                <span>{formatCurrency(item.price * item.quantity)}</span>
                            </div>
                        {/each}
                    </div>

                    {#if receipt.note}
                        <p class="receipt-note">Genel not: {receipt.note}</p>
                    {/if}

                    <div class="receipt-card-footer">
                        <div class="status-actions">
                            <select
                                value={receipt.status}
                                oninput={(event) =>
                                    updateReceiptStatus(
                                        receipt.id,
                                        event.currentTarget.value,
                                    )}
                            >
                                {#each KITCHEN_STATUS_FLOW as status (status.key)}
                                    <option value={status.key}>
                                        {status.label}
                                    </option>
                                {/each}
                            </select>
                            {#if nextStatus}
                                <button
                                    class="btn btn-secondary"
                                    onclick={() => progressReceipt(receipt)}
                                >
                                    <CheckCircle2 size={14} />
                                    {nextStatus.label}
                                </button>
                            {/if}
                        </div>

                        {#if receipt.status === "served"}
                            <button
                                class="btn btn-secondary archive-btn"
                                onclick={() => archiveReceipt(receipt.id)}
                            >
                                <Trash2 size={14} />
                                Arşivle
                            </button>
                        {/if}
                    </div>
                </article>
            {:else}
                <div class="empty-kitchen card">
                    Henüz mutfağa gönderilen adisyon yok.
                </div>
            {/each}
        </div>
    </section>
</section>

<style>
    .inhouse-receipts {
        display: flex;
        flex-direction: column;
        gap: var(--space-lg);
        padding: var(--space-md) 0;
    }

    .page-header h2 {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        font-size: var(--font-size-xl);
        margin-bottom: var(--space-xs);
    }

    .page-header p {
        color: var(--color-text-muted);
        max-width: 720px;
    }

    .create-grid {
        display: grid;
        grid-template-columns: minmax(280px, 360px) 1fr;
        gap: var(--space-md);
    }

    .panel-title-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: var(--space-md);
    }

    .panel-title-row h3 {
        font-size: var(--font-size-lg);
        display: flex;
        align-items: center;
        gap: var(--space-sm);
    }

    .panel-title-row span {
        font-size: var(--font-size-sm);
        color: var(--color-text-muted);
    }

    .menu-title-actions {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
    }

    .menu-edit-toggle {
        white-space: nowrap;
    }

    .menu-panel,
    .builder-panel {
        display: flex;
        flex-direction: column;
        gap: var(--space-md);
        min-height: 420px;
    }

    .category-tabs {
        display: flex;
        gap: var(--space-sm);
        flex-wrap: wrap;
    }

    .category-tab {
        border: 1px solid var(--color-border);
        background: var(--color-surface-light);
        color: var(--color-text);
        border-radius: 999px;
        padding: var(--space-xs) var(--space-md);
        cursor: pointer;
        transition: all var(--transition-fast);
    }

    .category-tab:hover {
        border-color: var(--color-primary);
    }

    .category-tab.active {
        background: var(--color-primary);
        border-color: var(--color-primary);
        color: white;
    }

    .menu-editor {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
        padding: var(--space-sm);
        border-radius: var(--radius-md);
        border: 1px solid var(--color-border);
        background: rgba(255, 255, 255, 0.03);
    }

    .category-inline-actions {
        display: flex;
        align-items: flex-end;
        gap: var(--space-sm);
        flex-wrap: wrap;
    }

    .grow {
        flex: 1;
        min-width: 180px;
    }

    .compact-btn {
        min-height: 38px;
    }

    .danger-btn {
        color: var(--color-error);
        border: 1px solid rgba(255, 82, 82, 0.35);
    }

    .menu-error {
        display: flex;
        align-items: center;
        gap: var(--space-xs);
        color: var(--color-error);
        font-size: var(--font-size-xs);
    }

    .menu-list {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
        overflow-y: auto;
        max-height: 540px;
        padding-right: var(--space-xs);
    }

    .menu-item {
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        padding: var(--space-md);
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
        background: rgba(255, 255, 255, 0.02);
    }

    .menu-item-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: var(--space-sm);
    }

    .menu-item-edit {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
    }

    .menu-edit-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: var(--space-sm);
    }

    .menu-add-form {
        border-top: 1px solid var(--color-border);
        padding-top: var(--space-md);
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
    }

    .menu-add-form h4 {
        font-size: var(--font-size-md);
    }

    .delete-menu-item-btn {
        width: fit-content;
        color: var(--color-error);
        border: 1px solid rgba(255, 82, 82, 0.35);
    }

    .menu-item h4 {
        margin-bottom: 2px;
        font-size: var(--font-size-md);
    }

    .item-ingredients {
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
    }

    .menu-item-price {
        font-weight: 600;
        color: var(--color-success);
        white-space: nowrap;
    }

    .add-btn {
        width: 100%;
    }

    .builder-fields {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: var(--space-sm);
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: var(--space-xs);
        font-size: var(--font-size-sm);
    }

    .compact-field {
        font-size: var(--font-size-xs);
    }

    .field span {
        color: var(--color-text-muted);
    }

    .field input,
    .field textarea,
    .status-actions select {
        background: var(--color-surface-light);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-sm);
        color: var(--color-text);
        padding: var(--space-sm);
        font-family: inherit;
        font-size: var(--font-size-sm);
    }

    .compact-field input,
    .compact-field textarea {
        font-size: var(--font-size-xs);
        padding: 8px;
    }

    .field textarea {
        resize: vertical;
        min-height: 58px;
    }

    .draft-items {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
        overflow-y: auto;
        max-height: 430px;
        padding-right: var(--space-xs);
    }

    .draft-item {
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        padding: var(--space-sm);
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
    }

    .draft-item-header {
        display: flex;
        justify-content: space-between;
        gap: var(--space-sm);
        align-items: flex-start;
    }

    .line-total {
        display: block;
        margin-top: 2px;
        color: var(--color-success);
        font-size: var(--font-size-sm);
    }

    .line-controls {
        display: flex;
        align-items: center;
        gap: var(--space-xs);
    }

    .qty-btn,
    .remove-line-btn {
        width: 28px;
        height: 28px;
        padding: 0;
    }

    .ingredient-actions p {
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
        margin-bottom: var(--space-xs);
    }

    .ingredient-pills {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-xs);
    }

    .ingredient-pill {
        border: 1px solid var(--color-border);
        background: transparent;
        color: var(--color-text);
        border-radius: 999px;
        padding: 4px 10px;
        font-size: var(--font-size-xs);
        cursor: pointer;
        transition: all var(--transition-fast);
    }

    .ingredient-pill.removed {
        border-color: var(--color-error);
        color: var(--color-error);
        background: rgba(255, 82, 82, 0.1);
        text-decoration: line-through;
    }

    .item-note span {
        display: flex;
        align-items: center;
        gap: 4px;
    }

    .empty-draft,
    .empty-kitchen {
        border: 1px dashed var(--color-border);
        border-radius: var(--radius-md);
        padding: var(--space-lg);
        text-align: center;
        color: var(--color-text-muted);
    }

    .draft-error {
        display: flex;
        align-items: center;
        gap: var(--space-xs);
        color: var(--color-error);
        font-size: var(--font-size-sm);
    }

    .builder-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-md);
        margin-top: auto;
        padding-top: var(--space-sm);
        border-top: 1px solid var(--color-border);
    }

    .total-box {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .total-box span {
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
    }

    .total-box strong {
        font-size: var(--font-size-lg);
    }

    .kitchen-board {
        display: flex;
        flex-direction: column;
        gap: var(--space-md);
    }

    .receipt-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: var(--space-md);
    }

    .receipt-card {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
    }

    .receipt-card-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--space-sm);
    }

    .receipt-card-head p {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .receipt-card-meta {
        display: flex;
        justify-content: space-between;
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
    }

    .receipt-card-meta span {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }

    .receipt-lines {
        display: flex;
        flex-direction: column;
        gap: var(--space-xs);
        border-top: 1px solid var(--color-border);
        border-bottom: 1px solid var(--color-border);
        padding: var(--space-sm) 0;
    }

    .receipt-line {
        display: flex;
        justify-content: space-between;
        gap: var(--space-sm);
        font-size: var(--font-size-sm);
    }

    .receipt-line-title {
        font-weight: 600;
    }

    .receipt-line-removed {
        color: var(--color-error);
        font-size: var(--font-size-xs);
    }

    .receipt-line-note {
        color: #f9d65b;
        font-size: var(--font-size-xs);
    }

    .receipt-note {
        font-size: var(--font-size-sm);
        color: #f9d65b;
        background: rgba(249, 214, 91, 0.1);
        border: 1px solid rgba(249, 214, 91, 0.3);
        border-radius: var(--radius-sm);
        padding: var(--space-xs) var(--space-sm);
    }

    .receipt-card-footer {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
    }

    .status-actions {
        display: flex;
        gap: var(--space-xs);
    }

    .status-actions select {
        flex: 1;
    }

    .archive-btn {
        width: fit-content;
        color: var(--color-error);
        border: 1px solid rgba(255, 82, 82, 0.3);
    }

    .badge-served {
        background: rgba(140, 140, 140, 0.2);
        color: #d0d0d0;
    }

    @media (max-width: 1024px) {
        .create-grid {
            grid-template-columns: 1fr;
        }
    }

    @media (max-width: 640px) {
        .menu-title-actions {
            width: 100%;
            justify-content: space-between;
        }

        .builder-footer {
            flex-direction: column;
            align-items: stretch;
        }

        .status-actions {
            flex-direction: column;
        }

        .category-inline-actions {
            flex-direction: column;
            align-items: stretch;
        }
    }
</style>
