# Frontend API Migration Guide

This document describes the frontend changes required after the recent Getir integration work in this backend.

Target audience:
- order list / order detail UI
- websocket consumers
- receipt / print screens
- admin panels for restaurant, menu, payment, and zone operations

## Core Rule

Do not infer business meaning from raw numeric/string codes in the frontend anymore.

Use the new translated `...Info` objects instead.

The backend still returns the raw values for compatibility, but the frontend should treat those as transport-level data:
- keep `status`, `delivery.type`, `payment.method`, `posStatus`
- render from `statusInfo`, `deliveryTypeInfo`, `paymentMethodInfo`, `delivery.typeInfo`, `payment.methodInfo`, `statusInfo`

## New Shared Translation Shape

Several responses now include a normalized translation object:

```ts
type CodeInfo = {
  raw?: string
  code?: number
  key?: string
  text?: string
  textEn?: string
  group?: string
  isFinal?: boolean
  isActive?: boolean
  isOnline?: boolean
}
```

Use:
- `text` for Turkish UI labels
- `textEn` only if you later add English UI
- `key` for logic branches
- `code` if a numeric comparison is still required

## Order Response Changes

Order payloads now include translated metadata.

### Before

Frontend had to guess meaning from:
- `status`
- `delivery.type`
- `payment.method`
- top-level `paymentMethod`

### Now

Order JSON contains:

```ts
type Order = {
  id: string
  status: string
  statusInfo?: CodeInfo
  paymentMethod: string
  paymentMethodInfo?: CodeInfo
  delivery: {
    type: string
    typeInfo?: CodeInfo
    address: {
      city: string
      district: string
      address: string
      aptNo: string
      floor: string
      doorNo: string
      description: string
    }
  }
  payment: {
    method: string
    amount: number
    methodInfo?: CodeInfo
  }
}
```

### Example

For a Getir order like:

```json
{
  "status": "700",
  "paymentMethod": "Online Ödeme",
  "delivery": {
    "type": "1"
  },
  "payment": {
    "method": "Online Ödeme"
  }
}
```

the frontend should expect:

```json
{
  "status": "700",
  "statusInfo": {
    "raw": "700",
    "code": 700,
    "key": "ON_THE_WAY",
    "text": "Kurye yolda",
    "textEn": "Courier on the way",
    "group": "order_status"
  },
  "paymentMethodInfo": {
    "raw": "Online Ödeme",
    "code": 26,
    "key": "ONLINE_PAYMENT",
    "text": "Online Ödeme",
    "textEn": "Online Payment",
    "group": "payment_method",
    "isOnline": true
  },
  "deliveryTypeInfo": {
    "raw": "1",
    "code": 1,
    "key": "GETIR_DELIVERY",
    "text": "Getir Teslimatı",
    "textEn": "Getir Delivery",
    "group": "delivery_type"
  }
}
```

## Order Status Mapping Now Provided by Backend

Frontend status labels should use `order.statusInfo`.

Current order lifecycle translations:

| Raw Code | Key | Turkish Label |
| --- | --- | --- |
| `325` | `SCHEDULED_AWAITING_APPROVAL` | İleri tarihli sipariş, ön onay bekliyor |
| `350` | `SCHEDULED_APPROVED` | İleri tarihli sipariş, ön onay alındı |
| `400` | `AWAITING_RESTAURANT_APPROVAL` | Restoran onayı bekleniyor |
| `500` | `PREPARING` | Sipariş hazırlanıyor |
| `550` | `READY` | Sipariş hazırlandı |
| `600` | `HANDED_OVER` | Sipariş kuryeye teslim edildi |
| `700` | `ON_THE_WAY` | Kurye yolda |
| `800` | `ARRIVED_AT_CUSTOMER` | Kurye adrese ulaştı |
| `900` | `DELIVERED` | Sipariş teslim edildi |
| `1500` | `CANCELLED_BY_ADMIN` | Sipariş admin tarafından iptal edildi |
| `1600` | `CANCELLED` | Sipariş iptal edildi |

Important:
- `700` is not preparing
- `800` is not delivered
- `900` is delivered

## Delivery Type and Payment Method Translation

The backend now resolves these for you:

### Delivery Type

Use:
- `order.deliveryTypeInfo`
- `order.delivery.typeInfo`

Current mapping:

| Raw | Key | Turkish Label |
| --- | --- | --- |
| `1` | `GETIR_DELIVERY` | Getir Teslimatı |
| `2` | `RESTAURANT_DELIVERY` | Restoran Teslimatı |

### Payment Method

Use:
- `order.paymentMethodInfo`
- `order.payment.methodInfo`

Important known mapping:

| Raw | Key | Turkish Label |
| --- | --- | --- |
| `26` | `ONLINE_PAYMENT` | Online Ödeme |
| `4` | `CASH` | Nakit |

The backend also resolves the other documented Getir payment method codes, so the frontend should stop maintaining its own hardcoded payment map.

## Websocket Payload Changes

If the frontend listens to websocket events, update those consumers too.

### `order.new`

Still emits the order object, but now with:
- `statusInfo`
- `deliveryTypeInfo`
- `paymentMethodInfo`
- nested `delivery.typeInfo`
- nested `payment.methodInfo`

### `courier.location`

Courier status webhook payloads now also include translated metadata:

```ts
type CourierStatusPayload = {
  orderId: string
  restaurantId: string
  calculationDate: string
  status: string
  statusInfo?: CodeInfo
  pickup: {
    min: string
    max: string
  }
}
```

### `restaurant.status`

Restaurant status webhook payloads now include `statusInfo`.

## POS Status Response Change

`GET /api/v1/pos/status` now returns:

