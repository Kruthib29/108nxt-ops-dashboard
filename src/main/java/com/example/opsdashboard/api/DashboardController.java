package com.example.opsdashboard.api;

import com.example.opsdashboard.model.DashboardResponse;
import com.example.opsdashboard.service.UsageDataService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class DashboardController {
    private final UsageDataService usageDataService;

    public DashboardController(UsageDataService usageDataService) {
        this.usageDataService = usageDataService;
    }

    @GetMapping("/dashboard")
    public DashboardResponse dashboard(@RequestParam(required = false) String service) {
        return usageDataService.loadDashboard(service);
    }
}
