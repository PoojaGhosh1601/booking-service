# Booking Service

A small REST API that creates bookings, built with **Node.js, Express 5 and TypeScript**, documented with **Swagger**.
It is independent from the **Inventory Service** and talks to it over HTTP: **before a booking option is made available
or confirmed, the Inventory Service is called**.

## How it works

```
 client ──► Booking Service ──GET /api/v1/inventory/:id──► Inventory Service
                │                (is there enough stock?)
                │  no  → 409 Insufficient stock
                │  yes → PUT  /api/v1/inventory/:id (stock − quantity)
                └► booking CONFIRMED
```

* **Availability** (`GET /availability/:itemId`) calls Inventory and only reports; nothing changes.
* **Create booking** calls Inventory, refuses with `409` if stock is too low, reduces the stock with a `PUT`, then stores the booking.
  If storing fails the stock is given back.
* **Cancel booking** returns the units to Inventory (cancelling twice is harmless).
* Inventory unreachable → `503`, item unknown → `404`, unexpected reply → `502`. The `X-Request-Id` header is passed along
  so both services log the same id for one request.

> Known limitation: "check stock" and "reduce stock" are two calls, so two simultaneous bookings could both pass the check.
> A production system would add a dedicated *reserve* operation in Inventory (atomic) or use a Saga.

## Endpoints

| Method | Path | Description | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/bookings/availability/:itemId?quantity=1` | Is the option available? (calls Inventory) | `200` | `404`, `400`, `503` |
| `POST` | `/api/v1/bookings` | Create a booking | `201` + `Location` | `400`, `404`, `409`, `502`, `503` |
| `GET` | `/api/v1/bookings` | List bookings | `200` | |
| `GET` | `/api/v1/bookings/:id` | Get a booking | `200` | `404` |
| `DELETE` | `/api/v1/bookings/:id` | Cancel a booking, restore stock | `200` | `404`, `503` |
| `GET` | `/health` · `/health/ready` | Liveness · readiness (also checks Inventory) | `200` | `503` |

Swagger UI: **http://localhost:3002/api-docs** · OpenAPI JSON: `/api-docs.json`

## Project structure

```
booking-service/
├── src/
│   ├── main.ts                      start-up and graceful shutdown
│   ├── app.ts                       composition root
│   ├── config/                      environment variables, validated with zod
│   ├── controllers/                 Express routes
│   ├── services/                    booking rules (check → reserve → confirm)
│   ├── clients/inventory.client.ts  InventoryGateway interface + HTTP adapter (fetch, timeout, error mapping)
│   ├── repositories/                booking repository interface + in-memory adapter
│   ├── dto/                         request validation (zod)
│   ├── middleware/                  request id, request log, error handler
│   ├── docs/openapi.ts              Swagger / OpenAPI document
│   ├── errors.ts, logger.ts, http.ts
├── test/                            vitest + supertest (a fake inventory replaces the real service)
├── Dockerfile · .dockerignore · .gitignore · .env.example
└── package.json · tsconfig.json · vitest.config.ts
```

## Run locally

Start the **Inventory Service first** (port 3001), then:

```bash
npm install
npm run dev          # http://localhost:3002
```

```bash
# is 2 laptops available?
curl "http://localhost:3002/api/v1/bookings/availability/inv-001?quantity=2"

# book them
curl -X POST http://localhost:3002/api/v1/bookings -H 'Content-Type: application/json' \
  -d '{"itemId":"inv-001","quantity":2,"customerName":"Ada Lovelace","customerEmail":"ada@example.com"}'

# stock is now 23
curl http://localhost:3001/api/v1/inventory/inv-001

# too many → 409, out of stock monitor → 409, unknown item → 404
curl -X POST http://localhost:3002/api/v1/bookings -H 'Content-Type: application/json' \
  -d '{"itemId":"inv-001","quantity":500,"customerName":"Ada","customerEmail":"ada@example.com"}'

# cancel (use the booking id from the create response)
curl -X DELETE http://localhost:3002/api/v1/bookings/<bookingId>
```

Stop the Inventory Service and repeat a booking to see the `503` response.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3002` | HTTP port |
| `INVENTORY_SERVICE_URL` | `http://localhost:3001` | where the Inventory Service runs |
| `INVENTORY_TIMEOUT_MS` | `3000` | give up on an inventory call after this long |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error`, `silent` |

Copy `.env.example` to `.env` to override values.

## Tests

```bash
npm test
```

No Inventory Service is needed: the tests use a fake inventory, and the HTTP client is tested with a stubbed `fetch`.

## Docker

```bash
docker build -t booking-service .
docker run --rm -p 3002:3002 -e INVENTORY_SERVICE_URL=http://host.docker.internal:3001 booking-service
```

Inside a container `localhost` is the container itself, so point `INVENTORY_SERVICE_URL` at the inventory container name
(when both run on one Docker network) or `host.docker.internal` (inventory running on your machine).
The image is multi-stage, runs as a non-root user and has a health check on `/health`.

## Git

```bash
git init && git add . && git commit -m "Booking service"
```
