const LEGACY_STATUS_INFO = {
    325: {
        raw: "325",
        code: 325,
        key: "SCHEDULED_AWAITING_APPROVAL",
        text: "Ileri tarihli siparis, on onay bekliyor",
        group: "order_status",
    },
    350: {
        raw: "350",
        code: 350,
        key: "SCHEDULED_APPROVED",
        text: "Ileri tarihli siparis, on onay alindi",
        group: "order_status",
    },
    400: {
        raw: "400",
        code: 400,
        key: "AWAITING_RESTAURANT_APPROVAL",
        text: "Restoran onayi bekleniyor",
        group: "order_status",
    },
    PREPARING: {
        raw: "PREPARING",
        code: 500,
        key: "PREPARING",
        text: "Sipariş hazırlanıyor",
        group: "order_status",
    },
    500: {
        raw: "500",
        code: 500,
        key: "PREPARING",
        text: "Sipariş hazırlanıyor",
        group: "order_status",
    },
    PREPARED: {
        raw: "PREPARED",
        code: 550,
        key: "READY",
        text: "Sipariş hazırlandı",
        group: "order_status",
    },
    550: {
        raw: "550",
        code: 550,
        key: "READY",
        text: "Sipariş hazırlandı",
        group: "order_status",
    },
    600: {
        raw: "600",
        code: 600,
        key: "HANDED_OVER",
        text: "Sipariş kuryeye teslim edildi",
        group: "order_status",
    },
    700: {
        raw: "700",
        code: 700,
        key: "ON_THE_WAY",
        text: "Kurye yolda",
        group: "order_status",
    },
    800: {
        raw: "800",
        code: 800,
        key: "ARRIVED_AT_CUSTOMER",
        text: "Kurye adrese ulaştı",
        group: "order_status",
    },
    DELIVERED: {
        raw: "DELIVERED",
        code: 900,
        key: "DELIVERED",
        text: "Sipariş teslim edildi",
        group: "order_status",
        isFinal: true,
    },
    900: {
        raw: "900",
        code: 900,
        key: "DELIVERED",
        text: "Sipariş teslim edildi",
        group: "order_status",
        isFinal: true,
    },
    1500: {
        raw: "1500",
        code: 1500,
        key: "CANCELLED_BY_ADMIN",
        text: "Sipariş admin tarafından iptal edildi",
        group: "order_status",
        isFinal: true,
    },
    CANCELLED: {
        raw: "CANCELLED",
        code: 1600,
        key: "CANCELLED",
        text: "Sipariş iptal edildi",
        group: "order_status",
        isFinal: true,
    },
    1600: {
        raw: "1600",
        code: 1600,
        key: "CANCELLED",
        text: "Sipariş iptal edildi",
        group: "order_status",
        isFinal: true,
    },
};

const LEGACY_DELIVERY_INFO = {
    1: {
        raw: "1",
        code: 1,
        key: "GETIR_DELIVERY",
        text: "Getir Teslimatı",
        group: "delivery_type",
    },
    2: {
        raw: "2",
        code: 2,
        key: "RESTAURANT_DELIVERY",
        text: "Restoran Teslimatı",
        group: "delivery_type",
    },
    getir_delivery: {
        raw: "getir_delivery",
        code: 1,
        key: "GETIR_DELIVERY",
        text: "Getir Teslimatı",
        group: "delivery_type",
    },
    restaurant_delivery: {
        raw: "restaurant_delivery",
        code: 2,
        key: "RESTAURANT_DELIVERY",
        text: "Restoran Teslimatı",
        group: "delivery_type",
    },
};

const LEGACY_PAYMENT_INFO = {
    4: {
        raw: "4",
        code: 4,
        key: "CASH",
        text: "Nakit",
        group: "payment_method",
    },
    26: {
        raw: "26",
        code: 26,
        key: "ONLINE_PAYMENT",
        text: "Online Ödeme",
        group: "payment_method",
        isOnline: true,
    },
    CASH: {
        raw: "CASH",
        code: 4,
        key: "CASH",
        text: "Nakit",
        group: "payment_method",
    },
    ONLINE: {
        raw: "ONLINE",
        code: 26,
        key: "ONLINE_PAYMENT",
        text: "Online Ödeme",
        group: "payment_method",
        isOnline: true,
    },
    ONLINE_PAYMENT: {
        raw: "ONLINE_PAYMENT",
        code: 26,
        key: "ONLINE_PAYMENT",
        text: "Online Ödeme",
        group: "payment_method",
        isOnline: true,
    },
    "Online Ödeme": {
        raw: "Online Ödeme",
        code: 26,
        key: "ONLINE_PAYMENT",
        text: "Online Ödeme",
        group: "payment_method",
        isOnline: true,
    },
};