```json
{
  "posStatus": 100,
  "status": "Open",
  "statusInfo": {
    "raw": "100",
    "code": 100,
    "key": "OPEN",
    "text": "Açık",
    "textEn": "Open",
    "group": "availability",
    "isActive": true
  }
}
```

Frontend recommendation:
- render `statusInfo.text` for Turkish UI
- keep `posStatus` only for diagnostics or fallback

## Receipt Screen Change

Receipt generation now resolves:
- `delivery.type: "1"` => `Getir Teslimatı`
- `payment.method: "26"` => `Online Ödeme`

Frontend receipt code should no longer try to translate these fields itself if it uses `/api/v1/orders/:id/receipt`.

## Existing Endpoint Still Supported

The old status update route remains:

- `PATCH /api/v1/orders/:id/status`

Body:

```json
{
  "status": "verify | verify-scheduled | preparing | prepared | delivered | cancel",
  "reason": "optional cancel note",
  "cancelReasonId": "optional getir cancel reason id",
  "productId": "optional missing product id"
}
```

Frontend recommendation:
- keep using this route if you want one generic action endpoint
- use the dedicated action routes below if you prefer button-to-endpoint mapping

## New Dedicated Order Action Endpoints

Available under `/api/v1`:

- `POST /orders/:id/verify`
- `POST /orders/:id/verify-scheduled`
- `POST /orders/:id/prepare`
- `POST /orders/:id/handover`
- `POST /orders/:id/deliver`
- `POST /orders/:id/cancel`
- `POST /orders/:id/transfer`

Read endpoints:

- `GET /orders/active`
- `GET /orders/unapproved`
- `GET /orders/cancelled`
- `GET /orders/:id/inquiry`
- `GET /orders/:id/cancel-options`
- `GET /orders/:id/transfer-options`

Invoice endpoints:

- `GET /orders/:id/getir-invoice`
- `POST /orders/:id/getir-invoice`
- `DELETE /orders/:id/getir-invoice`

## New Restaurant / Menu Admin Endpoints

Available under `/api/v1`:

### Restaurant

- `GET /restaurant`
- `POST /restaurant/open`
- `POST /restaurant/close`
- `PUT /restaurant/close-temporary`
- `PUT /restaurant/busyness`
- `POST /restaurant/courier/disable`
- `POST /restaurant/courier/enable`
- `PUT /restaurant/average-preparation-time`
- `PUT /restaurant/delivery-duration`
- `DELETE /restaurant/delivery-duration`
- `GET /restaurant/reviews`

### Payment Methods

- `GET /payment-methods`
- `GET /restaurant/payment-methods`
- `POST /restaurant/payment-methods`
- `DELETE /restaurant/payment-methods`
- `POST /restaurant/payment-methods/active`
- `POST /restaurant/payment-methods/inactive`

### Zones

- `GET /restaurant/zones`
- `GET /restaurant/zones/eta`
- `GET /restaurant/zones/:zoneId`
- `PUT /restaurant/zones/:zoneId`
- `PUT /restaurant/zones/:zoneId/active`
- `PUT /restaurant/zones/:zoneId/inactive`

### Menu

- `GET /menu`
- `GET /menu/option-products`
- `GET /menu/products/:id/status`
- `GET /menu/chain-products/:id/status`
- `PATCH /menu/products/:id/status`
- `PATCH /menu/chain-products/:id/status`
- `PATCH /menu/options/:id/status`
- `POST /menu/products/:id/as-option/activate`
- `POST /menu/products/:id/as-option/inactivate`
- `POST /menu/chain-products/:id/as-option/activate`
- `POST /menu/chain-products/:id/as-option/inactivate`
- `POST /menu/option-products/:id/activate`
- `POST /menu/option-products/:id/inactivate`
- `POST /menu/chain-option-products/:id/activate`
- `POST /menu/chain-option-products/:id/inactivate`
- `PUT /menu/products/:productId/option-categories/:categoryId/options/:optionId/status`
- `PUT /menu/chain-products/:productId/option-categories/:categoryId/options/:optionId/status`
- `PUT /menu/option-products/:optionProductId/option-categories/:categoryId/options/:optionId/status`
- `PUT /menu/chain-option-products/:optionProductId/option-categories/:categoryId/options/:optionId/status`

## Frontend Migration Checklist

1. Remove local hardcoded order-status label mapping.
2. Render order list and order detail status from `order.statusInfo.text`.
3. Treat `700`, `800`, `900` according to backend translation, not old UI assumptions.
4. Render delivery type from `order.deliveryTypeInfo.text` or `order.delivery.typeInfo.text`.
5. Render payment method from `order.paymentMethodInfo.text` or `order.payment.methodInfo.text`.
6. Update websocket consumers to use translated fields when present.
7. Update POS screen to use `statusInfo` from `/api/v1/pos/status`.
8. Keep raw fields only as fallbacks.
9. If using TypeScript, add the `CodeInfo` type and extend order / courier / restaurant status models.
10. If UI action buttons were previously tied only to `PATCH /orders/:id/status`, decide whether to keep that or switch to dedicated action endpoints.

## Safe Fallback Strategy

For all coded fields:

```ts
function labelFromCodeInfo(info?: CodeInfo, fallback?: string) {
  return info?.text || fallback || "-"
}
```

Recommended usage:

```ts
const orderStatusLabel = labelFromCodeInfo(order.statusInfo, order.status)
const deliveryTypeLabel = labelFromCodeInfo(order.deliveryTypeInfo, order.delivery?.type)
const paymentMethodLabel = labelFromCodeInfo(order.paymentMethodInfo, order.paymentMethod)
```

## Backend Files Behind These Changes

Relevant backend implementation:
- `internal/getir/translations.go`
- `internal/getir/models.go`
- `internal/receipt/generator.go`
- `cmd/server/main.go`
- `cmd/server/getir_routes.go`
