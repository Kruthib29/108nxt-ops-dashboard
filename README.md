# 108NXT Operations Overview

A 30-day service health dashboard for an operations lead, built with Java 17, Spring Boot, React, and Vite. It summarizes requests, error rate, spend, latency, trends, and data-quality notes across eight services.

## Start the app

From the project root, run:

```powershell
.\mvnw.cmd spring-boot:run
```

On macOS or Linux:

```sh
./mvnw spring-boot:run
```

Open [http://localhost:8080](http://localhost:8080). The first run downloads the project-local Node.js/npm runtime and dependencies; Maven does not need to be installed globally.

## Run tests

```powershell
.\mvnw.cmd test
```

On macOS or Linux:

```sh
./mvnw test
```

The JUnit 5 tests cover exact duplicate removal, service-name normalization, null P95 handling, and negative-cost exclusion.

## Data quality and rough edges

The source file includes an exact duplicate `payments-api` row on Oct 12, a `Payments-API` casing variant on Oct 19, two null `p95_ms` values, a negative `cost_usd` of `-130.28`, an out-of-order Oct 25 row, and a `search` error/latency spike on Oct 30.

The backend removes exact duplicate rows, lowercases service names, and sorts records chronologically. Null P95 readings are excluded from averages; negative costs are excluded from spend. It returns warnings for removed duplicates, normalized casing, null latency, negative spend, and missing expected service/day records. The Oct 30 `search` spike is returned as a critical alert. The Oct 19 casing variant is normalized to `payments-api`; it is not silently relabeled as `web-gateway`, so the missing service/day warning remains visible.

## Architecture and trade-offs

Spring Boot serves the Vite production bundle from `src/main/resources/static` and provides `GET /api/dashboard`, including optional service filtering such as `/api/dashboard?service=search`. Maven runs the frontend build before Spring Boot resource processing, so one wrapper command builds and starts both parts without Docker or a separately launched frontend server. This keeps the take-home easy to run; the trade-off is that frontend assets are rebuilt during Maven lifecycle commands that compile the app.
