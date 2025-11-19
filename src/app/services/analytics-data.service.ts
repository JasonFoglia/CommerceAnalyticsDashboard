import { Injectable } from '@angular/core';
import moment from 'moment';
import { BehaviorSubject, Observable, catchError, combineLatest, map, of } from 'rxjs';
import {
  CustomerSegment,
  DashboardMetrics,
  FilterOptions,
  ProductMetrics,
  RegionalPerformance,
  SalesData,
  TimeSeriesData,
} from '../models/analytics.models';
import { CsvImportService } from './csv-import.service';

@Injectable({
  providedIn: 'root',
})
export class AnalyticsDataService {
  private salesDataSubject = new BehaviorSubject<SalesData[]>([]);
  private filtersSubject = new BehaviorSubject<FilterOptions>({
    dateRange: {
      start: moment().subtract(30, 'days'), // 30 days ago
      end: moment(),
    },
    regions: [],
    categories: [],
    customerSegments: [],
  });

  // Optimized data streams
  public readonly salesData$ = this.salesDataSubject.asObservable();
  public readonly filters$ = this.filtersSubject.asObservable();

  // Computed observables for performance
  public readonly filteredSalesData$ = combineLatest([this.salesData$, this.filters$]).pipe(
    map(([salesData, filters]) => this.applyFilters(salesData, filters))
  );

  public readonly dashboardMetrics$ = this.filteredSalesData$.pipe(
    map((data) => this.calculateDashboardMetrics(data))
  );

  public readonly productMetrics$ = this.filteredSalesData$.pipe(
    map((data) => this.calculateProductMetrics(data))
  );

  public readonly customerSegments$ = this.filteredSalesData$.pipe(
    map((data) => this.calculateCustomerSegments(data))
  );

  public readonly regionalPerformance$ = this.filteredSalesData$.pipe(
    map((data) => this.calculateRegionalPerformance(data))
  );

  constructor(private csvImportService: CsvImportService) {
    // Initialize with empty data - requires CSV import
    // Optionally load sample data from assets
    this.loadSampleDataFromAssets();
  }

  // Optimized filtering with indexing
  private applyFilters(data: SalesData[], filters: FilterOptions): SalesData[] {
    return data.filter((item) => {
      console.log(
        item.date.toLocaleString(),
        filters.dateRange.start.toLocaleString(),
        filters.dateRange.end.toLocaleString()
      );

      const dateInRange = item.date.isBetween(
        filters.dateRange.start,
        filters.dateRange.end,
        null,
        '[]'
      );

      const regionMatch = filters.regions.length === 0 || filters.regions.includes(item.region);
      const categoryMatch =
        filters.categories.length === 0 || filters.categories.includes(item.category);

      return dateInRange && regionMatch && categoryMatch;
    });
  }

  private calculateDashboardMetrics(data: SalesData[]): DashboardMetrics {
    const totalRevenue = data.reduce((sum, item) => sum + item.revenue, 0);
    const totalOrders = data.length;
    const uniqueCustomers = new Set(data.map((item) => item.customerId)).size;

    // Calculate period comparison with previous period
    const periodComparison = this.calculatePeriodComparison(data);

    // Calculate conversion rate based on customer acquisition
    // Using new customers / total customers as a proxy for conversion
    const conversionRate = this.calculateConversionRate(data);

    return {
      totalRevenue,
      totalOrders,
      averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0,
      customerCount: uniqueCustomers,
      conversionRate,
      periodComparison,
    };
  }

  private calculatePeriodComparison(currentData: SalesData[]): {
    revenue: number;
    orders: number;
    customers: number;
  } {
    if (currentData.length === 0) {
      return { revenue: 0, orders: 0, customers: 0 };
    }

    // Get the date range of current data
    const currentDates = currentData.map((item) => item.date);
    const minDate = currentDates.reduce(
      (min, date) => (date.isBefore(min) ? date : min),
      currentDates[0]
    );
    const maxDate = currentDates.reduce(
      (max, date) => (date.isAfter(max) ? date : max),
      currentDates[0]
    );
    const periodLength = maxDate.diff(minDate, 'days');

    // Calculate previous period (same length, ending just before current period)
    const previousPeriodEnd = minDate.clone().subtract(1, 'day');
    const previousPeriodStart = previousPeriodEnd.clone().subtract(periodLength, 'days');

    // Get all available data (not just filtered) to calculate previous period
    const allData = this.salesDataSubject.value;

    // Filter data for previous period
    const previousData = allData.filter((item) =>
      item.date.isBetween(previousPeriodStart, previousPeriodEnd, null, '[]')
    );

    // Calculate metrics for both periods
    const currentRevenue = currentData.reduce((sum, item) => sum + item.revenue, 0);
    const currentOrders = currentData.length;
    const currentCustomers = new Set(currentData.map((item) => item.customerId)).size;

    const previousRevenue = previousData.reduce((sum, item) => sum + item.revenue, 0);
    const previousOrders = previousData.length;
    const previousCustomers = new Set(previousData.map((item) => item.customerId)).size;

    // Calculate percentage changes
    const revenueChange =
      previousRevenue > 0 ? (currentRevenue - previousRevenue) / previousRevenue : 0;
    const ordersChange = previousOrders > 0 ? (currentOrders - previousOrders) / previousOrders : 0;
    const customersChange =
      previousCustomers > 0 ? (currentCustomers - previousCustomers) / previousCustomers : 0;

    return {
      revenue: revenueChange,
      orders: ordersChange,
      customers: customersChange,
    };
  }

