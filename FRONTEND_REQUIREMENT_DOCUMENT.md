# Frontend Requirements Document

## Overview
This document outlines the API endpoints and data structures required for the Vira Burger frontend application. The backend is built using Go (Fiber).

## Base URL
`http://localhost:3000/api/v1`

## Endpoints

### 1. Orders
#### `GET /orders`
Fetch recent orders from the local database (synced from Getir).

**Response:**
```json
[
  {
    "id": "getir-order-id",
    "status": "PREPARED",
    "customer": { "name": "Mert Levent" },
    "total": 150.50,
    "invoice_status": "CREATED", // CREATED, FAILED, PENDING
    "invoice_url": "https://s3.../invoice.pdf"
  }
]
```

#### `POST /orders/sync`
Force sync orders from Getir immediately.

### 2. Invoices
#### `POST /orders/:id/invoice`
Manually trigger invoice generation for an order.

**Response:**
```json
{
  "invoice_uuid": "GIB2023...",
  "status": "SUCCESS",
  "url": "..."
}
```

### 3. Printing
#### `POST /orders/:id/print`
Send order details to the printer (via PrintBridge).

### 4. Real-time Events (WebSocket)
**URL**: `ws://localhost:3000/ws`

**Events**:

| Event | Data | Description |
|---|---|---|
| `invoice.generated` | `{ "orderId": "...", "url": "..." }` | Invoice generated successfully |
| `order.printed` | `{ "orderId": "..." }` | Order sent to printer |
| `order.created` | `{ "order": { ... } }` | New order fetched from Getir (Planned) |

