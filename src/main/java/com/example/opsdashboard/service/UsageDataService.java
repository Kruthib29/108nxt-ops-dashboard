package com.example.opsdashboard.service;

import com.example.opsdashboard.model.DataQualityWarning;
import com.example.opsdashboard.model.DashboardResponse;
import com.example.opsdashboard.model.UsageRecord;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

@Service
public class UsageDataService {
    private static final Set<String> CANONICAL_SERVICES = Set.of(
            "auth-api", "payments-api", "search", "notifications", "reports", "media-resize", "web-gateway", "ledger");

    private final ObjectMapper objectMapper;

    public UsageDataService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper.copy().registerModule(new JavaTimeModule());
    }

    public DashboardResponse loadDashboard() {
        return loadDashboard(null);
    }

    public DashboardResponse loadDashboard(String selectedService) {
        try {
            List<UsageRecord> raw = objectMapper.readValue(
                    new ClassPathResource("service-usage.json").getInputStream(),
                    new TypeReference<List<UsageRecord>>() {});
            return buildDashboard(raw, selectedService);
        } catch (IOException e) {
            throw new IllegalStateException("Could not load service-usage.json from classpath", e);
        }
    }

    public DashboardResponse buildDashboard(List<UsageRecord> rawRecords) {
        return buildDashboard(rawRecords, null);
    }

    public DashboardResponse buildDashboard(List<UsageRecord> rawRecords, String selectedService) {
        String normalizedFilter = selectedService == null || selectedService.isBlank()
                ? null : selectedService.trim().toLowerCase(Locale.ROOT);
        if (normalizedFilter != null && !CANONICAL_SERVICES.contains(normalizedFilter)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unknown service filter. Choose one of the eight canonical services.");
        }
        List<DataQualityWarning> warnings = new ArrayList<>();
        List<UsageRecord> exactDeduplicated = new ArrayList<>();
        for (UsageRecord row : rawRecords) {
            if (exactDeduplicated.contains(row)) {
                warnings.add(warning("EXACT_DUPLICATE_REMOVED", "Exact duplicate row was removed.", row));
            } else {
                exactDeduplicated.add(row);
            }
        }

        List<UsageRecord> normalized = new ArrayList<>();
        for (UsageRecord row : exactDeduplicated) {
            String canonical = row.service() == null ? null : row.service().toLowerCase(Locale.ROOT);
            if (row.service() != null && !row.service().equals(canonical)) {
                warnings.add(warning("SERVICE_CASE_NORMALIZED",
                        "Service name '" + row.service() + "' was normalized to '" + canonical + "'.", row));
            }
            UsageRecord clean = new UsageRecord(row.date(), canonical, row.region(), row.requests(), row.errors(),
                    row.p95_ms(), row.cost_usd());
            normalized.add(clean);
            if (clean.p95_ms() == null) {
                warnings.add(warning("NULL_P95_EXCLUDED", "Null p95_ms was excluded from average latency calculations.", clean));
            }
            if (clean.cost_usd() != null && clean.cost_usd().signum() < 0) {
                warnings.add(warning("NEGATIVE_COST_EXCLUDED", "Negative cost_usd was excluded from total spend.", clean));
            }
        }

        normalized.sort(Comparator.comparing(UsageRecord::date).thenComparing(UsageRecord::service));
        Set<String> services = new TreeSet<>(CANONICAL_SERVICES);
        for (UsageRecord row : normalized) {
            if (!CANONICAL_SERVICES.contains(row.service())) {
                warnings.add(warning("UNKNOWN_SERVICE", "Service is not in the canonical service list.", row));
            }
        }
        if (!normalized.isEmpty()) {
            LocalDate start = normalized.get(0).date();
            LocalDate end = normalized.get(normalized.size() - 1).date();
            for (LocalDate day = start; !day.isAfter(end); day = day.plusDays(1)) {
                for (String service : CANONICAL_SERVICES) {
                    LocalDate checkDay = day;
                    if (normalized.stream().noneMatch(r -> r.date().equals(checkDay) && r.service().equals(service))) {
                        warnings.add(new DataQualityWarning("MISSING_SERVICE_DAY",
                                "No usage record found for this expected service and date.", day, service));
                    }
                }
            }
        }

        List<UsageRecord> selectedRows = normalizedFilter == null ? normalized : normalized.stream()
                .filter(r -> r.service().equals(normalizedFilter)).toList();
        long requests = selectedRows.stream().mapToLong(UsageRecord::requests).sum();
        long errors = selectedRows.stream().mapToLong(UsageRecord::errors).sum();
        BigDecimal spend = selectedRows.stream().map(UsageRecord::cost_usd).filter(c -> c != null && c.signum() >= 0)
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        double errorRate = percent(errors, requests);

        Double averageP95 = selectedRows.stream().map(UsageRecord::p95_ms).filter(v -> v != null)
                .mapToInt(Integer::intValue).average().stream().boxed().findFirst().orElse(null);

        List<DashboardResponse.DailyTrend> trends = selectedRows.stream().collect(Collectors.groupingBy(
                UsageRecord::date, java.util.TreeMap::new, Collectors.toList())).entrySet().stream().map(entry -> {
            List<UsageRecord> rows = entry.getValue();
            long dayRequests = rows.stream().mapToLong(UsageRecord::requests).sum();
            long dayErrors = rows.stream().mapToLong(UsageRecord::errors).sum();
            BigDecimal daySpend = rows.stream().map(UsageRecord::cost_usd).filter(c -> c != null && c.signum() >= 0)
                    .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
            double avgP95 = rows.stream().map(UsageRecord::p95_ms).filter(v -> v != null)
                    .mapToInt(Integer::intValue).average().orElse(Double.NaN);
            return new DashboardResponse.DailyTrend(entry.getKey(), dayRequests, dayErrors,
                    percent(dayErrors, dayRequests), daySpend, Double.isNaN(avgP95) ? null : avgP95);
        }).toList();

        List<DashboardResponse.Alert> alerts = selectedRows.stream()
                .filter(r -> r.service().equals("search") && r.date().equals(LocalDate.of(2026, 10, 30)))
                .map(r -> new DashboardResponse.Alert("critical", r.service(), r.date(),
                        "Search error and latency spike", "On Oct 30, search recorded " + r.errors()
                        + " errors and p95 latency of " + r.p95_ms() + " ms.", r.errors(), r.p95_ms()))
                .toList();

        return new DashboardResponse(new DashboardResponse.KeyMetrics(requests, errorRate, spend, averageP95), alerts,
                trends, List.copyOf(services), List.copyOf(warnings));
    }

    private static double percent(long numerator, long denominator) {
        return denominator == 0 ? 0.0 : Math.round((numerator * 10000.0 / denominator)) / 100.0;
    }

    private static DataQualityWarning warning(String code, String message, UsageRecord row) {
        return new DataQualityWarning(code, message, row.date(), row.service());
    }
}
