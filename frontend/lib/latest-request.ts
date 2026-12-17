export class LatestRequest {
  private current = 0;
  private controller: AbortController | null = null;

  begin(): { id: number; signal: AbortSignal } {
    this.controller?.abort();
    this.controller = new AbortController();
    this.current += 1;
    return { id: this.current, signal: this.controller.signal };
  }

  isCurrent(id: number): boolean {
    return id === this.current;
  }

  cancel(): void {
    this.controller?.abort();
    this.controller = null;
    this.current += 1;
  }
}
