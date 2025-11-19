import { MatTableDataSource } from '@angular/material/table';
import { Observable, Subscription } from 'rxjs';

export class ObservableTableDataSource<T> extends MatTableDataSource<T> {
  private subscription?: Subscription;

  /**
   * Subscribes to an observable data source and updates the table data.
   * Automatically updates the table data when the observable emits new values.
   * @param observable The observable that emits arrays of data.
   */
  setObservable(observable: Observable<T[]>): void {
    this.clearObservable(); // Ensure any existing subscription is cleaned up
    this.subscription = observable.subscribe((data) => {
      this.data = data;
      // Reset paginator to first page when data changes
      if (this.paginator) {
        this.paginator.firstPage();
      }
    });
  }

  /**
   * Unsubscribes from the observable data source.
   * Call this method to prevent memory leaks, typically in ngOnDestroy.
   */
  clearObservable(): void {
    if (this.subscription) {
      this.subscription.unsubscribe();
      this.subscription = undefined;
    }
  }
}
