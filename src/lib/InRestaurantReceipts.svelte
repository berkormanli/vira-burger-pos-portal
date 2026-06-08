<script>
    import {
        ChefHat,
        Plus,
        Minus,
        Trash2,
        Clock3,
        StickyNote,
        CircleAlert,
        Printer,
        Download,
        Upload,
        Receipt,
        X,
    } from "lucide-svelte";
    import { onMount } from "svelte";
    import { pb } from "./pocketbase.js";
    import InHousePrintPreview from "./InHousePrintPreview.svelte";

    const LEGACY_RECEIPT_STORAGE_KEY = "vira_inhouse_receipts_v1";
    const TAB_STORAGE_KEY = "vira_inhouse_tabs_v3";
    const TAB_STORAGE_KEY_LEGACY = "vira_inhouse_tabs_v2";
    const MENU_STORAGE_KEY = "vira_inhouse_menu_v1";

    // Fallback default used when the active restaurant has no slug match
    // and as the initial render before PocketBase is queried.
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

    // Per-restaurant default menus keyed by restaurant slug.
    // The `contents` array from the source JSON maps to the existing
    // `ingredients` field on menu items.
    // Note: the slug field on `restaurants` is currently unused by the app
    // and is empty in seeded records; matching by slug is opt-in.
    function jsonCatalogToMenuCatalog(jsonCatalog) {
        return (jsonCatalog || []).map((category) => ({
            id: category.id || category.name,
            label: category.name || category.id,
            items: (category.items || []).map((item) => ({
                id: item.id || item.name,
                name: item.name,
                price: item.price?.amount ?? 0,
                ingredients: Array.isArray(item.contents)
                    ? item.contents
                    : [],
            })),
        }));
    }

    const VIRA_BURGER_DEFAULT = jsonCatalogToMenuCatalog([
        {
            id: "tavuk_burger_patates",
            name: "tavuk_burger_patates",
            items: [
                {
                    name: "Çıtır Tavuk Burger",
                    contents: [
                        "140 gr çıtır tavuk göğüs",
                        "Iceberg / marul",
                        "Karabiber sos",
                    ],
                    price: { amount: 390, currency: "TRY" },
                },
                {
                    name: "Buffalo Burger",
                    contents: [
                        "140 gr çıtır tavuk göğüs",
                        "Iceberg / marul",
                        "Buffalo sos",
                        "Barbekü sos",
                    ],
                    price: { amount: 410, currency: "TRY" },
                },
            ],
        },
        {
            id: "et_burger_patates",
            name: "et_burger_patates",
            items: [
                {
                    name: "Vira Burger",
                    contents: [
                        "110 gr dana köfte",
                        "Cheddar peyniri",
                        "Füme antrikot",
                        "Chipotle relish sos",
                    ],
                    price: { amount: 460, currency: "TRY" },
                },
                {
                    name: "Mantar Burger",
                    contents: [
                        "110 gr dana köfte",
                        "Cheddar peyniri",
                        "Sotelenmiş mantar",
                        "Karabiber sos",
                    ],
                    price: { amount: 450, currency: "TRY" },
                },
                {
                    name: "Klas Burger",
                    contents: [
                        "110 gr dana köfte",
                        "Cheddar peyniri",
                        "Karamelize soğan",
                        "Burger sos",
                    ],
                    price: { amount: 440, currency: "TRY" },
                },
            ],
        },
        {
            id: "ekstralar",
            name: "ekstralar",
            items: [
                {
                    name: "Köfte",
                    contents: ["110 gr"],
                    price: { amount: 200, currency: "TRY" },
                },
                {
                    name: "Çıtır Kanat",
                    contents: ["2 adet"],
                    price: { amount: 160, currency: "TRY" },
                },
                {
                    name: "Çıtır Kanat",
                    contents: ["4 adet"],
                    price: { amount: 290, currency: "TRY" },
                },
                {
                    name: "Tenders",
                    contents: ["3 adet"],
                    price: { amount: 190, currency: "TRY" },
                },
                {
                    name: "El Yapımı Soğan Halkası",
                    contents: [],
                    price: { amount: 60, currency: "TRY" },
                },
                {
                    name: "Patates Kızartması",
                    contents: ["Standart"],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Patates Kızartması",
                    contents: ["Trüf & parmesanlı"],
                    price: { amount: 120, currency: "TRY" },
                },
                {
                    name: "Patates Kızartması",
                    contents: ["Baharatlı"],
                    price: { amount: 100, currency: "TRY" },
                },
            ],
        },
        {
            id: "soslar",
            name: "soslar",
            items: [
                {
                    name: "Karabiber Sos",
                    contents: [],
                    price: { amount: 35, currency: "TRY" },
                },
                {
                    name: "Buffalo Sos",
                    contents: [],
                    price: { amount: 35, currency: "TRY" },
                },
                {
                    name: "Barbekü Sos",
                    contents: [],
                    price: { amount: 30, currency: "TRY" },
                },
                {
                    name: "Ranch Sos",
                    contents: [],
                    price: { amount: 30, currency: "TRY" },
                },
                {
                    name: "Trüflü Mayonez",
                    contents: [],
                    price: { amount: 35, currency: "TRY" },
                },
                {
                    name: "Sarımsaklı Mayonez",
                    contents: [],
                    price: { amount: 30, currency: "TRY" },
                },
                {
                    name: "Acılı Mayonez",
                    contents: [],
                    price: { amount: 35, currency: "TRY" },
                },
            ],
        },
        {
            id: "icecekler",
            name: "icecekler",
            items: [
                {
                    name: "Su",
                    contents: [],
                    price: { amount: 20, currency: "TRY" },
                },
                {
                    name: "Küçük Çay",
                    contents: [],
                    price: { amount: 20, currency: "TRY" },
                },
                {
                    name: "Büyük Çay",
                    contents: [],
                    price: { amount: 40, currency: "TRY" },
                },
                {
                    name: "Türk Kahvesi",
                    contents: [],
                    price: { amount: 80, currency: "TRY" },
                },
                {
                    name: "Soda",
                    contents: [],
                    price: { amount: 40, currency: "TRY" },
                },
                {
                    name: "Ayran",
                    contents: [],
                    price: { amount: 60, currency: "TRY" },
                },
                {
                    name: "Coca Cola",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Coca Cola Zero",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Ice Tea Şeftali",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Ice Tea Limon",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Fanta",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Sprite",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
            ],
        },
    ]);

    const VIRA_PILAV_DEFAULT = jsonCatalogToMenuCatalog([
        {
            id: "pilav_menu",
            name: "pilav_menu",
            items: [
                {
                    name: "Sporcu Menü 50",
                    contents: [
                        "300 gr pilav",
                        "50 gr tiftik tavuk",
                        "Ayran",
                    ],
                    price: { amount: 280, currency: "TRY" },
                },
                {
                    name: "Sporcu Menü 100",
                    contents: [
                        "300 gr pilav",
                        "100 gr tiftik tavuk",
                        "Ayran",
                    ],
                    price: { amount: 320, currency: "TRY" },
                },
                {
                    name: "Sporcu Menü 150",
                    contents: [
                        "300 gr pilav",
                        "150 gr tiftik tavuk",
                        "Ayran",
                    ],
                    price: { amount: 360, currency: "TRY" },
                },
                {
                    name: "Izgara Tavuk Menü",
                    contents: ["300 gr pilav", "110 gr tavuk", "Ayran"],
                    price: { amount: 320, currency: "TRY" },
                },
                {
                    name: "Çıtır Kanat Menü",
                    contents: ["300 gr pilav", "2 adet çıtır tavuk", "Ayran"],
                    price: { amount: 340, currency: "TRY" },
                },
            ],
        },
        {
            id: "pilavlar",
            name: "pilavlar",
            items: [
                {
                    name: "Tereyağlı Pilav",
                    contents: ["250 gr pilav"],
                    price: { amount: 180, currency: "TRY" },
                },
                {
                    name: "Tiftik Tavuklu Pilav",
                    contents: ["300 gr pilav", "50 gr tiftik tavuk"],
                    price: { amount: 225, currency: "TRY" },
                },
                {
                    name: "Nohut Pilav",
                    contents: ["300 gr pilav", "Nohut"],
                    price: { amount: 215, currency: "TRY" },
                },
                {
                    name: "Nohutlu Tiftik Pilav",
                    contents: ["300 gr pilav", "50 gr tiftik tavuk", "Nohut"],
                    price: { amount: 255, currency: "TRY" },
                },
                {
                    name: "Izgara Tavuk Pilav",
                    contents: ["300 gr pilav", "110 gr tavuk"],
                    price: { amount: 270, currency: "TRY" },
                },
                {
                    name: "Izgara Tavuk Nohutlu Pilav",
                    contents: ["300 gr pilav", "110 gr tavuk", "Nohut"],
                    price: { amount: 290, currency: "TRY" },
                },
                {
                    name: "Çıtır Kanat Pilav",
                    contents: ["300 gr pilav", "2 adet çıtır kanat"],
                    price: { amount: 290, currency: "TRY" },
                },
            ],
        },
        {
            id: "ekstralar",
            name: "ekstralar",
            items: [
                {
                    name: "Tiftik Tavuk",
                    contents: ["100 gr"],
                    price: { amount: 145, currency: "TRY" },
                },
                {
                    name: "Izgara Tavuk",
                    contents: ["110 gr"],
                    price: { amount: 135, currency: "TRY" },
                },
                {
                    name: "Pilav",
                    contents: ["100 gr"],
                    price: { amount: 65, currency: "TRY" },
                },
                {
                    name: "Çıtır Kanat",
                    contents: ["2 adet"],
                    price: { amount: 160, currency: "TRY" },
                },
                {
                    name: "Çıtır Kanat",
                    contents: ["4 adet"],
                    price: { amount: 290, currency: "TRY" },
                },
                {
                    name: "Tenders",
                    contents: ["3 adet"],
                    price: { amount: 190, currency: "TRY" },
                },
            ],
        },
        {
            id: "icecekler",
            name: "icecekler",
            items: [
                {
                    name: "Su",
                    contents: [],
                    price: { amount: 20, currency: "TRY" },
                },
                {
                    name: "Küçük Çay",
                    contents: [],
                    price: { amount: 20, currency: "TRY" },
                },
                {
                    name: "Büyük Çay",
                    contents: [],
                    price: { amount: 40, currency: "TRY" },
                },
                {
                    name: "Türk Kahvesi",
                    contents: [],
                    price: { amount: 80, currency: "TRY" },
                },
                {
                    name: "Soda",
                    contents: [],
                    price: { amount: 40, currency: "TRY" },
                },
                {
                    name: "Ayran",
                    contents: [],
                    price: { amount: 60, currency: "TRY" },
                },
                {
                    name: "Coca Cola",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Coca Cola Zero",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Ice Tea Şeftali",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Ice Tea Limon",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Fanta",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
                {
                    name: "Sprite",
                    contents: [],
                    price: { amount: 90, currency: "TRY" },
                },
            ],
        },
    ]);

    const DEFAULT_MENU_CATALOGS_BY_SLUG = {
        vira_burger: VIRA_BURGER_DEFAULT,
        vira_pilav: VIRA_PILAV_DEFAULT,
    };

    function getActiveRestaurantSlug() {
        if (!activeRestaurantId) return "";
        const match = restaurants.find((r) => r.id === activeRestaurantId);
        return String(match?.slug || "").trim().toLowerCase();
    }

    function getDefaultCatalogForActiveRestaurant() {
        const slug = getActiveRestaurantSlug();
        if (slug && DEFAULT_MENU_CATALOGS_BY_SLUG[slug]) {
            return cloneMenuCatalog(DEFAULT_MENU_CATALOGS_BY_SLUG[slug]);
        }
        return cloneMenuCatalog(DEFAULT_MENU_CATALOG);
    }

    function cloneMenuCatalog(catalog) {
        return (catalog || []).map((category) => ({
            id: category.id,
            label: category.label,
            items: (category.items || []).map((item) => ({
                id: item.id,
                name: item.name,
                price: item.price,
                ingredients: [...(item.ingredients || [])],
                image: item.image || null,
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
        const usedItemIds = [];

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
                                  image: typeof rawItem.image === "string" && rawItem.image
                                      ? rawItem.image
                                      : null,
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

    function toEntityId(prefix) {
        if (typeof crypto !== "undefined" && crypto.randomUUID) {
            return `${prefix}-${crypto.randomUUID()}`;
        }
        return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
    }

    let menuCatalog = $state(cloneMenuCatalog(DEFAULT_MENU_CATALOG));
    let selectedCategoryId = $state(DEFAULT_MENU_CATALOG[0].id);
    let isMenuEditMode = $state(false);
    let newCategoryLabel = $state("");
    let newCategoryRestaurantId = $state("");
    let newItemName = $state("");
    let newItemPrice = $state("");
    let newItemIngredients = $state("");
    let categoryError = $state("");
    let itemError = $state("");
    let newItemFile = $state(null);
    let itemImageDrafts = $state({});
    let uploadingImage = $state({});
    let menuItemsCollectionId = $state("");

    let restaurants = $state([]);
    let activeRestaurantId = $state("");
    let restaurantError = $state("");

    let tableNumber = $state("");
    let guestName = $state("");
    let receiptNote = $state("");
    let draftItems = $state([]);
    let tabs = $state([]);
    let activeTabId = $state(null);
    let draftError = $state("");
    let backupError = $state("");
    let showBillPreview = $state(false);
    let billPreviewTab = $state(null);
    let billPreviewIsPartial = $state(false);
    let selectionModeByTab = $state({});
    let selectedLineIdsByTab = $state({});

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
    let openTabs = $derived(tabs.filter((tab) => tab.status === "open"));
    let activeTab = $derived(
        tabs.find((tab) => tab.id === activeTabId && tab.status === "open") ||
            null,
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

    function calculateTabTotal(items) {
        return (items || []).reduce(
            (sum, item) => sum + item.quantity * item.price,
            0,
        );
    }

    function persistTabs(nextTabs) {
        tabs = nextTabs;

        if (typeof window === "undefined") {
            return;
        }

        localStorage.setItem(TAB_STORAGE_KEY, JSON.stringify(nextTabs));
    }

    async function persistMenuCatalog(nextCatalog) {
        if (!activeRestaurantId) {
            console.warn("persistMenuCatalog: no activeRestaurantId set, aborting import to avoid wiping other restaurants' data.");
            return;
        }
        const sanitizedCatalog = sanitizeMenuCatalog(nextCatalog);
        try {
            const filter = buildRestaurantFilter(activeRestaurantId);
            const existingCats = await pb.collection("menu_categories").getFullList({
                ...(filter ? { filter } : {}),
            });
            for (const cat of existingCats) {
                try {
                    await pb.collection("menu_categories").delete(cat.id);
                } catch (deleteError) {
                    console.error("Category delete failed", cat.id, deleteError);
                }
            }

            for (let i = 0; i < sanitizedCatalog.length; i++) {
                const cat = sanitizedCatalog[i];
                const catRecord = await pb.collection("menu_categories").create({
                    name: cat.label,
                    order: i,
                    restaurant: activeRestaurantId,
                });
                for (const item of cat.items) {
                    await pb.collection("menu_items").create({
                        category: catRecord.id,
                        name: item.name,
                        price: item.price,
                        ingredients: item.ingredients,
                    });
                }
            }
        } catch(e) {
            console.error("Error persisting catalog to PB", e);
        }
    }

    async function loadRestaurants() {
        try {
            const records = await pb.collection("restaurants").getFullList({
                sort: "name",
            });
            restaurants = records;
            if (!activeRestaurantId && records.length > 0) {
                activeRestaurantId = records[0].id;
            }
            if (!newCategoryRestaurantId && activeRestaurantId) {
                newCategoryRestaurantId = activeRestaurantId;
            }
        } catch (error) {
            restaurantError = "Restoranlar yüklenemedi.";
            console.error("PocketBase restaurants load error:", error);
        }
    }

    function sanitizeTab(rawTab) {
        if (!rawTab || typeof rawTab !== "object") {
            return null;
        }

        const safeItems = Array.isArray(rawTab.items)
            ? rawTab.items
                  .filter((item) => item && item.name)
                  .map((item) => {
                      const isPaid = item.status === "paid";
                      return {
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
                          status: isPaid ? "paid" : "open",
                          paidAt: isPaid
                              ? item.paidAt || new Date().toISOString()
                              : null,
                          paidReceiptId: isPaid ? item.paidReceiptId || null : null,
                      };
                  })
            : [];

        if (!safeItems.length) {
            return null;
        }

        const openItems = safeItems.filter((item) => item.status === "open");
        const paidItems = safeItems.filter((item) => item.status === "paid");
        const inferredStatus =
            rawTab.status === "closed" || openItems.length === 0 ? "closed" : "open";

        return {
            id: rawTab.id || toEntityId("SALON"),
            table: String(rawTab.table || "-").trim() || "-",
            guestName: String(rawTab.guestName || "").trim(),
            note: String(rawTab.note || "").trim(),
            createdAt: rawTab.createdAt || new Date().toISOString(),
            updatedAt: rawTab.updatedAt || rawTab.createdAt || new Date().toISOString(),
            closedAt:
                inferredStatus === "closed"
                    ? rawTab.closedAt || new Date().toISOString()
                    : null,
            status: inferredStatus,
            items: safeItems,
            total: calculateTabTotal(openItems),
            paidTotal: calculateTabTotal(paidItems),
        };
    }

    function loadTabs() {
        if (typeof window === "undefined") {
            return [];
        }

        try {
            let rawValue = localStorage.getItem(TAB_STORAGE_KEY);
            let isMigration = false;

            if (!rawValue) {
                rawValue = localStorage.getItem(TAB_STORAGE_KEY_LEGACY);
                if (rawValue) {
                    isMigration = true;
                }
            }

            if (!rawValue) {
                rawValue = localStorage.getItem(LEGACY_RECEIPT_STORAGE_KEY);
            }

            if (!rawValue) return [];

            const parsed = JSON.parse(rawValue);
            if (!Array.isArray(parsed)) {
                return [];
            }

            const sanitized = parsed
                .map((tab) => sanitizeTab(tab))
                .filter(Boolean);

            if (isMigration) {
                try {
                    localStorage.setItem(TAB_STORAGE_KEY, JSON.stringify(sanitized));
                    localStorage.removeItem(TAB_STORAGE_KEY_LEGACY);
                } catch (writeError) {
                    console.error("Tab storage migration failed", writeError);
                }
            }

            return sanitized;
        } catch {
            return [];
        }
    }

    async function loadMenuCatalog() {
        if (typeof window === "undefined") {
            return cloneMenuCatalog(DEFAULT_MENU_CATALOG);
        }
        try {
            const filter = buildRestaurantFilter(activeRestaurantId);
            const categories = await pb.collection("menu_categories").getFullList({
                sort: "order",
                ...(filter ? { filter } : {}),
            });
            const items = await pb.collection("menu_items").getFullList();

            if (categories.length === 0 && activeRestaurantId) {
                await persistMenuCatalog(getDefaultCatalogForActiveRestaurant());
                return await loadMenuCatalog();
            }

            const allowedCategoryIds = new Set(categories.map((cat) => cat.id));
            const scopedItems = items.filter((item) => allowedCategoryIds.has(item.category));

            const pbCatalog = categories.map((cat) => ({
                id: cat.id,
                label: cat.name,
                items: scopedItems
                    .filter((item) => item.category === cat.id)
                    .map((item) => ({
                        id: item.id,
                        name: item.name,
                        price: item.price,
                        ingredients: item.ingredients || [],
                        image: item.image || null,
                    })),
            }));

            return sanitizeMenuCatalog(pbCatalog);
        } catch (error) {
            console.error("PocketBase load error:", error);
            return getDefaultCatalogForActiveRestaurant();
        }
    }

    function buildRestaurantFilter(restaurantId) {
        if (!restaurantId) return "";
        const safe = String(restaurantId).replace(/"/g, '\\"');
        return `restaurant = "${safe}"`;
    }

    function findRestaurantName(restaurantId) {
        if (!restaurantId) return "";
        const match = restaurants.find((r) => r.id === restaurantId);
        return match?.name || "";
    }

    function toggleMenuEditMode() {
        isMenuEditMode = !isMenuEditMode;
        categoryError = "";
        itemError = "";
    }

    async function updateActiveCategoryLabel(nextValue) {
        if (!activeCategory) return;
        const label = String(nextValue || "").trim();
        if (!label) {
            categoryError = "Kategori adı boş olamaz.";
            return;
        }

        try {
            await pb.collection("menu_categories").update(activeCategory.id, { name: label });
            categoryError = "";
            menuCatalog = await loadMenuCatalog();
        } catch(e) {
            categoryError = "Kategori güncellenemedi.";
        }
    }

    async function addMenuCategory() {
        const label = newCategoryLabel.trim();
        if (!label) {
            categoryError = "Yeni kategori adı gerekli.";
            return;
        }

        const targetRestaurantId = newCategoryRestaurantId || activeRestaurantId;

        try {
            const payload = { name: label, order: menuCatalog.length };
            if (targetRestaurantId) {
                payload.restaurant = targetRestaurantId;
            }
            const record = await pb.collection("menu_categories").create(payload);
            newCategoryLabel = "";
            categoryError = "";
            menuCatalog = await loadMenuCatalog();
            selectedCategoryId = record.id;
        } catch(e) {
            categoryError = "Kategori eklenemedi.";
        }
    }

    async function removeActiveCategory() {
        if (!activeCategory) return;
        if (menuCatalog.length <= 1) {
            categoryError = "En az bir kategori kalmalı.";
            return;
        }

        if (!confirm(`'${activeCategory.label}' kategorisini silmek istiyor musunuz?`)) {
            return;
        }

        try {
            await pb.collection("menu_categories").delete(activeCategory.id);
            categoryError = "";
            menuCatalog = await loadMenuCatalog();
            selectedCategoryId = menuCatalog[0]?.id || "";
        } catch(e) {
            categoryError = "Kategori silinemedi.";
        }
    }

    async function addMenuProduct() {
        if (!activeCategory) return;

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

        const ingredients = sanitizeIngredientList(newItemIngredients);

        const payload = {
            category: activeCategory.id,
            name,
            price: numericPrice,
            ingredients
        };
        if (newItemFile) {
            payload.image = newItemFile;
        }

        try {
            await pb.collection("menu_items").create(payload);
            newItemName = "";
            newItemPrice = "";
            newItemIngredients = "";
            newItemFile = null;
            itemError = "";
            menuCatalog = await loadMenuCatalog();
        } catch(e) {
            itemError = "Ürün eklenemedi.";
        }
    }

    async function updateMenuProductName(categoryId, itemId, nextValue) {
        const name = String(nextValue || "").trim();
        if (!name) {
            itemError = "Ürün adı boş olamaz.";
            return;
        }

        try {
            await pb.collection("menu_items").update(itemId, { name });
            itemError = "";
            menuCatalog = await loadMenuCatalog();
        } catch(e) {
            itemError = "Ürün adı güncellenemedi.";
        }
    }

    async function updateMenuProductPrice(categoryId, itemId, nextValue) {
        const numericPrice = Number(nextValue);
        if (!Number.isFinite(numericPrice) || numericPrice < 0) {
            itemError = "Fiyat 0 veya daha büyük olmalı.";
            return;
        }

        try {
            await pb.collection("menu_items").update(itemId, { price: numericPrice });
            itemError = "";
            menuCatalog = await loadMenuCatalog();
        } catch(e) {
            itemError = "Fiyat güncellenemedi.";
        }
    }

    async function updateMenuProductIngredients(categoryId, itemId, rawIngredients) {
        const ingredients = sanitizeIngredientList(rawIngredients);
        try {
            await pb.collection("menu_items").update(itemId, { ingredients });
            menuCatalog = await loadMenuCatalog();
        } catch(e) {
            console.error("Ingredients update failed", e);
        }
    }

    async function removeMenuProduct(categoryId, itemId) {
        if (!confirm("Ürünü menüden silmek istiyor musunuz?")) {
            return;
        }

        try {
            await pb.collection("menu_items").delete(itemId);
            draftItems = draftItems.filter((item) => item.productId !== itemId);
            menuCatalog = await loadMenuCatalog();
        } catch(e) {
            console.error("Product deletion failed", e);
        }
    }

    function getMenuItemRecord(item) {
        return { id: item.id, collectionId: menuItemsCollectionId };
    }

    async function uploadMenuItemImage(itemId, file) {
        const validTypes = ["image/png", "image/jpeg", "image/webp"];
        if (!file || !validTypes.includes(file.type)) {
            itemError = "Geçersiz dosya türü. PNG, JPEG veya WEBP olmalı.";
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            itemError = "Dosya boyutu 5MB'ı geçemez.";
            return;
        }

        uploadingImage[itemId] = true;
        itemError = "";

        try {
            await pb.collection("menu_items").update(itemId, { image: file });
            itemImageDrafts[itemId] = null;
            menuCatalog = await loadMenuCatalog();
        } catch(e) {
            itemError = "Resim yüklenemedi.";
            console.error("Image upload failed", e);
        } finally {
            uploadingImage[itemId] = false;
        }
    }

    async function removeMenuItemImage(itemId) {
        if (!confirm("Ürün resmini kaldırmak istiyor musunuz?")) {
            return;
        }

        try {
            await pb.collection("menu_items").update(itemId, { image: null });
            menuCatalog = await loadMenuCatalog();
        } catch(e) {
            console.error("Image removal failed", e);
        }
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

    function resetComposer() {
        activeTabId = null;
        tableNumber = "";
        guestName = "";
        receiptNote = "";
        draftItems = [];
        draftError = "";
    }

    function saveTabItems() {
        const normalizedTable = tableNumber.trim();

        if (!normalizedTable) {
            draftError = "Lütfen masa numarası girin.";
            return;
        }

        if (!draftItems.length) {
            draftError = "En az bir ürün seçin.";
            return;
        }

        const nextItems = draftItems.map((item) => ({
            lineId: item.lineId,
            productId: item.productId,
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            ingredients: [...item.ingredients],
            removedIngredients: [...item.removedIngredients],
            note: item.note.trim(),
            status: "open",
            paidAt: null,
            paidReceiptId: null,
        }));
        const now = new Date().toISOString();

        if (activeTab) {
            const mergedItems = [...activeTab.items, ...nextItems];
            persistTabs(
                tabs.map((tab) =>
                    tab.id === activeTab.id
                        ? {
                              ...tab,
                              table: normalizedTable,
                              guestName: guestName.trim(),
                              note: receiptNote.trim(),
                              items: mergedItems,
                              total: calculateTabTotal(mergedItems),
                              updatedAt: now,
                          }
                        : tab,
                ),
            );
        } else {
            const tab = {
                id: toEntityId("SALON"),
                table: normalizedTable,
                guestName: guestName.trim(),
                note: receiptNote.trim(),
                createdAt: now,
                updatedAt: now,
                closedAt: null,
                status: "open",
                items: nextItems,
                total: calculateTabTotal(nextItems),
            };
            persistTabs([tab, ...tabs]);
        }

        resetComposer();
    }

    function openTabForEditing(tab) {
        activeTabId = tab.id;
        tableNumber = tab.table;
        guestName = tab.guestName;
        receiptNote = tab.note;
        draftItems = [];
        draftError = "";
    }

    function closeTab(tabId) {
        if (
            typeof window !== "undefined" &&
            !window.confirm(
                "Tüm adisyon kapatılacak. Devam etmek istiyor musunuz?\n(Tüm kalemleri kapatmak istemiyorsanız 'Ödeme Al' düğmesini kullanın.)",
            )
        ) {
            return;
        }
        persistTabs(
            tabs.map((tab) =>
                tab.id === tabId
                    ? {
                          ...tab,
                          status: "closed",
                          closedAt: new Date().toISOString(),
                      }
                    : tab,
            ),
        );
        if (activeTabId === tabId) {
            resetComposer();
        }
    }

    function printBill(tab) {
        billPreviewIsPartial = false;
        billPreviewTab = {
            ...tab,
            items: (tab.items || []).filter((item) => item.status === "open"),
        };
        billPreviewTab.total = calculateTabTotal(billPreviewTab.items);
        showBillPreview = true;
    }

    function getSelectedLineIds(tabId) {
        return Array.isArray(selectedLineIdsByTab[tabId])
            ? selectedLineIdsByTab[tabId]
            : [];
    }

    function getValidSelectedLineIds(tab) {
        if (!tab) return [];
        const openIds = new Set(
            (tab.items || [])
                .filter((item) => item.status === "open")
                .map((item) => item.lineId),
        );
        return getSelectedLineIds(tab.id).filter((lineId) => openIds.has(lineId));
    }

    function getSelectedSummary(tab) {
        if (!tab) return { count: 0, total: 0 };
        const validIds = getValidSelectedLineIds(tab);
        const total = (tab.items || [])
            .filter((item) => validIds.includes(item.lineId))
            .reduce((sum, item) => sum + item.quantity * item.price, 0);
        return { count: validIds.length, total };
    }

    function toggleSelectionMode(tabId) {
        const next = !selectionModeByTab[tabId];
        selectionModeByTab = { ...selectionModeByTab, [tabId]: next };
        if (!next) {
            selectedLineIdsByTab = { ...selectedLineIdsByTab, [tabId]: [] };
        }
    }

    function toggleLineSelection(tabId, lineId) {
        const current = getSelectedLineIds(tabId);
        const next = current.includes(lineId)
            ? current.filter((id) => id !== lineId)
            : [...current, lineId];
        selectedLineIdsByTab = { ...selectedLineIdsByTab, [tabId]: next };
    }

    function selectAllOpenItems(tab) {
        if (!tab) return;
        const openIds = (tab.items || [])
            .filter((item) => item.status === "open")
            .map((item) => item.lineId);
        selectedLineIdsByTab = { ...selectedLineIdsByTab, [tab.id]: openIds };
    }

    function clearSelection(tabId) {
        selectedLineIdsByTab = { ...selectedLineIdsByTab, [tabId]: [] };
    }

    function partialCloseTab(tab) {
        if (!tab) return;
        const validIds = getValidSelectedLineIds(tab);
        if (!validIds.length) return;

        const receiptId = toEntityId("PAID");
        const now = new Date().toISOString();

        const nextItems = tab.items.map((item) => {
            if (!validIds.includes(item.lineId)) return item;
            return {
                ...item,
                status: "paid",
                paidAt: now,
                paidReceiptId: receiptId,
            };
        });

        const openItems = nextItems.filter((item) => item.status === "open");
        const willClose = openItems.length === 0;
        const paidTotal =
            (tab.paidTotal || 0) +
            validIds.reduce((sum, lineId) => {
                const item = tab.items.find((entry) => entry.lineId === lineId);
                return sum + (item ? item.quantity * item.price : 0);
            }, 0);

        const nextTab = {
            ...tab,
            items: nextItems,
            total: calculateTabTotal(openItems),
            paidTotal,
            status: willClose ? "closed" : tab.status,
            closedAt: willClose ? now : tab.closedAt,
            updatedAt: now,
        };

        persistTabs(tabs.map((entry) => (entry.id === tab.id ? nextTab : entry)));

        const paidSnapshot = {
            id: tab.id,
            paidReceiptId: receiptId,
            table: tab.table,
            guestName: tab.guestName,
            note: "",
            createdAt: tab.createdAt,
            items: nextItems.filter(
                (item) => item.status === "paid" && item.paidReceiptId === receiptId,
            ),
            total: 0,
            partial: true,
        };
        paidSnapshot.total = calculateTabTotal(paidSnapshot.items);

        billPreviewTab = paidSnapshot;
        billPreviewIsPartial = true;
        showBillPreview = true;

        selectedLineIdsByTab = { ...selectedLineIdsByTab, [tab.id]: [] };
        selectionModeByTab = { ...selectionModeByTab, [tab.id]: false };
    }

    function exportBackup() {
        if (typeof window === "undefined") return;

        const payload = {
            version: 1,
            exportedAt: new Date().toISOString(),
            menuCatalog,
            tabs,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `vira-salon-backup-${new Date()
            .toISOString()
            .slice(0, 10)}.json`;
        anchor.click();
        URL.revokeObjectURL(url);
        backupError = "";
    }

    async function importBackup(event) {
        const [file] = event.currentTarget.files || [];
        event.currentTarget.value = "";

        if (!file) return;

        try {
            if (!activeRestaurantId) {
                throw new Error("İçe aktarmak için önce bir restoran seçin.");
            }

            const parsed = JSON.parse(await file.text());
            const nextMenu = sanitizeMenuCatalog(parsed.menuCatalog);
            const nextTabs = Array.isArray(parsed.tabs)
                ? parsed.tabs.map((tab) => sanitizeTab(tab)).filter(Boolean)
                : [];

            if (!nextTabs.length && !Array.isArray(parsed.tabs)) {
                throw new Error("Yedek dosyasında geçerli adisyon verisi yok.");
            }

            await persistMenuCatalog(nextMenu);
            persistTabs(nextTabs);
            resetComposer();
            backupError = "";
        } catch (error) {
            backupError =
                error instanceof Error
                    ? error.message
                    : "Yedek dosyası içe aktarılamadı.";
        }
    }

    async function handleRestaurantChange() {
        if (!newCategoryRestaurantId && activeRestaurantId) {
            newCategoryRestaurantId = activeRestaurantId;
        }
        menuCatalog = await loadMenuCatalog();
        if (!menuCatalog.some((category) => category.id === selectedCategoryId)) {
            selectedCategoryId = menuCatalog[0]?.id || "";
        }
    }

    onMount(async () => {
        await loadRestaurants();
        menuCatalog = await loadMenuCatalog();
        if (!menuCatalog.some((category) => category.id === selectedCategoryId)) {
            selectedCategoryId = menuCatalog[0]?.id || "";
        }

        tabs = loadTabs();

        try {
            const col = await pb.collections.getOne("menu_items");
            menuItemsCollectionId = col.id;
        } catch(e) {
            console.error("Failed to get menu_items collection id", e);
        }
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
        <div class="restaurant-selector">
            <label class="field compact-field">
                <span>Restoran</span>
                <select
                    bind:value={activeRestaurantId}
                    onchange={handleRestaurantChange}
                    disabled={!restaurants.length}
                >
                    {#if !restaurants.length}
                        <option value="">Restoran bulunamadı</option>
                    {/if}
                    {#each restaurants as restaurant (restaurant.id)}
                        <option value={restaurant.id}>{restaurant.name}</option>
                    {/each}
                </select>
            </label>
            {#if restaurantError}
                <p class="menu-error">
                    <CircleAlert size={14} />
                    {restaurantError}
                </p>
            {/if}
        </div>
    </header>

    <div class="create-grid">
        <article class="menu-panel card">
            <div class="panel-title-row">
                <h3>
                    Menü
                    {#if activeRestaurantId}
                        <span class="restaurant-chip" title="Aktif restoran">
                            {findRestaurantName(activeRestaurantId) || "Restoran"}
                        </span>
                    {/if}
                </h3>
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
                        <label class="field compact-field">
                            <span>Restoran</span>
                            <select bind:value={newCategoryRestaurantId}>
                                {#each restaurants as restaurant (restaurant.id)}
                                    <option value={restaurant.id}>{restaurant.name}</option>
                                {/each}
                            </select>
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

                                <div class="item-image-editor">
                                    {#if item.image || itemImageDrafts[item.id]}
                                        {#if itemImageDrafts[item.id]}
                                            <img src={URL.createObjectURL(itemImageDrafts[item.id])} alt="Önizleme" />
                                        {:else if menuItemsCollectionId}
                                            <img src={pb.files.getURL(getMenuItemRecord(item), item.image, { thumb: "100x100" })} alt={item.name} />
                                        {/if}
                                    {/if}
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        onchange={(e) => { itemImageDrafts[item.id] = e.currentTarget.files?.[0] || null; }}
                                    />
                                    {#if itemImageDrafts[item.id]}
                                        <button
                                            type="button"
                                            class="btn btn-sm btn-primary"
                                            disabled={uploadingImage[item.id]}
                                            onclick={() => uploadMenuItemImage(item.id, itemImageDrafts[item.id])}
                                        >
                                            {#if uploadingImage[item.id]}
                                                Yükleniyor...
                                            {:else}
                                                Kaydet
                                            {/if}
                                        </button>
                                    {/if}
                                    {#if item.image && !itemImageDrafts[item.id]}
                                        <button
                                            type="button"
                                            class="btn btn-sm btn-secondary"
                                            disabled={uploadingImage[item.id]}
                                            onclick={() => removeMenuItemImage(item.id)}
                                        >
                                            Kaldır
                                        </button>
                                    {/if}
                                </div>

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
                            {#if item.image && menuItemsCollectionId}
                                <img
                                    class="menu-item-image"
                                    src={pb.files.getURL(getMenuItemRecord(item), item.image, { thumb: "100x100" })}
                                    alt={item.name}
                                />
                            {/if}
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

                    <label class="field compact-field">
                        <span>Resim (opsiyonel)</span>
                        <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onchange={(e) => { newItemFile = e.currentTarget.files?.[0] || null; }}
                        />
                    </label>
                    {#if newItemFile}
                        <div class="image-preview">
                            <img src={URL.createObjectURL(newItemFile)} alt="Önizleme" />
                            <button type="button" class="btn btn-sm btn-secondary" onclick={() => (newItemFile = null)}>
                                <X size={12} /> Kaldır
                            </button>
                        </div>
                    {/if}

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
                <h3>{activeTab ? `Masa ${activeTab.table} Adisyonu` : "Yeni Adisyon"}</h3>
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
                <div class="builder-actions">
                    {#if activeTab}
                        <button class="btn btn-secondary" onclick={resetComposer}>
                            Yeni Adisyon
                        </button>
                    {/if}
                    <button class="btn btn-primary" onclick={saveTabItems}>
                        {activeTab ? "Adisyona Ürünleri Ekle" : "Adisyon Aç"}
                    </button>
                </div>
            </div>

            {#if activeTab}
                <div class="active-tab-summary">
                    <div class="panel-title-row">
                        <h4>Açık Adisyon</h4>
                        <div class="active-tab-totals">
                            {#if activeTab.paidTotal > 0}
                                <small class="active-tab-paid-total">
                                    Ödenen: {formatCurrency(activeTab.paidTotal)}
                                </small>
                            {/if}
                            <strong>{formatCurrency(activeTab.total)}</strong>
                        </div>
                    </div>
                    <div class="receipt-lines">
                        {#each activeTab.items as item (item.lineId)}
                            {@const isPaid = item.status === "paid"}
                            <div class="receipt-line" class:is-paid={isPaid}>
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
                                    {#if isPaid}
                                        <p class="receipt-line-paid-badge">
                                            <span class="paid-check">✓</span>
                                            ÖDENDİ{#if item.paidAt}
                                                · {formatDateTime(item.paidAt)}
                                            {/if}
                                        </p>
                                    {/if}
                                </div>
                                <span>{formatCurrency(item.price * item.quantity)}</span>
                            </div>
                        {/each}
                    </div>
                </div>
            {/if}
        </article>
    </div>

    <section class="backup-actions card">
        <div>
            <h3>Yerel Yedek</h3>
            <p>Menü ve adisyonları tek dosyada dışa aktar veya geri yükle.</p>
        </div>
        <div class="backup-buttons">
            <button class="btn btn-secondary" onclick={exportBackup}>
                <Download size={16} />
                Dışa Aktar
            </button>
            <label class="btn btn-secondary import-label">
                <Upload size={16} />
                İçe Aktar
                <input
                    type="file"
                    accept="application/json"
                    onchange={importBackup}
                />
            </label>
        </div>
        {#if backupError}
            <p class="draft-error">
                <CircleAlert size={16} />
                {backupError}
            </p>
        {/if}
    </section>

    <section class="kitchen-board">
        <div class="panel-title-row">
            <h3>Açık Adisyonlar</h3>
            <span>{openTabs.length} açık adisyon</span>
        </div>

        <div class="receipt-grid">
            {#each openTabs as receipt (receipt.id)}
                {@const isSelectionMode = !!selectionModeByTab[receipt.id]}
                {@const selectedIds = getSelectedLineIds(receipt.id)}
                {@const selectedSummary = getSelectedSummary(receipt)}
                {@const hasOpenItems = receipt.items.some(
                    (item) => item.status === "open",
                )}
                <article
                    class="receipt-card card"
                    class:is-selection-mode={isSelectionMode}
                >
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
                        <div class="receipt-card-totals">
                            <strong>{formatCurrency(receipt.total)}</strong>
                            {#if receipt.paidTotal > 0}
                                <small class="receipt-card-paid-total">
                                    Ödenen: {formatCurrency(receipt.paidTotal)}
                                </small>
                            {/if}
                        </div>
                    </div>

                    <div class="receipt-card-meta">
                        <span><Clock3 size={14} /> {getElapsedLabel(receipt.createdAt)}</span>
                        <span>{formatDateTime(receipt.createdAt)}</span>
                    </div>

                    <div class="receipt-lines">
                        {#each receipt.items as item (item.lineId)}
                            {@const isPaid = item.status === "paid"}
                            {@const isSelected = isSelectionMode && selectedIds.includes(item.lineId)}
                            <div
                                class="receipt-line"
                                class:is-paid={isPaid}
                                class:is-selected={isSelected}
                            >
                                {#if isSelectionMode}
                                    <input
                                        type="checkbox"
                                        class="receipt-line-checkbox"
                                        checked={isSelected}
                                        disabled={isPaid}
                                        aria-label="{item.name} seç"
                                        onchange={() =>
                                            toggleLineSelection(receipt.id, item.lineId)}
                                    />
                                {/if}
                                <div class="receipt-line-content">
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
                                    {#if isPaid}
                                        <p class="receipt-line-paid-badge">
                                            <span class="paid-check">✓</span>
                                            ÖDENDİ{#if item.paidAt}
                                                · {formatDateTime(item.paidAt)}
                                            {/if}
                                        </p>
                                    {/if}
                                </div>
                                <span class="receipt-line-amount">
                                    {formatCurrency(item.price * item.quantity)}
                                </span>
                            </div>
                        {/each}
                    </div>

                    {#if receipt.note}
                        <p class="receipt-note">Genel not: {receipt.note}</p>
                    {/if}

                    {#if isSelectionMode}
                        <div class="receipt-selection-bar">
                            <div class="receipt-selection-summary">
                                <strong>{selectedSummary.count} kalem seçildi</strong>
                                {#if selectedSummary.count > 0}
                                    <span>· {formatCurrency(selectedSummary.total)}</span>
                                {/if}
                            </div>
                            <div class="receipt-selection-actions">
                                <button
                                    class="btn btn-secondary"
                                    onclick={() => selectAllOpenItems(receipt)}
                                    disabled={!hasOpenItems}
                                >
                                    Tümünü Seç
                                </button>
                                <button
                                    class="btn btn-secondary"
                                    onclick={() => clearSelection(receipt.id)}
                                    disabled={selectedSummary.count === 0}
                                >
                                    Temizle
                                </button>
                                <button
                                    class="btn btn-success"
                                    onclick={() => partialCloseTab(receipt)}
                                    disabled={selectedSummary.count === 0}
                                >
                                    <Printer size={14} />
                                    Seçilenleri Kapat & Fiş Yazdır
                                </button>
                                <button
                                    class="btn btn-secondary"
                                    onclick={() => toggleSelectionMode(receipt.id)}
                                >
                                    İptal
                                </button>
                            </div>
                        </div>
                    {:else}
                        <div class="receipt-card-footer">
                            <button
                                class="btn btn-secondary"
                                onclick={() => openTabForEditing(receipt)}
                            >
                                Düzenle
                            </button>
                            <button
                                class="btn btn-secondary payment-btn"
                                onclick={() => toggleSelectionMode(receipt.id)}
                                disabled={!hasOpenItems}
                            >
                                <Receipt size={14} />
                                Ödeme Al
                            </button>
                            <button
                                class="btn btn-secondary"
                                onclick={() => printBill(receipt)}
                                disabled={!hasOpenItems}
                            >
                                <Printer size={14} />
                                Fiş Yazdır
                            </button>
                            <button
                                class="btn btn-secondary archive-btn"
                                onclick={() => closeTab(receipt.id)}
                            >
                                <Trash2 size={14} />
                                Kapat
                            </button>
                        </div>
                    {/if}
                </article>
            {:else}
                <div class="empty-kitchen card">
                    Henüz açık adisyon yok.
                </div>
            {/each}
        </div>
    </section>
</section>

{#if showBillPreview && billPreviewTab}
    <InHousePrintPreview
        tab={billPreviewTab}
        partial={billPreviewIsPartial}
        onClose={() => {
            showBillPreview = false;
            billPreviewTab = null;
            billPreviewIsPartial = false;
        }}
    />
{/if}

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

    .page-header {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: var(--space-md);
        flex-wrap: wrap;
    }

    .restaurant-selector {
        min-width: 240px;
        max-width: 320px;
    }

    .restaurant-selector .field {
        margin: 0;
    }

    .restaurant-selector .menu-error {
        margin-top: var(--space-xs);
    }

    .restaurant-chip {
        display: inline-flex;
        align-items: center;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--color-surface-light);
        color: var(--color-text-muted);
        font-size: var(--font-size-xs);
        font-weight: 500;
        margin-left: var(--space-xs);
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
    .field textarea {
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

    .builder-actions,
    .backup-buttons {
        display: flex;
        gap: var(--space-sm);
        flex-wrap: wrap;
    }

    .active-tab-summary {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
        margin-top: var(--space-md);
        padding: var(--space-md);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.02);
    }

    .active-tab-summary h4 {
        font-size: var(--font-size-md);
    }

    .backup-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-md);
        flex-wrap: wrap;
    }

    .backup-actions p {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .import-label {
        position: relative;
        cursor: pointer;
    }

    .import-label input {
        position: absolute;
        inset: 0;
        opacity: 0;
        cursor: pointer;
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
        flex-direction: row;
        flex-wrap: wrap;
        gap: var(--space-sm);
    }

    .archive-btn {
        width: fit-content;
        color: var(--color-error);
        border: 1px solid rgba(255, 82, 82, 0.3);
    }

    .receipt-card-totals,
    .active-tab-totals {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
        text-align: right;
    }

    .receipt-card-paid-total,
    .active-tab-paid-total {
        color: var(--color-success);
        font-size: var(--font-size-xs);
        font-weight: 600;
    }

    .receipt-line {
        align-items: flex-start;
    }

    .receipt-line.is-paid {
        opacity: 0.55;
    }

    .receipt-line.is-paid .receipt-line-title {
        text-decoration: line-through;
        text-decoration-color: rgba(255, 255, 255, 0.4);
    }

    .receipt-line.is-selected {
        background: rgba(255, 107, 53, 0.08);
        border-radius: var(--radius-sm);
        padding: 2px 4px;
        margin: -2px -4px;
    }

    .receipt-line.is-selected.is-paid {
        background: transparent;
    }

    .receipt-line-checkbox {
        width: 18px;
        height: 18px;
        margin-top: 2px;
        flex-shrink: 0;
        cursor: pointer;
        accent-color: var(--color-primary);
    }

    .receipt-line-checkbox:disabled {
        cursor: not-allowed;
        opacity: 0.5;
    }

    .receipt-line-content {
        flex: 1;
        min-width: 0;
    }

    .receipt-line-amount {
        flex-shrink: 0;
        text-align: right;
    }

    .receipt-line-paid-badge {
        margin-top: 4px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(0, 200, 83, 0.15);
        color: var(--color-success);
        font-size: var(--font-size-xs);
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.4px;
    }

    .paid-check {
        font-weight: 800;
    }

    .payment-btn {
        color: var(--color-success);
        border-color: rgba(0, 200, 83, 0.35);
    }

    .payment-btn:hover:not(:disabled) {
        background: rgba(0, 200, 83, 0.15);
    }

    .receipt-card.is-selection-mode {
        border-color: var(--color-primary);
        box-shadow: 0 0 0 1px var(--color-primary);
    }

    .receipt-selection-bar {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
        padding: var(--space-sm);
        border: 1px dashed var(--color-primary);
        border-radius: var(--radius-md);
        background: rgba(255, 107, 53, 0.05);
    }

    .receipt-selection-summary {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: var(--font-size-sm);
    }

    .receipt-selection-summary strong {
        color: var(--color-primary);
    }

    .receipt-selection-summary span {
        color: var(--color-success);
        font-weight: 600;
    }

    .receipt-selection-actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-xs);
    }

    .btn-success {
        background: var(--color-success);
        color: white;
    }

    .btn-success:hover:not(:disabled) {
        background: rgba(0, 200, 83, 0.85);
        transform: translateY(-1px);
    }

    .btn-success:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .image-preview {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        margin-top: var(--space-sm);
    }

    .image-preview img {
        max-width: 100px;
        max-height: 100px;
        border-radius: var(--radius-md);
        object-fit: cover;
    }

    .menu-item-image {
        width: 64px;
        height: 64px;
        border-radius: var(--radius-md);
        object-fit: cover;
        flex-shrink: 0;
    }

    .item-image-editor {
        display: flex;
        flex-direction: column;
        gap: var(--space-xs);
        align-items: flex-start;
        margin-top: var(--space-sm);
    }

    .item-image-editor img {
        max-width: 120px;
        max-height: 120px;
        border-radius: var(--radius-md);
        object-fit: cover;
    }

    .btn-sm {
        padding: var(--space-xs) var(--space-sm);
        font-size: var(--font-size-xs);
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

        .category-inline-actions {
            flex-direction: column;
            align-items: stretch;
        }

        .receipt-selection-actions {
            flex-direction: column;
            align-items: stretch;
        }

        .receipt-card-totals,
        .active-tab-totals {
            align-items: flex-start;
        }
    }
</style>