  private calculateConversionRate(data: SalesData[]): number {
    if (data.length === 0) return 0;

    // Get all available data to understand the full customer journey
    const allData = this.salesDataSubject.value;

    // Calculate new customers in the current period
    const currentCustomerIds = new Set(data.map((item) => item.customerId));
    const currentDates = data.map((item) => item.date);
    const periodStart = currentDates.reduce(
      (min, date) => (date.isBefore(min) ? date : min),
      currentDates[0]
    );

    // Find customers who made their first purchase in this period
    const newCustomers = Array.from(currentCustomerIds).filter((customerId) => {
      const customerTransactions = allData.filter((item) => item.customerId === customerId);
      const firstPurchase = customerTransactions.reduce(
        (earliest, t) => (t.date.isBefore(earliest) ? t.date : earliest),
        customerTransactions[0].date
      );
      return firstPurchase.isSameOrAfter(periodStart);
    });

    // Use new customers / total customers as conversion rate proxy
    const totalCustomers = currentCustomerIds.size;
    return totalCustomers > 0 ? newCustomers.length / totalCustomers : 0;
  }

  private calculateProductMetrics(data: SalesData[]): ProductMetrics[] {
    const productMap = new Map<string, any>();

    data.forEach((item) => {
      if (!productMap.has(item.productId)) {
        productMap.set(item.productId, {
          productId: item.productId,
          name: `${item.productId}`,
          category: item.category,
          totalRevenue: 0,
          totalOrders: 0,
          averageOrderValue: 0,
          conversionRate: Math.random() * 0.1 + 0.02,
        });
      }

      const product = productMap.get(item.productId);
      product.totalRevenue += item.revenue;
      product.totalOrders += 1;
      product.averageOrderValue = product.totalRevenue / product.totalOrders;

      // Use actual product name if available
      if (item.productName && product.name === item.productId) {
        product.name = item.productName;
      }
    });

    return Array.from(productMap.values());
  }

  private calculateCustomerSegments(data: SalesData[]): CustomerSegment[] {
    // First, group transactions by customer
    const customersGrouped = data.reduce((acc, item) => {
      const key = item.customerId;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(item);
      return acc;
    }, {} as Record<string, SalesData[]>);

    // Then calculate metrics per customer
    const customerMetrics = Object.entries(customersGrouped).map(([customerId, transactions]) => {
      const totalRevenue = transactions.reduce((sum, t) => sum + t.revenue, 0);
      const totalOrders = transactions.length;
      const firstPurchase = transactions.reduce(
        (earliest, t) => (t.date.isBefore(earliest) ? t.date : earliest),
        transactions[0].date
      );
      const lastPurchase = transactions.reduce(
        (latest, t) => (t.date.isAfter(latest) ? t.date : latest),
        transactions[0].date
      );

      return {
        customerId,
        totalRevenue,
        totalOrders,
        averageOrderValue: totalRevenue / totalOrders,
        recency: moment().diff(lastPurchase, 'days'),
        firstPurchase,
        transactions,
      };
    });

    // Calculate thresholds for segmentation
    const revenues = customerMetrics.map((c) => c.totalRevenue).sort((a, b) => b - a);
    const highValueThreshold = revenues[Math.floor(revenues.length * 0.2)]; // Top 20%
    const regularThreshold = revenues[Math.floor(revenues.length * 0.5)]; // Top 50%

    const orders = customerMetrics.map((c) => c.totalOrders).sort((a, b) => b - a);
    const frequentThreshold = orders[Math.floor(orders.length * 0.3)]; // Top 30%

    // Segment customers
    const segments = customerMetrics.reduce((acc, customer) => {
      let segment = 'Regular'; // Default

      if (
        customer.totalRevenue >= highValueThreshold &&
        customer.totalOrders >= frequentThreshold
      ) {
        segment = 'High Value';
      } else if (customer.recency <= 30 && customer.totalOrders <= 2) {
        segment = 'New Customer';
      } else if (customer.recency > 90 || customer.totalRevenue < regularThreshold) {
        segment = 'At Risk';
      }

      if (!acc[segment]) {
        acc[segment] = [];
      }
      acc[segment].push(customer);
      return acc;
    }, {} as Record<string, typeof customerMetrics>);

    // Calculate segment-level metrics
    return ['High Value', 'Regular', 'New Customer', 'At Risk'].map((segmentName, index) => {
      const segmentCustomers = segments[segmentName] || [];
      const segmentTransactions = segmentCustomers.flatMap((c) => c.transactions);

      const customerCount = segmentCustomers.length;
      const totalRevenue = segmentTransactions.reduce((sum, t) => sum + t.revenue, 0);
      const totalOrders = segmentTransactions.length;

      return {
        segmentId: `segment_${index}`,
        name: segmentName,
        customerCount,
        totalRevenue,
        averageLifetimeValue: customerCount > 0 ? totalRevenue / customerCount : 0,
        retentionRate:
          customerCount > 0
            ? segmentCustomers.filter((c) => c.recency <= 30).length / customerCount
            : 0,
      };
    });
  }

