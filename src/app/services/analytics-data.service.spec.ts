import moment from 'moment';
import { of, throwError } from 'rxjs';
import { FilterOptions, SalesData } from '../models/analytics.models';
import { AnalyticsDataService } from './analytics-data.service';
import { CsvImportService } from './csv-import.service';

describe('AnalyticsDataService', () => {
  let service: AnalyticsDataService;
  let csvImportServiceSpy: jasmine.SpyObj<CsvImportService>;

  const mockSalesData: SalesData[] = [
    {
      id: 'order1',
      date: moment('2024-01-15'),
      customerId: 'customer1',
      productId: 'product1',
      productName: 'Widget A',
      category: 'Electronics',
      region: 'North',
      revenue: 250,
      orders: 2,
    },
    {
      id: 'order2',
      date: moment('2024-01-16'),
      customerId: 'customer2',
      productId: 'product2',
      productName: 'Widget B',
      category: 'Electronics',
      region: 'South',
      revenue: 150,
      orders: 1,
    },
    {
      id: 'order3',
      date: moment('2024-01-17'),
      customerId: 'customer1',
      productId: 'product1',
      productName: 'Widget A',
      category: 'Electronics',
      region: 'North',
      revenue: 300,
      orders: 3,
    },
    {
      id: 'order4',
      date: moment('2024-01-18'),
      customerId: 'customer3',
      productId: 'product3',
      productName: 'Widget C',
      category: 'Home',
      region: 'East',
      revenue: 50,
      orders: 1,
    },
  ];

  beforeEach(() => {
    csvImportServiceSpy = jasmine.createSpyObj('CsvImportService', [
      'loadSalesDataFromCsv',
      'parseUploadedFile',
      'downloadSampleCsv',
    ]);

    csvImportServiceSpy.loadSalesDataFromCsv.and.returnValue(of([]));

    service = new AnalyticsDataService(csvImportServiceSpy);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('Initialization', () => {
    it('should load sample data from assets on initialization', () => {
      expect(csvImportServiceSpy.loadSalesDataFromCsv).toHaveBeenCalledWith(
        'assets/sample-sales-data.csv'
      );
    });

    it('should handle failed sample data load gracefully', (done) => {
      csvImportServiceSpy.loadSalesDataFromCsv.and.returnValue(
        throwError(() => new Error('Failed to load'))
      );

      const newService = new AnalyticsDataService(csvImportServiceSpy);

      newService.salesData$.subscribe((data) => {
        expect(data).toEqual([]);
        done();
      });
    });
  });

  describe('Filter Management', () => {
    it('should update filters correctly', (done) => {
      const newFilters: Partial<FilterOptions> = {
        regions: ['North', 'South'],
        categories: ['Electronics'],
      };

      service.updateFilters(newFilters);

      service.filters$.subscribe((filters) => {
        expect(filters.regions).toEqual(['North', 'South']);
        expect(filters.categories).toEqual(['Electronics']);
        done();
      });
    });

    it('should merge partial filters with existing filters', (done) => {
      service.updateFilters({ regions: ['North'] });
      service.updateFilters({ categories: ['Electronics'] });

      service.filters$.subscribe((filters) => {
        expect(filters.regions).toEqual(['North']);
        expect(filters.categories).toEqual(['Electronics']);
        done();
      });
    });
  });

  describe('Filtered Sales Data', () => {
    beforeEach(() => {
      // Manually set the mock data since the constructor initialization uses empty mock
      service['salesDataSubject'].next(mockSalesData);
      // Set date range to include our test data from 2024
      service.updateFilters({
        dateRange: {
          start: moment('2024-01-01'),
          end: moment('2024-12-31'),
        },
      });
    });

    it('should filter data by date range', (done) => {
      service.updateFilters({
        dateRange: {
          start: moment('2024-01-15'),
          end: moment('2024-01-16'),
        },
      });

      service.filteredSalesData$.subscribe((data) => {
        expect(data.length).toBe(2);
        expect(
          data.every((item) =>
            item.date.isBetween(moment('2024-01-15'), moment('2024-01-16'), null, '[]')
          )
        ).toBe(true);
        done();
      });
    });

    it('should filter data by region', (done) => {
      service.updateFilters({ regions: ['North'] });

      service.filteredSalesData$.subscribe((data) => {
        expect(data.length).toBe(2);
        expect(data.every((item) => item.region === 'North')).toBe(true);
        done();
      });
    });

    it('should filter data by category', (done) => {
      service.updateFilters({ categories: ['Home'] });

      service.filteredSalesData$.subscribe((data) => {
        expect(data.length).toBe(1);
        expect(data[0].category).toBe('Home');
        done();
      });
    });

    it('should apply multiple filters simultaneously', (done) => {
      service.updateFilters({
        regions: ['North'],
        categories: ['Electronics'],
      });

      service.filteredSalesData$.subscribe((data) => {
        expect(data.length).toBe(2);
        expect(
          data.every((item) => item.region === 'North' && item.category === 'Electronics')
        ).toBe(true);
        done();
      });
    });
  });

  describe('Dashboard Metrics', () => {
    beforeEach(() => {
      // Manually set the mock data since the constructor initialization uses empty mock
      service['salesDataSubject'].next(mockSalesData);
      // Set date range to include our test data from 2024
      service.updateFilters({
        dateRange: {
          start: moment('2024-01-01'),
          end: moment('2024-12-31'),
        },
      });
    });

    it('should calculate total revenue correctly', (done) => {
      service.dashboardMetrics$.subscribe((metrics) => {
        expect(metrics.totalRevenue).toBe(750);
        done();
      });
    });

    it('should calculate total orders correctly', (done) => {
      service.dashboardMetrics$.subscribe((metrics) => {
        expect(metrics.totalOrders).toBe(4);
        done();
      });
    });

    it('should calculate average order value correctly', (done) => {
      service.dashboardMetrics$.subscribe((metrics) => {
        expect(metrics.averageOrderValue).toBe(187.5);
        done();
      });
    });

    it('should calculate unique customer count correctly', (done) => {
      service.dashboardMetrics$.subscribe((metrics) => {
        expect(metrics.customerCount).toBe(3);
        done();
      });
    });

    it('should calculate conversion rate based on new customers', (done) => {
      service.dashboardMetrics$.subscribe((metrics) => {
        // With our test data, all customers are "new" in the current period
        // so conversion rate should be 1.0 (3 new customers out of 3 total)
        expect(metrics.conversionRate).toBe(1.0);
        done();
      });
    });

    it('should calculate conversion rate as 0 when no customers exist', (done) => {
      service['salesDataSubject'].next([]);

      service.dashboardMetrics$.subscribe((metrics) => {
        expect(metrics.conversionRate).toBe(0);
        done();
      });
    });

    it('should calculate conversion rate with mixed new and returning customers', (done) => {
      // Add historical data for some customers
      const historicalData: SalesData[] = [
        {
          id: 'historical1',
          date: moment('2023-12-01'), // Before current period
          customerId: 'customer1', // This customer has historical data
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 200,
          orders: 1,
        },
      ];

      const mixedData = [...historicalData, ...mockSalesData];
      service['salesDataSubject'].next(mixedData);

      service.dashboardMetrics$.subscribe((metrics) => {
        // customer1 has historical data (returning), customer2 and customer3 are new
        // So 2 new customers out of 3 total = 2/3 ≈ 0.667
        expect(metrics.conversionRate).toBeCloseTo(2 / 3, 3);
        done();
      });
    });

    it('should calculate conversion rate as 0 when all customers are returning', (done) => {
      // Add historical data for all customers
      const historicalData: SalesData[] = [
        {
          id: 'historical1',
          date: moment('2023-12-01'),
          customerId: 'customer1',
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 200,
          orders: 1,
        },
        {
          id: 'historical2',
          date: moment('2023-12-02'),
          customerId: 'customer2',
          productId: 'product2',
          productName: 'Widget B',
          category: 'Electronics',
          region: 'South',
          revenue: 100,
          orders: 1,
        },
        {
          id: 'historical3',
          date: moment('2023-12-03'),
          customerId: 'customer3',
          productId: 'product3',
          productName: 'Widget C',
          category: 'Home',
          region: 'East',
          revenue: 50,
          orders: 1,
        },
      ];

      const returningCustomerData = [...historicalData, ...mockSalesData];
      service['salesDataSubject'].next(returningCustomerData);

      service.dashboardMetrics$.subscribe((metrics) => {
        // All customers have historical data, so no new customers
        expect(metrics.conversionRate).toBe(0);
        done();
      });
    });

    it('should calculate conversion rate correctly with date range filtering', (done) => {
      // Create data spanning multiple periods
      const multiPeriodData: SalesData[] = [
        // Historical period (before current filter)
        {
          id: 'hist1',
          date: moment('2023-12-15'),
          customerId: 'customer1',
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 100,
          orders: 1,
        },
        // Current period - customer1 is returning, customer2 is new
        {
          id: 'curr1',
          date: moment('2024-01-15'),
          customerId: 'customer1', // returning
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 250,
          orders: 1,
        },
        {
          id: 'curr2',
          date: moment('2024-01-16'),
          customerId: 'customer2', // new
          productId: 'product2',
          productName: 'Widget B',
          category: 'Electronics',
          region: 'South',
          revenue: 150,
          orders: 1,
        },
      ];

      service['salesDataSubject'].next(multiPeriodData);
      // Filter to only current period
      service.updateFilters({
        dateRange: {
          start: moment('2024-01-01'),
          end: moment('2024-01-31'),
        },
      });

      service.dashboardMetrics$.subscribe((metrics) => {
        // In the filtered period: customer1 (returning) and customer2 (new)
        // So 1 new customer out of 2 total = 0.5
        expect(metrics.conversionRate).toBe(0.5);
        done();
      });
    });

    it('should calculate conversion rate with customers having first purchase exactly at period start', (done) => {
      const periodStart = moment('2024-01-15');
      const testData: SalesData[] = [
        // Customer with first purchase exactly at period start (should be new)
        {
          id: 'exact1',
          date: periodStart,
          customerId: 'customer1',
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 100,
          orders: 1,
        },
        // Customer with purchase before period start (returning)
        {
          id: 'before1',
          date: moment('2024-01-10'),
          customerId: 'customer2',
          productId: 'product2',
          productName: 'Widget B',
          category: 'Electronics',
          region: 'South',
          revenue: 200,
          orders: 1,
        },
        {
          id: 'before2',
          date: periodStart,
          customerId: 'customer2', // same customer, but has earlier purchase
          productId: 'product2',
          productName: 'Widget B',
          category: 'Electronics',
          region: 'South',
          revenue: 150,
          orders: 1,
        },
      ];

      service['salesDataSubject'].next(testData);
      service.updateFilters({
        dateRange: {
          start: periodStart,
          end: moment('2024-01-20'),
        },
      });

      service.dashboardMetrics$.subscribe((metrics) => {
        // customer1 is new (first purchase at period start), customer2 is returning
        // So 1 new customer out of 2 total = 0.5
        expect(metrics.conversionRate).toBe(0.5);
        done();
      });
    });

    it('should calculate conversion rate with multiple purchases by same customer in period', (done) => {
      const testData: SalesData[] = [
        // New customer with multiple purchases in period
        {
          id: 'new1',
          date: moment('2024-01-15'),
          customerId: 'customer1',
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 100,
          orders: 1,
        },
        {
          id: 'new2',
          date: moment('2024-01-16'),
          customerId: 'customer1', // same customer
          productId: 'product2',
          productName: 'Widget B',
          category: 'Electronics',
          region: 'North',
          revenue: 200,
          orders: 1,
        },
        // Another new customer
        {
          id: 'new3',
          date: moment('2024-01-17'),
          customerId: 'customer2',
          productId: 'product3',
          productName: 'Widget C',
          category: 'Home',
          region: 'East',
          revenue: 150,
          orders: 1,
        },
      ];

      service['salesDataSubject'].next(testData);

      service.dashboardMetrics$.subscribe((metrics) => {
        // Both customers are new (first purchases in this period)
        // So 2 new customers out of 2 total = 1.0
        expect(metrics.conversionRate).toBe(1.0);
        done();
      });
    });

    it('should calculate conversion rate with customers having purchases across multiple periods', (done) => {
      const complexData: SalesData[] = [
        // Period 1: customer1 and customer2 are new
        {
          id: 'p1_1',
          date: moment('2024-01-10'),
          customerId: 'customer1',
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 100,
          orders: 1,
        },
        {
          id: 'p1_2',
          date: moment('2024-01-11'),
          customerId: 'customer2',
          productId: 'product2',
          productName: 'Widget B',
          category: 'Electronics',
          region: 'South',
          revenue: 150,
          orders: 1,
        },
        // Period 2: customer1 is returning, customer3 is new
        {
          id: 'p2_1',
          date: moment('2024-02-10'),
          customerId: 'customer1', // returning
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 200,
          orders: 1,
        },
        {
          id: 'p2_2',
          date: moment('2024-02-11'),
          customerId: 'customer3', // new
          productId: 'product3',
          productName: 'Widget C',
          category: 'Home',
          region: 'East',
          revenue: 250,
          orders: 1,
        },
      ];

      service['salesDataSubject'].next(complexData);

      // Test Period 2 conversion rate
      service.updateFilters({
        dateRange: {
          start: moment('2024-02-01'),
          end: moment('2024-02-28'),
        },
      });

      service.dashboardMetrics$.subscribe((metrics) => {
        // Period 2: customer1 is returning, customer3 is new = 1 new out of 2 total = 0.5
        expect(metrics.conversionRate).toBe(0.5);
        done();
      });
    });

    it('should calculate period comparison with previous period', (done) => {
      // Add some historical data for comparison
      const historicalData: SalesData[] = [
        {
          id: 'historical1',
          date: moment('2023-12-15'), // Previous period
          customerId: 'customer1',
          productId: 'product1',
          productName: 'Widget A',
          category: 'Electronics',
          region: 'North',
          revenue: 200,
          orders: 1,
        },
        {
          id: 'historical2',
          date: moment('2023-12-16'),
          customerId: 'customer2',
          productId: 'product2',
          productName: 'Widget B',
          category: 'Electronics',
          region: 'South',
          revenue: 100,
          orders: 1,
        },
      ];

      service['salesDataSubject'].next([...historicalData, ...mockSalesData]);

      service.dashboardMetrics$.subscribe((metrics) => {
        // Period comparison should show growth since we have historical data
        expect(metrics.periodComparison.revenue).toBeDefined();
        expect(metrics.periodComparison.orders).toBeDefined();
        expect(metrics.periodComparison.customers).toBeDefined();
        done();
      });
    });

    it('should handle empty data gracefully', (done) => {
      service['salesDataSubject'].next([]);

      service.dashboardMetrics$.subscribe((metrics) => {
        expect(metrics.totalRevenue).toBe(0);
        expect(metrics.totalOrders).toBe(0);
        expect(metrics.averageOrderValue).toBe(0);
        expect(metrics.customerCount).toBe(0);
        expect(metrics.conversionRate).toBe(0);
        expect(metrics.periodComparison.revenue).toBe(0);
        expect(metrics.periodComparison.orders).toBe(0);
        expect(metrics.periodComparison.customers).toBe(0);
        done();
      });
    });
  });

  describe('Product Metrics', () => {
    beforeEach(() => {
      // Manually set the mock data since the constructor initialization uses empty mock
      service['salesDataSubject'].next(mockSalesData);
      // Set date range to include our test data from 2024
      service.updateFilters({
        dateRange: {
          start: moment('2024-01-01'),
          end: moment('2024-12-31'),
        },
      });
    });

    it('should aggregate metrics by product', (done) => {
      service.productMetrics$.subscribe((metrics) => {
        expect(metrics.length).toBe(3);
        done();
      });
    });

    it('should calculate product revenue correctly', (done) => {
      service.productMetrics$.subscribe((metrics) => {
        const product1 = metrics.find((p) => p.productId === 'product1');
        expect(product1?.totalRevenue).toBe(550);
        done();
      });
    });

    it('should use actual product names when available', (done) => {
      service.productMetrics$.subscribe((metrics) => {
        const product1 = metrics.find((p) => p.productId === 'product1');
        expect(product1?.name).toBe('Widget A');
        done();
      });
    });

    it('should calculate average order value per product', (done) => {
      service.productMetrics$.subscribe((metrics) => {
        const product1 = metrics.find((p) => p.productId === 'product1');
        expect(product1?.averageOrderValue).toBe(275);
        done();
      });
    });
  });

  describe('Customer Segments', () => {
    beforeEach(() => {
      // Manually set the mock data since the constructor initialization uses empty mock
      service['salesDataSubject'].next(mockSalesData);
      // Set date range to include our test data from 2024
      service.updateFilters({
        dateRange: {
          start: moment('2024-01-01'),
          end: moment('2024-12-31'),
        },
      });
    });

    it('should create customer segments', (done) => {
      service.customerSegments$.subscribe((segments) => {
        expect(segments.length).toBe(4);
        expect(segments.map((s) => s.name)).toEqual([
          'High Value',
          'Regular',
          'New Customer',
          'At Risk',
        ]);
        done();
      });
    });

    it('should segment customers based on RFM analysis', (done) => {
      service.customerSegments$.subscribe((segments) => {
        // With our test data (all from 2024, so high recency):
        // customer1: 2 orders, $550 total, high recency -> High Value (high revenue & orders)
        // customer2: 1 order, $150 total, high recency -> At Risk (recency > 90)
        // customer3: 1 order, $50 total, high recency -> At Risk (recency > 90)
        const highValue = segments.find((s) => s.name === 'High Value');
        const regular = segments.find((s) => s.name === 'Regular');
        const atRisk = segments.find((s) => s.name === 'At Risk');

        expect(highValue?.customerCount).toBe(1); // customer1
        expect(regular?.customerCount).toBe(0); // none
        expect(atRisk?.customerCount).toBe(2); // customer2 and customer3
        done();
      });
    });

    it('should calculate segment metrics correctly', (done) => {
      service.customerSegments$.subscribe((segments) => {
        const totalRevenue = segments.reduce((sum, s) => sum + s.totalRevenue, 0);
        const totalCustomers = segments.reduce((sum, s) => sum + s.customerCount, 0);

        // Total revenue should match the filtered data
        expect(totalRevenue).toBe(750);
        // Total customers should match unique customers in data
        expect(totalCustomers).toBe(3);

        // Each segment should have proper average lifetime value
        segments.forEach((segment) => {
          if (segment.customerCount > 0) {
            expect(segment.averageLifetimeValue).toBe(segment.totalRevenue / segment.customerCount);
          }
        });
        done();
      });
    });

    it('should calculate retention rate based on recent activity', (done) => {
      service.customerSegments$.subscribe((segments) => {
        segments.forEach((segment) => {
          // Retention rate should be between 0 and 1
          expect(segment.retentionRate).toBeGreaterThanOrEqual(0);
          expect(segment.retentionRate).toBeLessThanOrEqual(1);
        });
        done();
      });
    });
  });

  describe('Regional Performance', () => {
    beforeEach(() => {
      // Manually set the mock data since the constructor initialization uses empty mock
      service['salesDataSubject'].next(mockSalesData);
      // Set date range to include our test data from 2024
      service.updateFilters({
        dateRange: {
          start: moment('2024-01-01'),
          end: moment('2024-12-31'),
        },
      });
    });

    it('should aggregate data by region', (done) => {
      service.regionalPerformance$.subscribe((performance) => {
        expect(performance.length).toBe(3);
        done();
      });
    });

    it('should calculate regional revenue correctly', (done) => {
      service.regionalPerformance$.subscribe((performance) => {
        const north = performance.find((r) => r.region === 'North');
        expect(north?.revenue).toBe(550);
        done();
      });
    });

    it('should count unique customers per region', (done) => {
      service.regionalPerformance$.subscribe((performance) => {
        const north = performance.find((r) => r.region === 'North');
        expect(north?.customers).toBe(1);
        done();
      });
    });
  });

  describe('Time Series Data', () => {
    beforeEach(() => {
      // Manually set the mock data since the constructor initialization uses empty mock
      service['salesDataSubject'].next(mockSalesData);
      // Set date range to include our test data from 2024
      service.updateFilters({
        dateRange: {
          start: moment('2024-01-01'),
          end: moment('2024-12-31'),
        },
      });
    });

    it('should aggregate revenue by day', (done) => {
      service.getTimeSeriesData('revenue', 'day').subscribe((timeSeries) => {
        expect(timeSeries.length).toBeGreaterThan(0);
        expect(timeSeries[0].value).toBeGreaterThan(0);
        done();
      });
    });

    it('should aggregate orders by day', (done) => {
      service.getTimeSeriesData('orders', 'day').subscribe((timeSeries) => {
        expect(timeSeries.length).toBeGreaterThan(0);
        done();
      });
    });

    it('should sort time series data chronologically', (done) => {
      service.getTimeSeriesData('revenue', 'day').subscribe((timeSeries) => {
        for (let i = 1; i < timeSeries.length; i++) {
          expect(timeSeries[i].timestamp.valueOf()).toBeGreaterThanOrEqual(
            timeSeries[i - 1].timestamp.valueOf()
          );
        }
        done();
      });
    });
  });

  describe('CSV Import', () => {
    it('should import sales data from CSV file path', (done) => {
      csvImportServiceSpy.loadSalesDataFromCsv.and.returnValue(of(mockSalesData));

      service.importSalesDataFromCsv('test.csv').subscribe((data) => {
        expect(data).toEqual(mockSalesData);
        expect(csvImportServiceSpy.loadSalesDataFromCsv).toHaveBeenCalledWith('test.csv');
        done();
      });
    });

    it('should import sales data from uploaded file', async () => {
      const mockFile = new File([''], 'test.csv');
      csvImportServiceSpy.parseUploadedFile.and.returnValue(Promise.resolve(mockSalesData));

      const result = await service.importSalesDataFromFile(mockFile);

      expect(result).toEqual(mockSalesData);
      expect(csvImportServiceSpy.parseUploadedFile).toHaveBeenCalledWith(mockFile);
    });

    it('should update sales data subject after import', (done) => {
      csvImportServiceSpy.loadSalesDataFromCsv.and.returnValue(of(mockSalesData));

      service.importSalesDataFromCsv('test.csv').subscribe(() => {
        service.salesData$.subscribe((data) => {
          expect(data).toEqual(mockSalesData);
          done();
        });
      });
    });
  });

  describe('Data Management', () => {
    it('should clear all data', (done) => {
      service['salesDataSubject'].next(mockSalesData);
      service.clearData();

      service.salesData$.subscribe((data) => {
        expect(data).toEqual([]);
        done();
      });
    });

    it('should trigger sample CSV download', () => {
      service.downloadSampleCsv();
      expect(csvImportServiceSpy.downloadSampleCsv).toHaveBeenCalled();
    });
  });
});