const FINAL_STATUS_KEYS = new Set([
    "DELIVERED",
    "CANCELLED",
    "CANCELLED_BY_ADMIN",
]);
const FINAL_STATUS_CODES = new Set([900, 1500, 1600]);
const CANCELLED_STATUS_KEYS = new Set(["CANCELLED", "CANCELLED_BY_ADMIN"]);
const CANCELLED_STATUS_CODES = new Set([1500, 1600]);
const WARNING_STATUS_KEYS = new Set([
    "SCHEDULED_AWAITING_APPROVAL",
    "SCHEDULED_APPROVED",
    "AWAITING_RESTAURANT_APPROVAL",
    "PREPARING",
]);

const PRIMARY_ACTIONS = {
    SCHEDULED_AWAITING_APPROVAL: {
        endpoint: "verify-scheduled",
        label: "Ön Onayı Ver",
        className: "btn-primary",
    },
    AWAITING_RESTAURANT_APPROVAL: {
        endpoint: "verify",
        label: "Onayla",
        className: "btn-primary",
    },
    PREPARING: {
        endpoint: "prepare",
        label: "Hazırla",
        className: "btn-primary",
    },
    READY: {
        endpoint: "handover",
        label: "Kuryeye Teslim Et",
        className: "btn-success",
    },
};

function toNumber(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }

    if (typeof value !== "string") {
        return null;
    }

    const normalized = value.trim();
    if (!normalized) {
        return null;
    }

    const numeric = Number(normalized);
    return Number.isFinite(numeric) ? numeric : null;
}

function getLegacyStatusLabel(status) {
    return LEGACY_STATUS_INFO[status]?.text || status || "-";
}

function getFallbackCodeInfo(map, value) {
    if (value == null) {
        return null;
    }

    const key = String(value).trim();
    return map[key] || null;
}

export function labelFromCodeInfo(info, fallback = "-") {
    return info?.text || fallback || "-";
}

export function getOrderStatusInfo(order) {
    return order?.statusInfo || LEGACY_STATUS_INFO[order?.status] || null;
}

export function getOrderStatusKey(order) {
    return getOrderStatusInfo(order)?.key || order?.status || null;
}

export function getOrderStatusCode(order) {
    return getOrderStatusInfo(order)?.code ?? toNumber(order?.status);
}

export function getOrderStatusLabel(order) {
    return labelFromCodeInfo(
        getOrderStatusInfo(order),
        getLegacyStatusLabel(order?.status),
    );
}

export function getOrderStatusBadge(order) {
    const label = getOrderStatusLabel(order);

    if (isCancelledOrder(order)) {
        return { className: "badge-error", label, tone: "error" };
    }

    if (isFinalOrderStatus(order)) {
        return { className: "badge-success", label, tone: "success" };
    }

    if (WARNING_STATUS_KEYS.has(getOrderStatusKey(order))) {
        return { className: "badge-warning", label, tone: "warning" };
    }

    return { className: "badge-info", label, tone: "info" };
}

export function isFinalOrderStatus(order) {
    const info = getOrderStatusInfo(order);

    if (typeof info?.isFinal === "boolean") {
        return info.isFinal;
    }

    const key = getOrderStatusKey(order);
    const code = getOrderStatusCode(order);

    return FINAL_STATUS_KEYS.has(key) || FINAL_STATUS_CODES.has(code);
}

export function isCancelledOrder(order) {
    const key = getOrderStatusKey(order);
    const code = getOrderStatusCode(order);

    return CANCELLED_STATUS_KEYS.has(key) || CANCELLED_STATUS_CODES.has(code);
}

export function getDeliveryTypeInfo(order) {
    return (
        order?.deliveryTypeInfo ||
        order?.delivery?.typeInfo ||
        getFallbackCodeInfo(LEGACY_DELIVERY_INFO, order?.delivery?.type)
    );
}

export function getDeliveryTypeKey(order) {
    return getDeliveryTypeInfo(order)?.key || order?.delivery?.type || null;
}

export function getDeliveryTypeLabel(order) {
    return labelFromCodeInfo(
        getDeliveryTypeInfo(order),
        order?.delivery?.type || "-",
    );
}

