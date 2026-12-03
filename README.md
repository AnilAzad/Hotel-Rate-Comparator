# Hotel Rate Comparator — Temporal Workflows

A full-stack TypeScript demo that compares hotel rates from two mock suppliers. Temporal orchestrates parallel supplier calls, retries transient failures, enforces a five-second supplier deadline, handles partial/empty results, and supports cancellation.

## Architecture

- **Frontend:** React + Vite + TypeScript.
- **API:** Express. `POST /api/search-hotels` starts a workflow and returns a workflow ID; the UI polls `GET /api/search-hotels/:workflowId`.
- **Temporal workflow:** Runs Supplier A and B activities concurrently. Each supplier gets an independent five-second deadline. A slow activity is cancelled without blocking a successful supplier.
- **Activities:** HTTP calls to the mock supplier endpoints. Transient failures are retried up to three attempts.
- **Mock suppliers:** `GET /supplierA/hotels` and `GET /supplierB/hotels`, with controllable behavior via query parameters.

## Prerequisites

- Node.js 20+
- npm 10+
- Docker Desktop (for the local Temporal dev server)

## Setup and run

```bash
npm install
docker compose up -d
```

In three separate terminals:

```bash
npm run dev:backend
npm run dev:worker
npm run dev:frontend
```

Open http://localhost:5173. Temporal UI: http://localhost:8233.

The API listens on port 4000. The worker connects to `localhost:7233`.

## API

### Start a search

`POST http://localhost:4000/api/search-hotels`

```json
{
  "city": "Bengaluru",
  "checkIn": "2027-01-10",
  "checkOut": "2027-01-12"
}
```

Returns `202` with `{ "workflowId": "hotel-search-...", "status": "RUNNING" }`.

### Get status/result

`GET /api/search-hotels/:workflowId`

Returns `RUNNING`, `COMPLETED` (with `bestHotel`), `FAILED`, or `CANCELED`.

### Cancel

`DELETE /api/search-hotels/:workflowId`

Requests graceful Temporal workflow cancellation.

## Mock supplier behavior

Both supplier routes accept optional query parameters:

- `behavior=normal|empty|error|delay|timeout`
- `delayMs=7000` (used by `delay` and `timeout`)
- `price=120` (overrides the first returned hotel's price)

Examples:

```bash
curl 'http://localhost:4000/supplierA/hotels?behavior=normal&price=100'
curl 'http://localhost:4000/supplierB/hotels?behavior=empty'
curl 'http://localhost:4000/supplierA/hotels?behavior=delay&delayMs=8000'
curl 'http://localhost:4000/supplierB/hotels?behavior=error'
```

The supplier behavior can also be configured with environment variables `SUPPLIER_A_BEHAVIOR`, `SUPPLIER_B_BEHAVIOR`, `SUPPLIER_A_DELAY_MS`, `SUPPLIER_B_DELAY_MS`, `SUPPLIER_A_PRICE`, and `SUPPLIER_B_PRICE`.

## Tests

```bash
NODE_OPTIONS=--experimental-vm-modules npm test -w backend
```

The suite includes unit tests for deterministic cheapest-rate selection and Temporal workflow tests using Temporal's time-skipping test environment. Supplier activity behavior can be replaced with test activity implementations so tests do not depend on live network calls.

## Assumptions and limitations

1. A supplier's five-second deadline is measured from the start of that supplier's activity. If it exceeds the deadline, that supplier is cancelled and the other supplier's result is still considered.
2. Supplier activity retries are configured for up to three attempts with short exponential backoff. A retry sequence must still fit inside the five-second overall supplier deadline.
3. If both suppliers fail, the workflow fails with a clear error. If both return no hotels, the workflow returns `No hotels found`.
4. Equal prices are resolved deterministically in favor of Supplier A.
5. This is a local assessment/demo implementation. Supplier APIs are mocked; production use would require authentication, rate limiting, observability, currency/tax normalization, and real supplier contracts.
6. Search results are stored in Temporal workflow history for the duration of the configured retention period. The demo does not include a persistent application database.