  private calculateRegionalPerformance(data: SalesData[]): RegionalPerformance[] {
    const regionMap = new Map<string, any>();

    data.forEach((item) => {
      if (!regionMap.has(item.region)) {
        regionMap.set(item.region, {
          region: item.region,
          revenue: 0,
          orders: 0,
          customers: new Set(),
          growthRate: Math.random() * 0.4 - 0.1, // -10% to +30%
        });
      }

      const region = regionMap.get(item.region);
      region.revenue += item.revenue;
      region.orders += 1;
      region.customers.add(item.customerId);
    });

    return Array.from(regionMap.values()).map((region) => ({
      ...region,
      customers: region.customers.size,
    }));
  }

  // Update filters
  updateFilters(filters: Partial<FilterOptions>): void {
    const currentFilters = this.filtersSubject.value;
    this.filtersSubject.next({ ...currentFilters, ...filters });
  }

  // Generate time series data for charts
  getTimeSeriesData(
    metric: string,
    granularity: 'hour' | 'day' | 'week' | 'month' = 'day'
  ): Observable<TimeSeriesData[]> {
    return this.filteredSalesData$.pipe(
      map((data) => this.aggregateTimeSeriesData(data, metric, granularity))
    );
  }

  private aggregateTimeSeriesData(
    data: SalesData[],
    metric: string,
    granularity: string
  ): TimeSeriesData[] {
    const timeMap = new Map<string, { value: number; count: number }>();

    data.forEach((item) => {
      const timeKey = this.getTimeKey(item.date, granularity);
      if (!timeMap.has(timeKey)) {
        timeMap.set(timeKey, { value: 0, count: 0 });
      }

      const entry = timeMap.get(timeKey)!;
      entry.value += metric === 'revenue' ? item.revenue : 1;
      entry.count += 1;
    });

    return Array.from(timeMap.entries())
      .map(([timeKey, data]) => ({
        timestamp: moment(timeKey),
        value: data.value,
      }))
      .sort((a, b) => a.timestamp.valueOf() - b.timestamp.valueOf());
  }

  private getTimeKey(date: moment.Moment, granularity: string): string {
    switch (granularity) {
      case 'hour':
        return date.format('YYYY-MM-DD HH');
      case 'day':
        return date.format('YYYY-MM-DD');
      case 'week':
        const weekStart = date.clone().startOf('week');
        return weekStart.format('YYYY-MM-DD');
      case 'month':
        return date.format('YYYY-MM');
      default:
        return date.format('YYYY-MM-DD');
    }
  }

  // Load sample data from assets
  private loadSampleDataFromAssets(): void {
    this.csvImportService
      .loadSalesDataFromCsv('assets/sample-sales-data.csv')
      .pipe(
        catchError((error) => {
          console.warn('Failed to load sample data from assets, using empty dataset:', error);
          return of([]);
        })
      )
      .subscribe((data) => {
        this.salesDataSubject.next(data);
      });
  }

  // Import sales data from CSV file
  importSalesDataFromCsv(csvFilePath: string): Observable<SalesData[]> {
    return this.csvImportService.loadSalesDataFromCsv(csvFilePath).pipe(
      map((data) => {
        this.salesDataSubject.next(data);
        return data;
      })
    );
  }

  // Import sales data from uploaded file
  async importSalesDataFromFile(file: File): Promise<SalesData[]> {
    const data = await this.csvImportService.parseUploadedFile(file);
    this.salesDataSubject.next(data);
    return data;
  }

  // Clear all data
  clearData(): void {
    this.salesDataSubject.next([]);
  }

  // Get sample CSV content for download
  downloadSampleCsv(): void {
    this.csvImportService.downloadSampleCsv();
  }
}