export function getPaymentMethodInfo(order) {
    return (
        order?.paymentMethodInfo ||
        order?.payment?.methodInfo ||
        getFallbackCodeInfo(
            LEGACY_PAYMENT_INFO,
            order?.paymentMethod || order?.payment?.method,
        )
    );
}

export function getPaymentMethodLabel(order) {
    return labelFromCodeInfo(
        getPaymentMethodInfo(order),
        order?.paymentMethod || order?.payment?.method || "-",
    );
}

export function getOrderPrimaryAction(order) {
    const key = getOrderStatusKey(order);

    if (!key || isFinalOrderStatus(order)) {
        return null;
    }

    if (key === "HANDED_OVER") {
        return getDeliveryTypeKey(order) === "GETIR_DELIVERY"
            ? null
            : {
                  endpoint: "deliver",
                  label: "Teslim Et",
                  className: "btn-success",
              };
    }

    return PRIMARY_ACTIONS[key] || null;
}

export function buildStatusFilterOptions(orders = []) {
    const options = new Map();

    for (const order of orders) {
        if (!order?.status || options.has(order.status)) {
            continue;
        }

        options.set(order.status, {
            value: order.status,
            label: getOrderStatusLabel(order),
            code: getOrderStatusCode(order) ?? Number.MAX_SAFE_INTEGER,
        });
    }

    return [
        { value: "all", label: "Tüm Durumlar" },
        ...Array.from(options.values()).sort(
            (a, b) =>
                a.code - b.code || a.label.localeCompare(b.label, "tr-TR"),
        ),
    ];
}

export function buildStatusBreakdown(orders = []) {
    const statuses = new Map();

    for (const order of orders) {
        const key = getOrderStatusKey(order) || order?.status || "UNKNOWN";
        const existing = statuses.get(key) || {
            key,
            label: getOrderStatusLabel(order),
            tone: getOrderStatusBadge(order).tone,
            code: getOrderStatusCode(order) ?? Number.MAX_SAFE_INTEGER,
            count: 0,
        };

        existing.count += 1;
        existing.label = getOrderStatusLabel(order);
        existing.tone = getOrderStatusBadge(order).tone;
        existing.code = Math.min(
            existing.code,
            getOrderStatusCode(order) ?? Number.MAX_SAFE_INTEGER,
        );

        statuses.set(key, existing);
    }

    return Array.from(statuses.values()).sort(
        (a, b) => a.code - b.code || a.label.localeCompare(b.label, "tr-TR"),
    );
}

export function getAddressLine(address) {
    if (!address) {
        return "-";
    }

    const buildingDetails = [
        address.aptNo ? `No: ${address.aptNo}` : null,
        address.floor ? `Kat: ${address.floor}` : null,
        address.doorNo ? `Daire: ${address.doorNo}` : null,
    ].filter(Boolean);

    return [
        address.details || address.address || address.description,
        ...buildingDetails,
    ]
        .filter(Boolean)
        .join(", ") || "-";
}

export function getAddressSubline(address) {
    if (!address) {
        return "-";
    }

    return [address.district, address.city, address.description]
        .filter(Boolean)
        .join(" • ") || "-";
}

export function normalizeOrder(order) {
    if (!order || typeof order !== "object") {
        return order;
    }

    const client = order.client || {};
    const deliveryAddress =
        order.delivery?.address || client.deliveryAddress || {};
    const payment = order.payment || {};

    return {
        ...order,
        created_at: order.created_at || order.createdAt || "",
        invoice_status: order.invoice_status || order.invoiceStatus || "",
        invoice_uuid: order.invoice_uuid || order.invoiceUuid || "",
        invoice_url: order.invoice_url || order.invoiceUrl || "",
        paymentMethod: order.paymentMethod || payment.method || "",
        products: Array.isArray(order.products) ? order.products : [],
        client: {
            ...client,
            phoneNumber:
                client.phoneNumber ||
                client.clientPhoneNumber ||
                client.contactPhoneNumber ||
                "",
        },
        delivery: {
            ...order.delivery,
            address: {
                ...deliveryAddress,
                details:
                    deliveryAddress.details ||
                    deliveryAddress.address ||
                    deliveryAddress.description ||
                    "",
            },
        },
        payment: {
            ...payment,
            method: payment.method || order.paymentMethod || "",
            amount: payment.amount || 0,
        },
    };
}
