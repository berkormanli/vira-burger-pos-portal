<script>
  import { AlertTriangle, RefreshCw } from "lucide-svelte";
  import Orders from "./lib/Orders.svelte";
  import Header from "./lib/Header.svelte";
  import Toast from "./lib/Toast.svelte";
  import Login from "./lib/Login.svelte";
  import Settings from "./lib/Settings.svelte";
  import OrderDetails from "./lib/OrderDetails.svelte";
  import Dashboard from "./lib/Dashboard.svelte";
  import Sidebar from "./lib/Sidebar.svelte";
  import OrderFilter from "./lib/OrderFilter.svelte";
  import InvoiceHistory from "./lib/InvoiceHistory.svelte";
  import PrintPreview from "./lib/PrintPreview.svelte";
  import InRestaurantReceipts from "./lib/InRestaurantReceipts.svelte";
  import { pb } from "./lib/pocketbase.js";
  import { onMount } from "svelte";
  import {
    buildStatusFilterOptions,
    labelFromCodeInfo,
    normalizeOrder,
  } from "./lib/order-meta.js";

  let orders = $state([]);
  let loading = $state(true);
  let error = $state(null);
  let toasts = $state([]);
  let ws = $state(null);
  let user = $state(null);
  let isAuthenticated = $state(false);
  let showSettings = $state(false);
  let selectedOrder = $state(null);
  let currentPage = $state("dashboard");
  let soundMuted = $state(localStorage.getItem("soundMuted") === "true");
  let showPrintPreview = $state(false);
  let printPreviewOrder = $state(null);
  let isSidebarOpen = $state(false);

  // Filter state
  let searchQuery = $state("");
  let statusFilter = $state("all");
  let invoiceFilter = $state("all");
  let dateFilter = $state("all");
  let statusOptions = $derived(buildStatusFilterOptions(orders));

  // Keep derived values as plain data, not callable wrappers.
  function computeFilteredOrders() {
    let result = orders;

    // Search filter
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (o) =>
          o.id?.toString().includes(q) ||
          o.client?.name?.toLowerCase().includes(q) ||
          o.client?.surname?.toLowerCase().includes(q),
      );
    }

    // Status filter
    if (statusFilter !== "all") {
      result = result.filter((o) => o.status === statusFilter);
    }

    // Invoice filter
    if (invoiceFilter !== "all") {
      if (invoiceFilter === "PENDING") {
        result = result.filter(
          (o) => !o.invoice_status || o.invoice_status === "PENDING",
        );
      } else {
        result = result.filter((o) => o.invoice_status === invoiceFilter);
      }
    }

    // Date filter
    if (dateFilter !== "all") {
      const now = new Date();
      const today = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      ).getTime();
      const weekAgo = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - 7,
      ).getTime();
      const monthAgo = new Date(
        now.getFullYear(),
        now.getMonth() - 1,
        now.getDate(),
      ).getTime();

      result = result.filter((o) => {
        const orderDate = new Date(o.created_at).getTime();
        if (dateFilter === "today") {
          return orderDate >= today;
        } else if (dateFilter === "week") {
          return orderDate >= weekAgo;
        } else if (dateFilter === "month") {
          return orderDate >= monthAgo;
        }
        return true;
      });
    }

    return result;
  }

  let filteredOrders = $derived(computeFilteredOrders());

  function clearFilters() {
    searchQuery = "";
    statusFilter = "all";
    invoiceFilter = "all";
    dateFilter = "all";
  }

  const API_BASE =
    import.meta.env.VITE_API_URL || "https://api.viraburger.com/api/v1";
  const WS_URL =
    import.meta.env.VITE_WS_URL ||
    (import.meta.env.VITE_API_URL || "https://api.viraburger.com/api/v1")
      .replace(/^http/, "ws")
      .replace(/\/api\/v1\/?$/, "") + "/ws";

  // Audio context for notification sounds
  let audioContext = null;

  function playNotificationSound() {
    if (soundMuted) return;

    try {
      if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }

      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.frequency.value = 800;
      oscillator.type = "sine";

      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(
        0.01,
        audioContext.currentTime + 0.5,
      );

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.5);

      // Second beep
      setTimeout(() => {
        const osc2 = audioContext.createOscillator();
        const gain2 = audioContext.createGain();
        osc2.connect(gain2);
        gain2.connect(audioContext.destination);
        osc2.frequency.value = 1000;
        osc2.type = "sine";
        gain2.gain.setValueAtTime(0.3, audioContext.currentTime);
        gain2.gain.exponentialRampToValueAtTime(
          0.01,
          audioContext.currentTime + 0.5,
        );
        osc2.start(audioContext.currentTime);
        osc2.stop(audioContext.currentTime + 0.5);
      }, 200);
    } catch (e) {
      console.error("Sound playback failed:", e);
    }
  }

  function toggleMute() {
    soundMuted = !soundMuted;
    localStorage.setItem("soundMuted", soundMuted.toString());
  }

  function checkAuth() {
    const token = localStorage.getItem("auth_token");
    const storedUser = localStorage.getItem("user");
    if (token && storedUser) {
      user = JSON.parse(storedUser);
      isAuthenticated = true;
      return true;
    }
    return false;
  }

  function handleLogin(userData) {
    user = userData;
    isAuthenticated = true;
    addToast(`Hoş geldiniz, ${userData.username}!`, "success");
    fetchOrders();
    connectWebSocket();
  }

  function handleLogout() {
    localStorage.removeItem("auth_token");
    localStorage.removeItem("user");
    pb.authStore.clear();
    user = null;
    isAuthenticated = false;
    orders = [];
    if (ws) ws.close();
    addToast("Çıkış yapıldı", "info");
  }

  async function fetchOrders() {
    loading = true;
    error = null;
    try {
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`${API_BASE}/orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch orders");
      const data = await res.json();
      const nextOrders = Array.isArray(data) ? data.map(normalizeOrder) : [];
      orders = nextOrders;

      if (selectedOrder) {
        selectedOrder =
          nextOrders.find((order) => order.id === selectedOrder.id) || null;
      }

      if (printPreviewOrder) {
        printPreviewOrder =
          nextOrders.find((order) => order.id === printPreviewOrder.id) || null;
      }
    } catch (e) {
      error = e.message;
    } finally {
      loading = false;
    }
  }

  function connectWebSocket() {
    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      addToast("Bağlandı", "success");
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      handleWsEvent(msg);
    };

    ws.onclose = () => {
      if (isAuthenticated) {
        addToast("Bağlantı koptu, yeniden bağlanılıyor...", "warning");
        setTimeout(connectWebSocket, 3000);
      }
    };

    ws.onerror = () => {
      console.error("WebSocket error");
    };
  }

  function handleWsEvent(msg) {
    const data = msg.data || {};

    switch (msg.event) {
      case "invoice.generated":
        addToast(`Fatura oluşturuldu: ${data.orderId}`, "success");
        fetchOrders();
        break;
      case "order.printed":
        addToast(`Sipariş yazdırıldı: ${data.orderId}`, "info");
        break;
      case "order.new":
      case "order.created":
        addToast(
          data.order?.id || data.id
            ? `Yeni sipariş #${data.order?.id || data.id} geldi!`
            : "Yeni sipariş geldi!",
          "warning",
        );
        playNotificationSound();
        fetchOrders();
        break;
      case "order.status_changed":
        addToast(
          `Sipariş #${data.orderId} durumu: ${labelFromCodeInfo(
            data.statusInfo,
            data.status,
          )}`,
          "info",
        );
        fetchOrders();
        break;
      case "courier.location":
        addToast(
          `Sipariş #${data.orderId} kurye durumu: ${labelFromCodeInfo(
            data.statusInfo,
            data.status,
          )}`,
          "info",
        );
        fetchOrders();
        break;
      case "restaurant.status":
        addToast(
          `Restoran durumu: ${labelFromCodeInfo(
            data.statusInfo,
            data.status,
          )}`,
          "info",
        );
        break;
    }
  }

  function addToast(message, type = "info") {
    const id = Date.now();
    toasts = [...toasts, { id, message, type }];
    setTimeout(() => {
      toasts = toasts.filter((t) => t.id !== id);
    }, 4000);
  }

  // Check if error is GIB session related
  function isGibSessionError(errorMsg) {
    const gibErrors = [
      "GİB'e giriş yapılmamış",
      "oturum",
      "token",
      "yetkisiz",
      "unauthorized",
      "session",
    ];
    return gibErrors.some((e) =>
      errorMsg.toLowerCase().includes(e.toLowerCase()),
    );
  }

  function handleGibSessionExpired() {
    addToast("GİB oturumu sona erdi. Lütfen tekrar giriş yapın.", "warning");
    showSettings = true;
  }

  async function readResponseData(res) {
    const text = await res.text();

    if (!text) {
      return null;
    }

    try {
      return JSON.parse(text);
    } catch {
      return { message: text };
    }
  }

  async function generateInvoice(orderId) {
    try {
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`${API_BASE}/orders/${orderId}/invoice`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        const errorMsg = data.error || "Invoice generation failed";
        if (isGibSessionError(errorMsg)) {
          handleGibSessionExpired();
          return;
        }
        throw new Error(errorMsg);
      }
      addToast("Fatura başarıyla oluşturuldu!", "success");
      fetchOrders();
    } catch (e) {
      addToast(`Hata: ${e.message}`, "error");
    }
  }

  function openPrintPreview(orderId) {
    const order = orders.find((o) => o.id === orderId);
    if (order) {
      printPreviewOrder = order;
      showPrintPreview = true;
    }
  }

  async function confirmPrint(orderId) {
    try {
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`${API_BASE}/orders/${orderId}/print`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Print failed");
      }
      addToast("Yazdırma kuyruğuna eklendi", "success");
    } catch (e) {
      addToast(`Hata: ${e.message}`, "error");
    }
  }

  async function deleteInvoice(invoiceUuid, orderId) {
    if (
      !confirm(`Faturayı silmek istediğinize emin misiniz?\n${invoiceUuid}`)
    ) {
      return;
    }
    try {
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`${API_BASE}/invoices/${invoiceUuid}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        const errorMsg = data.error || "Delete failed";
        if (isGibSessionError(errorMsg)) {
          handleGibSessionExpired();
          return;
        }
        throw new Error(errorMsg);
      }
      addToast("Fatura silindi", "success");
      fetchOrders();
    } catch (e) {
      addToast(`Hata: ${e.message}`, "error");
    }
  }

  async function runOrderAction(orderId, action) {
    try {
      const token = localStorage.getItem("auth_token");
      const res = await fetch(
        `${API_BASE}/orders/${orderId}/${action.endpoint}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = await readResponseData(res);
      if (!res.ok) {
        throw new Error(data?.error || "Order action failed");
      }
      addToast(data?.message || "Sipariş durumu güncellendi", "success");
      fetchOrders();
    } catch (e) {
      addToast(`Hata: ${e.message}`, "error");
    }
  }

  onMount(() => {
    if (checkAuth()) {
      fetchOrders();
      connectWebSocket();
    }
    return () => {
      if (ws) ws.close();
    };
  });
