# DOMEV CPMS — Backend API Contract

This frontend runs with an in-memory mock store by default (`VITE_USE_MOCK=true`).
To connect the live CPMS backend, create a `.env` file from `.env.example`:

```env
VITE_USE_MOCK=false
VITE_API_BASE_URL=http://localhost:8080/api/v1
VITE_WS_URL=ws://localhost:8080/ws/cpms
```

All HTTP calls pass through `src/api/client/apiClient.js`, which automatically attaches `Authorization: Bearer <token>` when a JWT is stored in `localStorage` under `cpms-auth-token`.

## Expected REST Endpoints

### Charge Points & Remote Control (`src/api/chargers/chargersApi.js`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/stations?siteId=` | List all charge points with connectors and live telemetry |
| `GET` | `/stations/:id` | Single charge point details, BootNotification, connectors |
| `POST` | `/stations/:id/remote-start` | Body: `{ connectorId, idTag }` — OCPP `RemoteStartTransaction` |
| `POST` | `/stations/:id/remote-stop` | Body: `{ transactionId }` — OCPP `RemoteStopTransaction` |
| `POST` | `/stations/:id/reset` | Body: `{ type: "Soft" \| "Hard" }` — OCPP `Reset` |
| `POST` | `/stations/:id/unlock-connector` | Body: `{ connectorId }` — OCPP `UnlockConnector` |
| `POST` | `/stations/:id/availability` | Body: `{ type: "Operative" \| "Inoperative" }` — OCPP `ChangeAvailability` |
| `POST` | `/stations/:id/diagnostics` | OCPP `GetDiagnostics` trigger |
| `PUT` | `/stations/:id/charging-profile` | Body: `{ maxAllocatedKw }` — OCPP `SetChargingProfile` |

### Sessions & Billing Records (`src/api/chargers/chargersApi.js`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/transactions` | List active and historical sessions / CDRs with tariff-rated costs |

> **Note:** Payment gateway integration is intentionally omitted in this phase.

### Multi-Site & Load Balancing (`src/api/cpms/cpmsApi.js`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/sites` | List sites with live load and charger counts |
| `POST` | `/sites` | Register a new site |
| `PUT` | `/sites/:id/load-balancing` | Update `{ gridCapacityKw, loadBalancingMode, safetyMarginPct }` |

### Users & RFID (`src/api/cpms/cpmsApi.js`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/users` | List drivers, fleet vehicles, and RFID tokens |
| `POST` | `/users` | Create user & issue RFID `idTag` |
| `PATCH` | `/users/:id/rfid-status` | Toggle RFID `Active` / `Blocked` |

### Tariffs (`src/api/cpms/cpmsApi.js`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/tariffs` | List pricing tariffs |
| `POST` / `PUT` | `/tariffs` / `/tariffs/:id` | Create or update tariff rates & idle fees |
| `PATCH` | `/tariffs/:id/toggle` | Pause / activate tariff |

### Faults & Diagnostics (`src/api/cpms/cpmsApi.js`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/faults` | List open and resolved OCPP fault alerts |
| `POST` | `/faults/:id/resolve` | Acknowledge & resolve fault alert |

### RBAC, Reporting & Integrations (`src/api/cpms/cpmsApi.js`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/rbac` | Fetch roles permission matrix and operator list |
| `PATCH` | `/rbac/operators/:id` | Update operator `roleId` |
| `GET` | `/reports/overview` | Weekly energy/revenue series + site breakdown |
| `GET` | `/integrations` | API keys, webhooks, and OCPP/OCPI gateway info |
| `POST` / `DELETE` | `/integrations/api-keys` / `/:id` | Issue or revoke API keys |
| `POST` / `PATCH` | `/integrations/webhooks` / `/:id/toggle` | Register or toggle outbound webhooks |
