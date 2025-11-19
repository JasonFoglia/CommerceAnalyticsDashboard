import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatGridListModule } from '@angular/material/grid-list';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import moment from 'moment';
import { merge, Observable, of } from 'rxjs';
import { catchError, map, startWith, switchMap } from 'rxjs/operators';

import {
  CustomerSegment,
  DashboardMetrics,
  ProductMetrics,
  RegionalPerformance,
  TimeSeriesData,
} from '../../models/analytics.models';
import { AnalyticsDataService } from '../../services/analytics-data.service';
import { ObservableTableDataSource } from '../../shared/observable-table-data-source';
import { VirtualizedChartComponent } from '../virtualized-chart/virtualized-chart.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatSelectModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatFormFieldModule,
    MatInputModule,
    MatGridListModule,
    MatIconModule,
    MatProgressBarModule,
    MatPaginatorModule,
    MatSortModule,
    MatTableModule,
    VirtualizedChartComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit, AfterViewInit, OnDestroy {
  dashboardMetrics$: Observable<DashboardMetrics>;
  productMetrics$: Observable<ProductMetrics[]>;
  customerSegments$: Observable<CustomerSegment[]>;
  regionalPerformance$: Observable<RegionalPerformance[]>;
  revenueTimeSeries$: Observable<TimeSeriesData[]>;
  ordersTimeSeries$: Observable<TimeSeriesData[]>;
  dataSource = new ObservableTableDataSource<ProductMetrics>();

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(private analyticsService: AnalyticsDataService) {
    this.dashboardMetrics$ = this.analyticsService.dashboardMetrics$;
    this.productMetrics$ = this.analyticsService.productMetrics$.pipe(
      map((products) => products.sort((a, b) => b.totalRevenue - a.totalRevenue))
    );
    this.customerSegments$ = this.analyticsService.customerSegments$;
    this.regionalPerformance$ = this.analyticsService.regionalPerformance$.pipe(
      map((regions) => regions.sort((a, b) => b.revenue - a.revenue))
    );
    this.revenueTimeSeries$ = this.analyticsService.getTimeSeriesData('revenue', 'day');
    this.ordersTimeSeries$ = this.analyticsService.getTimeSeriesData('orders', 'day');

    this.dataSource.setObservable(this.productMetrics$);
  }

  ngOnInit(): void {
    // Component initialization
  }

  ngAfterViewInit() {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;

    this.sort.sortChange.subscribe(() => (this.paginator.pageIndex = 0));
    merge(this.sort.sortChange, this.paginator.page)
      .pipe(
        startWith({}),
        switchMap(() => {
          return this.productMetrics$.pipe(
            map((data) => {
              // Sort data
              const sortedData = this.dataSource.sortData(data, this.sort);
              return sortedData;
            }),
            catchError(() => of(null))
          );
        }),
        map((data) => {
          if (data === null) {
            return [];
          }

          return data;
        })
      )
      .subscribe((data) => (this.dataSource.data = data));
  }

  ngOnDestroy(): void {
    this.dataSource.clearObservable();
  }
  onDateRangeChange(dateRange: string) {
    // Handle date range change - convert string to proper date range format
    const now = moment();
    let start: moment.Moment;
    let end: moment.Moment = now;

    switch (dateRange) {
      case '7days':
        start = moment().subtract(7, 'days');
        break;
      case '30days':
        start = moment().subtract(30, 'days');
        break;
      case '90days':
        start = moment().subtract(90, 'days');
        break;
      default:
        start = moment().subtract(30, 'days');
    }

    this.analyticsService.updateFilters({
      dateRange: { start, end },
    });
  }
  refreshData() {
    // Refresh data based on the current filters
  }

  applyFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();
  }
}