</script>

{#if !isAuthenticated}
  <Login onLogin={handleLogin} />
{:else}
  <div class="app-layout">
    <Sidebar
      {currentPage}
      isOpen={isSidebarOpen}
      onNavigate={(page) => {
        currentPage = page;
        isSidebarOpen = false;
      }}
      onOpenSettings={() => {
        showSettings = true;
        isSidebarOpen = false;
      }}
      onClose={() => (isSidebarOpen = false)}
    />

    <div class="app-main">
      <Header
        onRefresh={fetchOrders}
        {user}
        onLogout={handleLogout}
        onOpenSettings={() => (showSettings = true)}
        {soundMuted}
        onToggleMute={toggleMute}
        onToggleSidebar={() => (isSidebarOpen = !isSidebarOpen)}
      />

      <main class="main-content">
        {#if currentPage === "inhouse"}
          <InRestaurantReceipts />
        {:else if loading}
          <div class="loading-state">
            <div class="spinner"></div>
            <p>Yükleniyor...</p>
          </div>
        {:else if error}
          <div class="error-banner">
            <span class="error-content">
              <AlertTriangle size={18} />
              {error}
            </span>
            <button class="btn btn-secondary" onclick={fetchOrders}>
              <RefreshCw size={16} />
              Tekrar Dene
            </button>
          </div>
        {:else if currentPage === "dashboard"}
          <Dashboard {orders} />
        {:else if currentPage === "orders"}
          <OrderFilter
            {searchQuery}
            {statusFilter}
            {invoiceFilter}
            {dateFilter}
            {statusOptions}
            onSearchChange={(v) => (searchQuery = v)}
            onStatusChange={(v) => (statusFilter = v)}
            onInvoiceChange={(v) => (invoiceFilter = v)}
            onDateChange={(v) => (dateFilter = v)}
            onClear={clearFilters}
          />
          <Orders
            orders={filteredOrders}
            onGenerateInvoice={generateInvoice}
            onPrint={openPrintPreview}
            onDeleteInvoice={deleteInvoice}
            onSelectOrder={(order) => (selectedOrder = order)}
            onRunOrderAction={runOrderAction}
          />
        {:else if currentPage === "invoices"}
          <InvoiceHistory {orders} onDeleteInvoice={deleteInvoice} />
        {/if}
      </main>
    </div>

    <div class="toast-container">
      {#each toasts as toast (toast.id)}
        <Toast message={toast.message} type={toast.type} />
      {/each}
    </div>

    {#if showSettings}
      <Settings
        onClose={() => (showSettings = false)}
        onSaved={() => addToast("GİB ayarları kaydedildi", "success")}
      />
    {/if}

    {#if selectedOrder}
        <OrderDetails
          order={selectedOrder}
          onClose={() => (selectedOrder = null)}
          onGenerateInvoice={generateInvoice}
          onPrint={openPrintPreview}
          onDeleteInvoice={deleteInvoice}
          onRunOrderAction={runOrderAction}
        />
    {/if}

    {#if showPrintPreview && printPreviewOrder}
      <PrintPreview
        order={printPreviewOrder}
        onClose={() => {
          showPrintPreview = false;
          printPreviewOrder = null;
        }}
        onConfirmPrint={confirmPrint}
      />
    {/if}
  </div>
{/if}

<style>
  .app-layout {
    display: flex;
    min-height: 100vh;
  }

  .app-main {
    flex: 1;
    margin-left: 240px;
    display: flex;
    flex-direction: column;
    min-width: 0; /* Prevent flex overflow */
  }

  @media (max-width: 768px) {
    .app-main {
      margin-left: 0;
      width: 100%;
    }
  }

  .main-content {
    flex: 1;
    padding: var(--space-lg);
    max-width: 1400px;
    width: 100%;
  }

  .loading-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-md);
    padding: var(--space-2xl);
    color: var(--color-text-muted);
  }

  .spinner {
    width: 40px;
    height: 40px;
    border: 3px solid var(--color-surface-light);
    border-top-color: var(--color-primary);
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .error-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--space-md);
    background: rgba(255, 82, 82, 0.1);
    border: 1px solid var(--color-error);
    border-radius: var(--radius-md);
    margin-bottom: var(--space-lg);
    color: var(--color-error);
  }

  .error-content {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
  }

  .toast-container {
    position: fixed;
    bottom: var(--space-lg);
    right: var(--space-lg);
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    z-index: 1000;
  }
</style>
